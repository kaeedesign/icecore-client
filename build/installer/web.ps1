# Builds the small installer: release\ICECORE-Setup.exe. Run: npm run installer:web
# Keep it unchanged between releases: Windows trusts this exact file more the more people download it.
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$root = Split-Path -Parent (Split-Path -Parent $here)
$makensis = Get-ChildItem "$env:LOCALAPPDATA\electron-builder\Cache\nsis-3*\*\Bin\makensis.exe" | Select-Object -First 1 -ExpandProperty FullName
if (-not $makensis) { throw 'Build the launcher once first (npm run dist): that downloads NSIS.' }
New-Item -ItemType Directory -Force "$root\release" | Out-Null
$out = "$root\release\ICECORE-Setup.exe"
Push-Location $here
& $makensis -V2 -INPUTCHARSET UTF8 "-DWEB_OUT=$out" web.nsi
$ok = $LASTEXITCODE -eq 0
Pop-Location
if (-not $ok) { throw 'makensis failed' }
Write-Host "Built $out"
