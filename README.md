# ICECORE Client

ICECORE Client is a Windows launcher for Minecraft: Java Edition. It installs and starts the game with Fabric, Forge or NeoForge, signs in with Microsoft, keeps instances and mods separate, browses Modrinth, and manages skins and capes. It also adds an in-game client with HUD modules and a settings menu.

It is not affiliated with Mojang or Microsoft. You need to own Minecraft: Java Edition.

## Download

Get the installer from the [download page](https://icecore-community.icecore-launcher.workers.dev/download). To remove it, use **Settings → Apps → Installed apps → ICECORE Client → Uninstall** in Windows.

## Code signing policy

See [CODE_SIGNING.md](CODE_SIGNING.md) and the [privacy policy](PRIVACY.md).

## Run

With Node.js 24 LTS and a Java 8 JDK installed:

```powershell
npm install
npm run dev
```

This workspace also includes a portable Node 24 runtime under `.tools` on the current machine. From PowerShell, run `.\start.ps1` to start the desktop app without adding Node to the system PATH.

To check the production build:

```powershell
npm run build
```

To create a Windows installer:

```powershell
npm run dist
```

The build compiles the ICECORE clients for Minecraft 1.8.9 Forge and Legacy Fabric, then bundles them with the launcher. Forge requires Java 8; Legacy Fabric requires Java 21. Set `JAVA_HOME` for Java 8 and `ICECORE_JAVA21_HOME` for Java 21 if they are not installed under `%LOCALAPPDATA%\ICECORE-tools`.

## Microsoft Sign-In

The first sign-in needs a Microsoft Entra public-client app registration:

1. Register an app that allows personal Microsoft accounts.
2. Add the **Mobile and desktop applications** platform and `http://localhost:53682` as a redirect URI. Use that exact URI and platform type.
3. Do not create a client secret. This is a desktop public client and uses OAuth authorization code with PKCE.
4. Copy the application (client) ID into **Settings → Microsoft account**.
5. Open the account menu in the top-right corner and choose **Add account**.

The launcher opens Microsoft's page in your system browser, then automatically exchanges the returned token with Xbox Live and Minecraft, checks Java Edition ownership, and saves the MSAL cache with Windows secure storage. Microsoft still requires the account owner to complete sign-in and consent; the launcher never collects a Microsoft password. The account must own Minecraft: Java Edition.

New third-party launchers also require Minecraft Java game-service API approval. A `403 Invalid app registration` from `login_with_xbox` means the app ID has not been approved yet; request access at <https://aka.ms/mce-reviewappid>. Entra redirect settings alone cannot grant this approval.

## Versions And Mods

The launcher checks the official Minecraft and Fabric metadata before enabling a version. Choose Fabric, Forge or NeoForge using the loader selector; not every loader is available for every version. Minecraft 1.8.9 uses **Legacy Fabric** when Fabric is selected. Instances and mods are stored separately per Minecraft version and loader; existing Fabric files remain in their original locations. Modrinth searches use the selected version and loader. Only install `.jar` files from sources you trust, because mods run code in the game process.

Game files use the selected Minecraft data directory. When no compatible Java runtime is found, the launcher downloads the matching Mojang-managed runtime.

Open an instance and choose **Browse mods** to search Modrinth for mods, shaders, resource packs, and data packs. Downloads are saved to that instance, and installed items appear in its corresponding tabs with artwork when available. Data packs must be installed into an existing world. Shader packs also require a compatible shader loader such as Iris or OptiFine. Mods and packs can contain executable or game-altering content; install projects you trust.

The built-in ICECORE client targets Minecraft 1.8.9 Forge and Legacy Fabric. The launcher adds the matching jar as a loader-managed classpath library rather than placing it in the instance `mods` folder. Other launcher version/loader combinations do not have an ICECORE client build yet.

## Fabric Loading Screen

To set up the ICECORE loading screen for existing Fabric instances, run:

```powershell
node scripts/setup-drippy-loading.mjs 26.3 26.2 1.21.11 1.21.1
```

The setup downloads FancyMenu, Drippy Loading Screen, and their Fabric dependencies from Modrinth, verifies their hashes, and installs the ICECORE layout without replacing existing mods or FancyMenu files. It skips versions without an existing Fabric instance. These mods do not support 1.8.9 Fabric. Forge and NeoForge are not changed.

## Discord News

ICECORE can display the latest 20 text messages from a Discord channel. Create a Discord bot, enable its Message Content intent in the Discord Developer Portal, and grant it View Channel and Read Message History permissions in the chosen channel. Set `ICECORE_DISCORD_BOT_TOKEN` as a user environment variable on the PC running the launcher, restart ICECORE, then enter the channel ID under **News & announcements → Discord settings**. Use **Refresh** to reload messages. Clear the channel ID to disconnect.

The bot token remains in the main process and is not included in the application or its saved settings. This direct connection is for a trusted private installation: anyone with access to that PC or process may be able to obtain the token. Do not distribute the bot token or a launcher configured with it. To show the same Discord feed to other users, run a separate server-side service that holds the token and exposes a public read-only feed; each user's launcher cannot safely contain the shared bot token. Local posts remain on the PC where they were created.

## Notes

The app is Windows-focused. Real Microsoft sign-in requires the public client ID from your own app registration. No client secret, password, or token is committed to this project.

## License

ICECORE Launcher is licensed under the GNU General Public License, version 3 only. See [LICENSE](LICENSE) for the full text. Third-party dependencies and assets remain under their respective upstream licenses.

The GPL license does not make Windows consider the installer verified. Windows reputation warnings are separate from licensing and generally require a trusted code-signing certificate and reputation.
