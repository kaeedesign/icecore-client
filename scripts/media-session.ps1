# ICECORE Launcher: reads the song playing on this PC through the Windows media controls.
# Stays open and answers one line of JSON per request line ("action<TAB>song whose cover the launcher already holds").
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
$asyncMethod = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.IsGenericMethodDefinition -and $_.GetGenericArguments().Length -eq 1 -and $_.GetParameters().Length -eq 1 } | Select-Object -First 1
$managerType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType=WindowsRuntime]

function Get-Media([string]$action, [string]$knownTrack) {
  $managerOperation = $managerType::RequestAsync()
  $managerTask = $asyncMethod.MakeGenericMethod($managerType).Invoke($null, @($managerOperation))
  if (-not $managerTask.Wait(8000)) { throw 'Windows media session request timed out.' }
  $manager = $managerTask.Result
  $sessions = @($manager.GetSessions())
  $session = $sessions | Where-Object { $_.SourceAppUserModelId -match 'Spotify' } | Select-Object -First 1
  if (-not $session) { $session = $sessions | Where-Object { $_.GetPlaybackInfo().PlaybackStatus.ToString() -eq 'Playing' } | Select-Object -First 1 }
  if (-not $session) { $session = $manager.GetCurrentSession() }
  if (-not $session) {
    [PSCustomObject]@{ connected = $false; playing = $false; track = ''; artist = ''; album = ''; artworkDataUrl = ''; message = 'Play a song on your PC to show lyrics.' } | ConvertTo-Json -Compress
    return
  }
  if ($action -ne 'status') {
    switch ($action) {
      'toggle' { $operation = $session.TryTogglePlayPauseAsync() }
      'previous' { $operation = $session.TrySkipPreviousAsync() }
      'next' { $operation = $session.TrySkipNextAsync() }
      default { throw 'Unsupported Spotify action.' }
    }
    $actionTask = $asyncMethod.MakeGenericMethod([bool]).Invoke($null, @($operation))
    if (-not $actionTask.Wait(8000)) { throw 'Spotify playback command timed out.' }
    $success = $actionTask.Result
    if (-not $success) { throw 'Spotify did not accept the playback command.' }
  }
  $propertyType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties, Windows.Media.Control, ContentType=WindowsRuntime]
  $propertiesOperation = $session.TryGetMediaPropertiesAsync()
  $propertiesTask = $asyncMethod.MakeGenericMethod($propertyType).Invoke($null, @($propertiesOperation))
  if (-not $propertiesTask.Wait(8000)) { throw 'Spotify track metadata request timed out.' }
  $properties = $propertiesTask.Result
  $playback = $session.GetPlaybackInfo()
  $timeline = $session.GetTimelineProperties()
  $artworkDataUrl = ''
  $trackKey = [string]$properties.Title + [char]0 + [string]$properties.Artist
  if ($trackKey -eq $knownTrack) {
    $artworkDataUrl = '__SAME__'
  } elseif ($properties.Thumbnail) {
    try {
      $streamOperation = $properties.Thumbnail.OpenReadAsync()
      $streamType = [Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage, ContentType=WindowsRuntime]
      $streamTask = $asyncMethod.MakeGenericMethod($streamType).Invoke($null, @($streamOperation))
      if ($streamTask.Wait(5000)) {
        # PowerShell only sees the WinRT stream as a bare COM object, so convert it through reflection instead of calling it directly.
        $inputType = [Windows.Storage.Streams.IInputStream, Windows.Storage.Streams, ContentType=WindowsRuntime]
        $toStream = [System.IO.WindowsRuntimeStreamExtensions].GetMethod('AsStreamForRead', [Type[]]@($inputType))
        $source = $toStream.Invoke($null, @($streamTask.Result))
        $buffer = New-Object System.IO.MemoryStream
        $chunk = New-Object byte[] 65536
        while ($buffer.Length -lt 4194304 -and ($read = $source.Read($chunk, 0, $chunk.Length)) -gt 0) { $buffer.Write($chunk, 0, $read) }
        $source.Dispose()
        $imageBytes = $buffer.ToArray()
        if ($imageBytes.Length -gt 8 -and $imageBytes.Length -lt 4194304) {
          $mime = if ($imageBytes[0] -eq 0x89 -and $imageBytes[1] -eq 0x50) { 'image/png' } elseif ($imageBytes[0] -eq 0xFF -and $imageBytes[1] -eq 0xD8) { 'image/jpeg' } else { '' }
          if ($mime) { $artworkDataUrl = 'data:' + $mime + ';base64,' + [Convert]::ToBase64String($imageBytes) }
        }
      }
    } catch {
      $artworkDataUrl = ''
    }
  }
  $isPlaying = ($playback.PlaybackStatus.ToString() -eq 'Playing')
  $position = [double]$timeline.Position.TotalMilliseconds
  $duration = [double]$timeline.EndTime.TotalMilliseconds
  if ($isPlaying -and $timeline.LastUpdatedTime.Year -gt 2000) {
    $position += ([DateTimeOffset]::Now - $timeline.LastUpdatedTime).TotalMilliseconds
    if ($duration -gt 0) { $position = [Math]::Min($position, $duration) }
  }
  [PSCustomObject]@{
    connected = $true
    playing = $isPlaying
    track = [string]$properties.Title
    artist = [string]$properties.Artist
    album = [string]$properties.AlbumTitle
    artworkDataUrl = $artworkDataUrl
    progressMs = [long]$position
    durationMs = [long]$duration
    message = ''
  } | ConvertTo-Json -Compress
}

$reader = New-Object System.IO.StreamReader ([Console]::OpenStandardInput()), (New-Object System.Text.UTF8Encoding $false)
while ($null -ne ($line = $reader.ReadLine())) {
  $parts = $line.Split([char]9)
  try {
    if (@('status', 'toggle', 'previous', 'next') -notcontains $parts[0]) { throw 'Unsupported media action.' }
    $known = if ($parts.Length -gt 1) { $parts[1].Replace([char]1, [char]0) } else { '' }
    $answer = Get-Media $parts[0] $known
  } catch {
    $answer = [PSCustomObject]@{ error = [string]$_.Exception.Message } | ConvertTo-Json -Compress
  }
  [Console]::Out.WriteLine($answer)
  [Console]::Out.Flush()
}
