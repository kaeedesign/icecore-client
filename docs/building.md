# Building from source

## What you need

- Windows 10 or 11
- [Node.js 24](https://nodejs.org)
- JDK 8, 21 and 25, only if you build the in-game client

## Run the launcher

```powershell
npm install
npm run dev
```

## Build the in-game client

Point these variables at your JDK folders, then build:

```powershell
$env:JAVA_HOME = "C:\path\to\jdk-8"
$env:ICECORE_JAVA21_HOME = "C:\path\to\jdk-21"
$env:ICECORE_JAVA25_HOME = "C:\path\to\jdk-25"
npm run build:client
```

This builds one client for every supported Minecraft version and loader, so the first run takes a while.

## Build the installer

Build the in-game client first, then:

```powershell
npm run dist
```

The installer appears in `release`.

`npm run installer:preview` opens the installer window without installing anything.

## Where things are

| Folder | What is in it |
| --- | --- |
| `src/main` | Starting the game, downloads, accounts |
| `src/renderer` | The launcher's pages |
| `mod` | The in-game client, one project for each version and loader |
| `mod/shared-ui`, `mod/modern-ui` | Code shared between those projects |
| `build/installer` | The installer window |
