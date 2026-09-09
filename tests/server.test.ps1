param([string]$BaseUrl = 'http://localhost:3000')
$ErrorActionPreference = 'Stop'
function Request($Path, $Method = 'GET', $Range = $null, $Tag = $null) {
    $request = [Net.HttpWebRequest]::Create($BaseUrl + $Path)
    $request.Method = $Method
    if ($Method -eq 'POST') { $request.ContentLength = 0 }
    $request.AllowAutoRedirect = $false
    $request.Timeout = 5000
    if ($Range) { $request.AddRange([long]$Range[0], [long]$Range[1]) }
    if ($Tag) { $request.Headers['If-None-Match'] = $Tag }
    try { $response = $request.GetResponse() } catch [Net.WebException] {
        if (-not $_.Exception.Response) { throw }
        $response = $_.Exception.Response
    }
    try {
        $memory = New-Object IO.MemoryStream
        $response.GetResponseStream().CopyTo($memory)
        [pscustomobject]@{Status=[int]$response.StatusCode;Bytes=$memory.ToArray();Headers=$response.Headers;Length=$response.ContentLength}
        $memory.Dispose()
    } finally { $response.Dispose() }
}
function Expect($Condition, $Message) { if (-not $Condition) { throw $Message } }
foreach ($path in @('/.git/HEAD','/data/projects.json','/scripts/StaticServer.cs','/WEB_DESIGN/TEXT/texto_web_idoia_bilingue.txt','/missing.css','/css/','/project.html?slug=carhartt')) {
    Expect ((Request $path).Status -eq 404) "Expected 404 for $path"
}
$page = Request '/es/works.html'
Expect ($page.Status -eq 200) 'Works must be served'
Expect ($page.Headers['X-Content-Type-Options'] -eq 'nosniff') 'Missing security header'
$head = Request '/es/works.html' 'HEAD'
Expect ($head.Status -eq 200 -and $head.Bytes.Length -eq 0 -and $head.Length -eq $page.Bytes.Length) 'Invalid HEAD response'
Expect ((Request '/es/works.html' 'GET' $null $page.Headers['ETag']).Status -eq 304) 'Conditional request must return 304'
Expect ((Request '/es/works.html' 'POST').Status -eq 405) 'POST must return 405'
$redirect = Request '/project.html?slug=mio'
Expect ($redirect.Status -eq 302 -and $redirect.Headers['Location'] -eq '/projects/mio.html') 'Invalid legacy redirect'
$video = Request '/assets/videos/dilin/05.mp4' 'GET' @(0,31)
Expect ($video.Status -eq 206 -and $video.Bytes.Length -eq 32) 'Video range must return exactly 32 bytes'
Expect ($video.Headers['Content-Range'] -like 'bytes 0-31/*') 'Missing Content-Range'
$invalid = Request '/assets/videos/dilin/05.mp4' 'GET' @(999999999,1000000000)
Expect ($invalid.Status -eq 416) 'Unsatisfiable range must return 416'
$missing = Request '/es/a/b/missing.html'
$html = [Text.Encoding]::UTF8.GetString($missing.Bytes)
Expect ($missing.Status -eq 404 -and $html.Contains('href="/css/styles.css"')) 'Nested 404 must retain working styles'
Write-Host 'Server checks passed: file isolation, 404, HEAD, 304, 405, redirects and video ranges.'
