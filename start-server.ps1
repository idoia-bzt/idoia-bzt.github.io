param([ValidateRange(1024,65535)][int]$Port = 3000, [switch]$OpenBrowser)
$ErrorActionPreference = 'Stop'
$manifest = Join-Path $PSScriptRoot 'data/public-files.json'
if (-not (Test-Path -LiteralPath $manifest)) { throw 'First build the site: powershell -NoProfile -ExecutionPolicy Bypass -File scripts/build.ps1' }
$serverSource = Join-Path $PSScriptRoot 'scripts/StaticServer.cs'
$sourceCode = Get-Content -LiteralPath $serverSource -Raw -Encoding UTF8
# A fresh type per source version also works when restarted inside the VS Code console.
$sourceVersion = (Get-FileHash -LiteralPath $serverSource -Algorithm SHA256).Hash
$runtimeNamespace = 'PortfolioRuntime.V' + $sourceVersion
$serverType = $runtimeNamespace + '.PortfolioServer'
if (-not ($serverType -as [type])) { Add-Type -TypeDefinition ("namespace $runtimeNamespace {`n" + $sourceCode + "`n}") }
$manifestStamp = (Get-Item -LiteralPath $manifest).LastWriteTimeUtc.Ticks
$files = [string[]](Get-Content -LiteralPath $manifest -Raw -Encoding UTF8 | ConvertFrom-Json)
$server = New-Object $serverType $PSScriptRoot,$files,$Port
try {
    $server.Start()
    Write-Host "Portfolio: http://localhost:$Port/" -ForegroundColor Green
    Write-Host "Castellano: http://localhost:$Port/es/"
    Write-Host 'Ctrl+C para detener. Solo se sirven los archivos públicos de la web.'
    if ($OpenBrowser) { Start-Process "http://localhost:$Port/" }
    while ($true) {
        Start-Sleep -Milliseconds 200
        try {
            $nextStamp = (Get-Item -LiteralPath $manifest).LastWriteTimeUtc.Ticks
            if ($nextStamp -ne $manifestStamp) {
                $nextFiles = [string[]](Get-Content -LiteralPath $manifest -Raw -Encoding UTF8 | ConvertFrom-Json)
                if (-not $nextFiles -or $nextFiles -notcontains 'index.html') { continue }
                $server.UpdatePublicFiles($nextFiles)
                $manifestStamp = $nextStamp
            }
        } catch {
            # A build may still be writing the manifest. Retry on the next pass.
        }
    }
} finally { $server.Dispose() }
