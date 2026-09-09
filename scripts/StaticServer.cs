using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Text;
using System.Threading;
using System.Text.RegularExpressions;

// Local development only. The generated manifest is the complete public allowlist.
public sealed class PortfolioServer : IDisposable {
    readonly HttpListener listener = new HttpListener();
    readonly string root;
    volatile HashSet<string> files;
    volatile bool running;
    public PortfolioServer(string directory, string[] publicFiles, int port) {
        root = Path.GetFullPath(directory).TrimEnd(Path.DirectorySeparatorChar);
        files = new HashSet<string>(publicFiles, StringComparer.Ordinal);
        listener.Prefixes.Add("http://localhost:" + port + "/");
    }
    public void Start() {
        listener.Start(); running = true;
        ThreadPool.QueueUserWorkItem(delegate {
            while (running) {
                try {
                    var context = listener.GetContext();
                    ThreadPool.QueueUserWorkItem(delegate { Serve(context); });
                } catch (HttpListenerException) { if (!running) return; }
                  catch (ObjectDisposedException) { return; }
            }
        });
    }
    public void UpdatePublicFiles(string[] publicFiles) {
        // Replace the whole snapshot so concurrent requests never see a partial list.
        files = new HashSet<string>(publicFiles, StringComparer.Ordinal);
    }
    string Resolve(string relative) {
        if (!files.Contains(relative)) return null;
        string full = Path.GetFullPath(Path.Combine(root, relative.Replace('/', Path.DirectorySeparatorChar)));
        if (!full.StartsWith(root + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase) || !File.Exists(full)) return null;
        for (string current = full; current != root; current = Path.GetDirectoryName(current))
            if ((File.GetAttributes(current) & FileAttributes.ReparsePoint) != 0) return null;
        return full;
    }
    void NotFound(HttpListenerContext context, bool spanish) {
        context.Response.StatusCode = 404;
        context.Response.Headers["Cache-Control"] = "no-store";
        string file = Resolve(spanish ? "es/404.html" : "404.html");
        string html = file == null ? "<!doctype html><title>404</title><h1>404</h1>" : File.ReadAllText(file, Encoding.UTF8);
        if (file != null) {
            var baseUri = new Uri("http://localhost/" + (spanish ? "es/404.html" : "404.html"));
            html = Regex.Replace(html, "(href|src)=\"([^\"]+)\"", delegate(Match match) {
                string value = match.Groups[2].Value;
                if (value.StartsWith("#") || value.Contains(":")) return match.Value;
                return match.Groups[1].Value + "=\"" + new Uri(baseUri, value).PathAndQuery + "\"";
            });
        }
        byte[] bytes = Encoding.UTF8.GetBytes(html);
        context.Response.ContentType = "text/html; charset=utf-8";
        context.Response.ContentLength64 = bytes.Length;
        if (context.Request.HttpMethod != "HEAD") context.Response.OutputStream.Write(bytes, 0, bytes.Length);
    }
    void Serve(HttpListenerContext context) {
        try {
            var request = context.Request; var response = context.Response;
            response.Headers["X-Content-Type-Options"] = "nosniff";
            response.Headers["X-Frame-Options"] = "DENY";
            response.Headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
            response.Headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()";
            response.Headers["Content-Security-Policy"] = "default-src 'self'; img-src 'self' data:; media-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
            if (request.HttpMethod != "GET" && request.HttpMethod != "HEAD") { response.StatusCode = 405; response.Headers["Allow"] = "GET, HEAD"; return; }
            string raw = Uri.UnescapeDataString(request.RawUrl.Split('?')[0]);
            bool spanish = raw.StartsWith("/es/", StringComparison.Ordinal);
            if (raw.Contains("\\") || raw.Contains("\0") || raw.Contains(":") || raw.Contains("%")) { NotFound(context, spanish); return; }
            string relative = raw.TrimStart('/');
            foreach (string segment in relative.Split('/')) if (segment.StartsWith(".", StringComparison.Ordinal)) { NotFound(context, spanish); return; }
            if (relative == "" || relative.EndsWith("/", StringComparison.Ordinal)) relative += "index.html";
            if ((relative == "project.html" || relative == "es/project.html") && !String.IsNullOrEmpty(request.QueryString["slug"])) {
                string slug = request.QueryString["slug"];
                string target = (spanish ? "es/" : "") + "projects/" + slug + ".html";
                if (!Regex.IsMatch(slug, "^[a-z0-9-]+$") || Resolve(target) == null) { NotFound(context, spanish); return; }
                response.StatusCode = 302; response.RedirectLocation = "/" + target; return;
            }
            string full = Resolve(relative);
            if (full == null) { NotFound(context, spanish); return; }
            string ext = Path.GetExtension(full).ToLowerInvariant();
            var types = new Dictionary<string,string> { {".html","text/html; charset=utf-8"},{".css","text/css; charset=utf-8"},{".js","application/javascript; charset=utf-8"},{".jpg","image/jpeg"},{".png","image/png"},{".svg","image/svg+xml"},{".mp4","video/mp4"},{".xml","application/xml; charset=utf-8"},{".txt","text/plain; charset=utf-8"} };
            response.ContentType = types.ContainsKey(ext) ? types[ext] : "application/octet-stream";
            var info = new FileInfo(full);
            string etag = "\"" + info.Length.ToString("x") + "-" + info.LastWriteTimeUtc.Ticks.ToString("x") + "\"";
            response.Headers["ETag"] = etag;
            response.Headers["Cache-Control"] = ext == ".html" ? "no-cache" : "public, max-age=0, must-revalidate";
            response.Headers["Accept-Ranges"] = "bytes";
            if (request.Headers["If-None-Match"] == etag) { response.StatusCode = 304; return; }
            long start = 0, end = info.Length - 1;
            string range = request.Headers["Range"];
            if (!String.IsNullOrEmpty(range) && request.HttpMethod == "GET") {
                var match = Regex.Match(range, "^bytes=(\\d*)-(\\d*)$");
                bool valid = match.Success && (match.Groups[1].Length > 0 || match.Groups[2].Length > 0) && info.Length > 0;
                long first = 0, last = 0;
                if (valid && match.Groups[1].Length > 0) valid = Int64.TryParse(match.Groups[1].Value, out first);
                if (valid && match.Groups[2].Length > 0) valid = Int64.TryParse(match.Groups[2].Value, out last);
                if (valid) {
                    if (match.Groups[1].Length == 0) { valid = last > 0; start = Math.Max(0, info.Length - last); }
                    else { start = first; if (match.Groups[2].Length > 0) end = Math.Min(last, end); }
                    valid = valid && start <= end && start < info.Length;
                }
                if (!valid) { response.StatusCode = 416; response.Headers["Content-Range"] = "bytes */" + info.Length; return; }
                response.StatusCode = 206;
                response.Headers["Content-Range"] = "bytes " + start + "-" + end + "/" + info.Length;
            }
            long remaining = Math.Max(0, end - start + 1);
            response.ContentLength64 = remaining;
            if (request.HttpMethod == "HEAD") return;
            using (var input = File.OpenRead(full)) {
                input.Position = start; var buffer = new byte[65536];
                while (remaining > 0) {
                    int count = input.Read(buffer, 0, (int)Math.Min(buffer.Length, remaining));
                    if (count == 0) break;
                    response.OutputStream.Write(buffer, 0, count); remaining -= count;
                }
            }
        } catch (HttpListenerException) { /* Client disconnected. */ }
          catch (IOException) { /* File changed or client disconnected. */ }
          catch (Exception) { try { context.Response.StatusCode = 500; } catch { } }
        finally { try { context.Response.Close(); } catch { } }
    }
    public void Dispose() { running = false; listener.Close(); }
}
