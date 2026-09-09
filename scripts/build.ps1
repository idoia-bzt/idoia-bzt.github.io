param([switch]$Dist)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$entry = Join-Path $PSScriptRoot 'build.mjs'
$node = Get-Command node -ErrorAction SilentlyContinue
if ($node) {
    if ($Dist) { & $node.Source $entry --dist } else { & $node.Source $entry }
    if ($LASTEXITCODE -ne 0) { throw 'Site build failed.' }
} else {
    $editor = Join-Path $env:LOCALAPPDATA 'Programs/Microsoft VS Code/Code.exe'
    if (-not (Test-Path -LiteralPath $editor)) { throw 'Install Node.js 22+ to build the site.' }
    $oldValue = $env:ELECTRON_RUN_AS_NODE
    $output = [IO.Path]::GetTempFileName()
    $errors = [IO.Path]::GetTempFileName()
    try {
        $env:ELECTRON_RUN_AS_NODE = '1'
        $arguments = @(('"'+$entry+'"'))
        if ($Dist) { $arguments += '--dist' }
        $process = Start-Process -FilePath $editor -ArgumentList $arguments -WindowStyle Hidden -Wait -PassThru -RedirectStandardOutput $output -RedirectStandardError $errors
        Get-Content -LiteralPath $output
        if ($process.ExitCode -ne 0) { throw (Get-Content -LiteralPath $errors -Raw) }
    } finally {
        $env:ELECTRON_RUN_AS_NODE = $oldValue
        Remove-Item -LiteralPath $output,$errors -Force
    }
}
