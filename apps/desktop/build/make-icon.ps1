# Generates the Windows app icon (ICO) and a source PNG from the SVG logo.
# Requires ImageMagick (`magick`) or Inkscape (`inkscape`) to be on PATH.
# Run from apps/desktop: powershell -ExecutionPolicy Bypass -File build/make-icon.ps1

$ErrorActionPreference = 'Stop'
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$svgPath = Join-Path $scriptDir 'icon.svg'

if (-not (Test-Path $svgPath)) {
    throw "Missing source icon: $svgPath"
}

# Detect available SVG renderer
$useMagick = (Get-Command 'magick' -ErrorAction SilentlyContinue) -ne $null
$useInkscape = (Get-Command 'inkscape' -ErrorAction SilentlyContinue) -ne $null

if (-not $useMagick -and -not $useInkscape) {
    throw @"
No SVG renderer found on PATH. Install one of:
  - ImageMagick (magick): https://imagemagick.org
  - Inkscape: https://inkscape.org
Then re-run this script.
"@
}

# Icon sizes to embed in the .ico (Windows shell standard sizes)
$sizes = @(16, 32, 48, 64, 128, 256)

# Render each size to a temp PNG
$tempPngs = @()
foreach ($size in $sizes) {
    $tempPng = Join-Path $scriptDir "temp-icon-$size.png"
    if ($useMagick) {
        & magick convert -background none -resize "${size}x${size}^" -gravity center -extent "${size}x${size}" "$svgPath" "$tempPng"
    } else {
        & inkscape "$svgPath" --export-filename="$tempPng" -w $size -h $size
    }

    if (-not (Test-Path $tempPng)) {
        throw "Failed to render ${size}px icon"
    }

    $tempPngs += $tempPng
}

# Combine all PNGs into a single multi-size ICO using ImageMagick (most reliable ICO writer)
$icoPath = Join-Path $scriptDir 'icon.ico'
if ($useMagick) {
    & magick convert $tempPngs "$icoPath"
} else {
    & inkscape "$svgPath" --export-filename="$icoPath" -w 256 -h 256
}

# Clean up temp PNGs
foreach ($tempPng in $tempPngs) {
    Remove-Item $tempPng -Force
}

# Export a standalone 256x256 PNG for reference / future macOS/Linux work
$pngPath = Join-Path $scriptDir 'icon.png'
if ($useMagick) {
    & magick convert -background none -resize 256x256^ -gravity center -extent 256x256 "$svgPath" "$pngPath"
} else {
    & inkscape "$svgPath" --export-filename="$pngPath" -w 256 -h 256
}

Write-Host "Wrote $icoPath with sizes: $($sizes -join ', ')"
Write-Host "Wrote $pngPath"
