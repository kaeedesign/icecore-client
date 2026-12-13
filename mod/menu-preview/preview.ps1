# Opens the in-game menu in a window without Minecraft; it follows changes in the code by itself.
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$jdk = Get-ChildItem (Join-Path $env:LOCALAPPDATA 'ICECORE-tools\temurin21') -Directory | Select-Object -First 1 -ExpandProperty FullName
$gson = Join-Path $here 'lib\gson.jar'
$classes = Join-Path $here 'build'
& "$jdk\bin\javac.exe" -encoding UTF-8 -d $classes -cp $gson "$here\app\Preview.java" "$here\app\PreviewHost.java" "$here\app\PreviewBridge.java"
if ($LASTEXITCODE -ne 0) { exit 1 }
& "$jdk\bin\java.exe" -cp "$classes;$gson" Preview (Split-Path -Parent $here) @args
