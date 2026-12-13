$ErrorActionPreference = 'Stop'

$projectRoot = Resolve-Path (Join-Path $PSScriptRoot '..')
$candidateHomes = @(
    $env:JAVA_HOME,
    (Join-Path $env:LOCALAPPDATA 'ICECORE-tools\zulu8-icecore')
) | Where-Object { $_ -and (Test-Path (Join-Path $_ 'bin\javac.exe')) }

$javaHome = $candidateHomes | Select-Object -First 1
if (-not $javaHome) {
    throw 'Building the ICECORE 1.8.9 client requires a Java 8 JDK. Set JAVA_HOME to its installation folder.'
}

$env:JAVA_HOME = $javaHome
$wrapper = Join-Path $projectRoot 'mod\legacy-forge-1.8.9\gradlew.bat'
& $wrapper -p (Join-Path $projectRoot 'mod\legacy-forge-1.8.9') build
if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
}

$fabricJavaCandidates = @(@($env:ICECORE_JAVA21_HOME, $env:JAVA_HOME) | Where-Object { $_ })
$fabricJavaRoot = Join-Path $env:LOCALAPPDATA 'ICECORE-tools\temurin21'
if (Test-Path $fabricJavaRoot) {
    $fabricJavaCandidates += Get-ChildItem $fabricJavaRoot -Directory | Select-Object -ExpandProperty FullName
}
$fabricJavaHome = $null
foreach ($candidate in $fabricJavaCandidates) {
    $releaseFile = Join-Path $candidate 'release'
    if (-not (Test-Path (Join-Path $candidate 'bin\javac.exe')) -or -not (Test-Path $releaseFile)) {
        continue
    }
    $release = Get-Content $releaseFile -Raw
    if ($release -match 'JAVA_VERSION="(?<major>\d+)' -and [int]$Matches.major -ge 21) {
        $fabricJavaHome = $candidate
        break
    }
}
if (-not $fabricJavaHome) {
    throw 'Building the Fabric, Forge and NeoForge clients requires a Java 21 JDK. Set ICECORE_JAVA21_HOME to its installation folder.'
}

$env:JAVA_HOME = $fabricJavaHome
foreach ($project in Get-ChildItem (Join-Path $projectRoot 'mod') -Directory -Filter 'legacy-fabric-*') {
    & (Join-Path $project.FullName 'gradlew.bat') -p $project.FullName build
    if ($LASTEXITCODE -ne 0) {
        exit $LASTEXITCODE
    }
}

# Minecraft 26 and newer needs a Java 25 JDK.
$java25Home = $env:ICECORE_JAVA25_HOME
if (-not $java25Home) {
    $java25Root = Join-Path $env:LOCALAPPDATA 'ICECORE-tools\temurin25'
    $java25Home = Get-ChildItem $java25Root -Directory -ErrorAction SilentlyContinue | Where-Object { Test-Path (Join-Path $_.FullName 'bin\javac.exe') } | Select-Object -First 1 -ExpandProperty FullName
}

# Every modern client lives in mod\<loader>-<version> (fabric, forge or neoforge); icecore_java in gradle.properties says when Java 25 is needed.
$modernProjects = foreach ($loader in 'fabric', 'forge', 'neoforge') {
    Get-ChildItem (Join-Path $projectRoot 'mod') -Directory -Filter "$loader-*"
}
foreach ($project in $modernProjects) {
    $modernFabricWrapper = Join-Path $project.FullName 'gradlew.bat'
    if (-not (Test-Path $modernFabricWrapper)) { continue }
    $modernJavaHome = $fabricJavaHome
    $propertiesFile = Join-Path $project.FullName 'gradle.properties'
    $javaLine = Get-Content $propertiesFile -ErrorAction SilentlyContinue | Where-Object { $_ -match '^icecore_java=25' } | Select-Object -First 1
    if ($javaLine) {
        if (-not $java25Home) { throw "$($project.Name) requires a Java 25 JDK. Set ICECORE_JAVA25_HOME to its installation folder." }
        $modernJavaHome = $java25Home
    }
    $env:JAVA_HOME = $modernJavaHome
    & $modernFabricWrapper -p $project.FullName build
    if ($LASTEXITCODE -ne 0) {
        exit $LASTEXITCODE
    }
}
