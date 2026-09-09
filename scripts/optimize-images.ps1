param([switch]$Force)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$root = Split-Path $PSScriptRoot -Parent
$sourceRoot = Join-Path $root 'WEB_DESIGN/WORKS'
$configuration = Get-Content (Join-Path $root 'data/media-sources.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$archived = @(Get-Content (Join-Path $root 'data/archived-media.json') -Raw -Encoding UTF8 | ConvertFrom-Json)
function Is-CurrentImage($file) {
    $relative = $file.FullName.Substring($root.Length + 1).Replace('\','/')
    return $file.Extension -in '.jpg','.jpeg','.png' -and $relative -notin $archived
}
$manifestPath = Join-Path $root 'data/images.json'
$previous = if (Test-Path $manifestPath) { Get-Content $manifestPath -Raw -Encoding UTF8 | ConvertFrom-Json } else { $null }
$encoder = [Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object MimeType -eq 'image/jpeg'
$quality = New-Object Drawing.Imaging.EncoderParameters 1
function Convert-Image($file, $slug, $key) {
    $jpegQuality = if ($key -eq 'cover') { 95 } else { 88 }
    $source = $file.FullName.Substring($root.Length + 1).Replace('\','/')
    $hash = (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash
    $cached = if ($previous) { @($previous.$slug.cover) + @($previous.$slug.images) | Where-Object { $_.source -eq $source -and $_.hash -eq $hash } | Select-Object -First 1 }
    if (-not $Force -and $cached -and ($key -ne 'cover' -or $cached.quality -eq $jpegQuality) -and @($cached.variants | Where-Object { -not (Test-Path -LiteralPath (Join-Path $root $_.src)) }).Count -eq 0) { return $cached }
    if ($quality.Param[0]) { $quality.Param[0].Dispose() }
    $quality.Param[0] = New-Object Drawing.Imaging.EncoderParameter ([Drawing.Imaging.Encoder]::Quality), ([long]$jpegQuality)
    $original = [Drawing.Image]::FromFile($file.FullName)
    try {
        # Respect camera orientation before resizing photographs.
        if ($original.PropertyIdList -contains 274) {
            $orientation = [BitConverter]::ToUInt16($original.GetPropertyItem(274).Value, 0)
            $rotations = @{2=4;3=2;4=6;5=5;6=1;7=7;8=3}
            if ($rotations.ContainsKey([int]$orientation)) { $original.RotateFlip([Drawing.RotateFlipType]$rotations[[int]$orientation]) }
        }
        $sizes = @(480,960,1600,2400 | ForEach-Object { [math]::Min($_, $original.Width) } | Sort-Object -Unique)
        $variants = foreach ($width in $sizes) {
            $height = [math]::Max(1, [math]::Round($original.Height * $width / $original.Width))
            $relative = "assets/images/$slug/$key-$width.jpg"
            $destination = Join-Path $root $relative
            [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($destination)) | Out-Null
            $bitmap = New-Object Drawing.Bitmap ([int]$width), ([int]$height)
            $graphics = [Drawing.Graphics]::FromImage($bitmap)
            try {
                $graphics.Clear([Drawing.Color]::FromArgb(247,246,242))
                $graphics.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
                $graphics.PixelOffsetMode = [Drawing.Drawing2D.PixelOffsetMode]::HighQuality
                $graphics.DrawImage($original,0,0,[int]$width,[int]$height)
                $bitmap.Save($destination,$encoder,$quality)
            } finally { $graphics.Dispose(); $bitmap.Dispose() }
            [ordered]@{src=$relative;width=[int]$width;height=[int]$height}
        }
        return [ordered]@{source=$source;hash=$hash;quality=$jpegQuality;variants=@($variants)}
    } finally { $original.Dispose() }
}
$manifest = [ordered]@{}
foreach ($project in $configuration) {
    $covers = @(Get-ChildItem -LiteralPath (Join-Path $sourceRoot $project.cover) -File | Where-Object { Is-CurrentImage $_ })
    if ($covers.Count -ne 1) { throw "Expected exactly one cover for $($project.slug)." }
    $cover = Convert-Image $covers[0] $project.slug 'cover'
    $images = @()
    foreach ($group in $project.groups.PSObject.Properties) {
        $files = @(Get-ChildItem -LiteralPath (Join-Path $sourceRoot $group.Value) -File | Where-Object { Is-CurrentImage $_ })
        foreach ($file in $files) {
            if ($file.BaseName -notmatch '^(\d+)(?:_(\d+))?') { throw "Image needs a numeric row: $($file.Name)" }
            $row = [int]$Matches[1]
            $position = if ($Matches[2]) { [int]$Matches[2] } else { 0 }
            $key = "$($group.Name)-$row-$position"
            $result = Convert-Image $file $project.slug $key
            $images += [ordered]@{source=$result.source;hash=$result.hash;group=$group.Name;row=$row;position=$position;variants=@($result.variants)}
        }
    }
    $images = @($images | Sort-Object @{Expression={$_.group}},@{Expression={$_.row}},@{Expression={$_.position}})
    $manifest[$project.slug] = [ordered]@{cover=$cover;images=$images}
    Write-Host "$($project.slug): $($images.Count) gallery images optimized."
}
$json = $manifest | ConvertTo-Json -Depth 12
[IO.File]::WriteAllText($manifestPath, $json, (New-Object Text.UTF8Encoding $false))
$quality.Dispose()
