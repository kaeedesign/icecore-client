$ErrorActionPreference = 'Stop'
$projectRoot = $PSScriptRoot
$localNode = Join-Path $projectRoot '.tools\node-v24.22.3-win-x64'

Set-Location $projectRoot
if (Get-Command npm -ErrorAction SilentlyContinue) {
  npm run dev
  exit $LASTEXITCODE
}

$localNpm = Join-Path $localNode 'npm.cmd'
if (Test-Path $localNpm) {
  $env:PATH = "$localNode;$env:PATH"
  & $localNpm run dev
  exit $LASTEXITCODE
}

throw 'Install Node.js 24 LTS, then run npm install and npm run dev.'
