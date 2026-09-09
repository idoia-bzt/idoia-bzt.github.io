param([int]$Port = 8771)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$fixture = Join-Path ([IO.Path]::GetTempPath()) ('portfolio-reload-' + [guid]::NewGuid().ToString('N'))
$process = $null
$utf8 = New-Object Text.UTF8Encoding($false)
function Status($Path) {
    try { return [int](Invoke-WebRequest -UseBasicParsing -Uri "http://localhost:$Port/$Path" -TimeoutSec 2).StatusCode }
    catch { if ($_.Exception.Response) { return [int]$_.Exception.Response.StatusCode }; return 0 }
}
try {
    New-Item -ItemType Directory -Path $fixture,(Join-Path $fixture 'scripts'),(Join-Path $fixture 'data') | Out-Null
    Copy-Item -LiteralPath (Join-Path $root 'start-server.ps1') -Destination $fixture
    Copy-Item -LiteralPath (Join-Path $root 'scripts/StaticServer.cs') -Destination (Join-Path $fixture 'scripts')
    [IO.File]::WriteAllText((Join-Path $fixture 'index.html'), '<h1>Test</h1>', $utf8)
    [IO.File]::WriteAllText((Join-Path $fixture 'new-image.txt'), 'new image fixture', $utf8)
    $manifest = Join-Path $fixture 'data/public-files.json'
    [IO.File]::WriteAllText($manifest, '["index.html"]', $utf8)
    $process = Start-Process powershell.exe -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-File',('"'+(Join-Path $fixture 'start-server.ps1')+'"'),'-Port',$Port) -WindowStyle Hidden -PassThru
    for ($i=0; $i -lt 40 -and (Status 'index.html') -ne 200; $i++) { Start-Sleep -Milliseconds 200 }
    if ((Status 'index.html') -ne 200) { throw 'Fixture server did not start.' }
    if ((Status 'new-image.txt') -ne 404) { throw 'Unlisted file was served.' }
    [IO.File]::WriteAllText($manifest, '["index.html","new-image.txt"]', $utf8)
    Start-Sleep -Milliseconds 600
    if ((Status 'new-image.txt') -ne 200) { throw 'New file still returns 404 after the manifest changes.' }
    [IO.File]::WriteAllText($manifest, '["index.html",', $utf8)
    Start-Sleep -Milliseconds 600
    if ((Status 'new-image.txt') -ne 200) { throw 'A partial manifest interrupted service.' }
    [IO.File]::WriteAllText($manifest, '["index.html"]', $utf8)
    Start-Sleep -Milliseconds 600
    if ((Status 'new-image.txt') -ne 404) { throw 'Removed file remains public.' }
    if ((Status 'data/public-files.json') -ne 404) { throw 'Manifest is publicly accessible.' }
    Write-Host 'Manifest reload passed: new files, partial writes, removals and private files.'
} finally {
    if ($process -and -not $process.HasExited) { Stop-Process -Id $process.Id }
    $resolved = [IO.Path]::GetFullPath($fixture)
    $tempRoot = [IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd('\') + '\'
    if (-not $resolved.StartsWith($tempRoot, [StringComparison]::OrdinalIgnoreCase) -or [IO.Path]::GetFileName($resolved) -notlike 'portfolio-reload-*') { throw 'Unsafe fixture cleanup path.' }
    if (Test-Path -LiteralPath $resolved) { Remove-Item -LiteralPath $resolved -Recurse -Force }
}
