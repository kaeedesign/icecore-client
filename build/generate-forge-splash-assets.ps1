$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName PresentationCore
Add-Type -AssemblyName WindowsBase

$projectRoot = Split-Path -Parent $PSScriptRoot
$sourcePath = Join-Path $PSScriptRoot 'icecore-crown-256.png'
$publicPath = Join-Path $projectRoot 'public'
$loadingPath = Join-Path $publicPath 'icecore-forge-loading.gif'
$transparentPath = Join-Path $publicPath 'icecore-transparent.png'
$source = [System.Windows.Media.Imaging.BitmapImage]::new()
$source.BeginInit()
$source.CacheOption = [System.Windows.Media.Imaging.BitmapCacheOption]::OnLoad
$source.UriSource = [Uri]::new($sourcePath)
$source.EndInit()
$source.Freeze()
$encoder = [System.Windows.Media.Imaging.GifBitmapEncoder]::new()
$frameCount = 16
$canvasSize = 512

for ($index = 0; $index -lt $frameCount; $index++) {
  $visual = [System.Windows.Media.DrawingVisual]::new()
  $drawing = $visual.RenderOpen()
  $breath = (1 - [Math]::Cos(2 * [Math]::PI * $index / ($frameCount - 1))) / 2
  $crownSize = 210 + (46 * $breath)
  $crownX = ($canvasSize - $crownSize) / 2
  $drawing.DrawImage($source, [System.Windows.Rect]::new($crownX, 36, $crownSize, $crownSize))
  $trackX = 142
  $trackY = 344
  $trackWidth = 228
  $trackHeight = 8
  $drawing.DrawRectangle([System.Windows.Media.Brushes]::White, $null, [System.Windows.Rect]::new($trackX, $trackY, $trackWidth, $trackHeight))
  $fillWidth = [Math]::Max(4, [Math]::Round($trackWidth * ($index / ($frameCount - 1))))
  $cyan = [System.Windows.Media.SolidColorBrush]::new([System.Windows.Media.Color]::FromRgb(56, 231, 242))
  $cyan.Freeze()
  $drawing.DrawRectangle($cyan, $null, [System.Windows.Rect]::new($trackX, $trackY, $fillWidth, $trackHeight))
  $drawing.Close()
  $frame = [System.Windows.Media.Imaging.RenderTargetBitmap]::new($canvasSize, $canvasSize, 96, 96, [System.Windows.Media.PixelFormats]::Pbgra32)
  $frame.Render($visual)
  $frame.Freeze()
  $encoder.Frames.Add([System.Windows.Media.Imaging.BitmapFrame]::Create($frame))
}

$gif = [System.IO.File]::Create($loadingPath)
try { $encoder.Save($gif) } finally { $gif.Dispose() }

$blankFrame = [System.Windows.Media.Imaging.RenderTargetBitmap]::new(1, 1, 96, 96, [System.Windows.Media.PixelFormats]::Pbgra32)
$blankFrame.Freeze()
$pngEncoder = [System.Windows.Media.Imaging.PngBitmapEncoder]::new()
$pngEncoder.Frames.Add([System.Windows.Media.Imaging.BitmapFrame]::Create($blankFrame))
$png = [System.IO.File]::Create($transparentPath)
try { $pngEncoder.Save($png) } finally { $png.Dispose() }

$verify = [System.Windows.Media.Imaging.BitmapDecoder]::Create([Uri]::new($loadingPath), [System.Windows.Media.Imaging.BitmapCreateOptions]::PreservePixelFormat, [System.Windows.Media.Imaging.BitmapCacheOption]::OnLoad)
if ($verify.Frames.Count -ne $frameCount) { throw "Expected $frameCount animation frames, found $($verify.Frames.Count)." }
Write-Output "Generated Forge splash GIF ($($verify.Frames.Count) frames) and transparent logo."