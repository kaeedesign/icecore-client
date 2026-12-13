# Shows the installer's window without installing anything, and opens it again after every change to its files.
# Run: npm run installer:preview
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$root = Split-Path -Parent (Split-Path -Parent $here)
$makensis = Get-ChildItem "$env:LOCALAPPDATA\electron-builder\Cache\nsis-3*\*\Bin\makensis.exe" | Select-Object -First 1 -ExpandProperty FullName
if (-not $makensis) { throw 'Build the launcher once first (npm run dist): that downloads NSIS.' }
$work = Join-Path $env:TEMP 'icecore-installer-preview'
New-Item -ItemType Directory -Force $work | Out-Null
$shown = $null
$round = 0
function Get-Stamp([string[]]$names) { ($names | ForEach-Object { (Get-Item (Join-Path $here $_)).LastWriteTimeUtc.Ticks }) -join ' ' }
$art = ''; $ui = ''
if (Test-Path "$here\art\art.nsh") { $art = Get-Stamp 'art.html', 'render.cjs' }
while ($true) {
  $newArt = Get-Stamp 'art.html', 'render.cjs'
  $newUi = Get-Stamp 'ui.nsh', 'preview.nsi'
  if ($newArt -ne $art -or $newUi -ne $ui) {
    if ($newArt -ne $art) { & "$root\node_modules\electron\dist\electron.exe" "$here\render.cjs" | Out-Null }
    $art = $newArt; $ui = $newUi; $round++
    $exe = Join-Path $work "preview-$round.exe"
    Push-Location $here
    & $makensis -V2 -INPUTCHARSET UTF8 "-DPREVIEW_OUT=$exe" preview.nsi
    $ok = $LASTEXITCODE -eq 0
    Pop-Location
    if ($ok) {
      if ($shown -and -not $shown.HasExited) { $shown.Kill() }
      $shown = Start-Process $exe -PassThru
      Write-Host "Preview $round opened"
    }
  }
  Start-Sleep -Milliseconds 700
}
