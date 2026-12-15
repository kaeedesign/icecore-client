import { getPlayerSkin } from './player-skin';
import { existsSync } from 'node:fs';
import { islandHear, readVoiceMessage, sendVoiceMessage, fetchDevlog } from './community';
import { buyIceCoins, communityRequest, communityTags, curseForgeByFingerprint, downloadIcepackCode, icepackCodeInfo, isCommunityConfigured, openCommunityBilling, shareIcepack, uploadCommunityPicture, uploadShopFile } from './community';
import { app, BrowserWindow, clipboard, ClipboardItem, dialog, ipcMain, Menu, nativeImage, shell } from 'electron';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { release, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setLauncherPresence, setMinecraftPresence, setMinecraftServer, startDiscordPresence, stopDiscordPresence } from './discord-presence';
import { gameActivity, setGamePlaying } from './game-activity';
import { addPluginFiles, engineChoices, installPlugin, isEngine, listPlugins, removePlugin, searchPlugins, togglePlugin } from './server-engines';
import { allowPlayers, hostingDownload, hostingCommand, hostingLog, hostingState, kickPlayer, restartHosting, serverFolderFor, setHostingHandlers, shutdownHosting, startHosting, stopHosting, type HostOptions, type HostPlayer } from './hosting';
import {
  getAccounts,
  getSkinLibrary, syncCurrentSkin,
  getOwnedCapes,
  getWardrobe,
  wearCape,
  getSettings,
  maxMemoryGb,
  getAdminMinecraftName,
  getInstanceProfiles,
  instanceProfileId,
  hasDiscordImageUploadToken,
  getNewsPosts,
  getDiscordPosts,
  hasCurseForgeApiKey,
  saveCurseForgeApiKey,
  saveNewsPost,
  removeNewsPost,
  importSkin,
  initializeState,
  applySkin,
  removeSkin,
  renameSkin,
  removeAccount,
  selectAccount,
  selectSkin,
  updateSkin,
  setMicrosoftClientId,
  signInMicrosoft,
  updateSettings,
  saveDiscordImageUploadToken,
  uploadSkin,
} from './state';
import {
  addMods,
  importInstanceFiles,
  addModrinthMod,
  getVersionChoices,
  getInstanceDetails,
  getInstanceFolder,
  getModrinthVersions,
  getModsDirectory,
  inspectModpack,
  importModpack,
  makeIcepack,
  findGameScreenshot,
  listGameScreenshots,
  readGameScreenshot,
  renameGameScreenshot,
  saveEditedScreenshot,
  createInstance,
  deleteInstance,
  editInstanceProfile,
  launchSelectedVersion,
  isVersionInstalled,
  tidyInstanceFolders,
  listInstances,
  listMods,
  searchModrinthMods,
  searchCurseForgeMods,
  removeMod,
  modsSinceWorking,
  restoreLastWorkingMods,
  setCrashHandler,
  setRecapHandler,
  fpsHistory,
  playerProfile,
  achievementHappened,
  inspectModpackLink,
  installModpackLink,
  setBisectHandler,
  bisectState,
  bisectStart,
  bisectAnswer,
  bisectStop,
  checkServerMods,
  getSharedOptions,
  setSharedOptions,
  copySharedOptions,
  shaderDoctor,
  fixShaders,
  modsNeeding,
  spaceRoots,
  screenshotAsWallpaper,
  isMinecraftRunning,
  joinServerOnNextStart,
  checkMods,
  setModEnabled,
  removeInstancePack,
  requestedVersions,
  type MarketplaceCategory,
  type MarketplaceLoader,
} from './game';

import { addFiles, createEntry, listFiles, readFileContent, renameEntry, showInFolder, trashEntries, writeFileContent } from './instance-files';
import type { InstancePlace } from '../shared/types';
import { applyPerformanceProfile, getPerformanceProfile, type PerformanceProfile } from './performance-profiles';
import { backUpWorldNow, listWorldBackups, restoreWorldBackup } from './time-machine';
import { cleanSpace, scanSpace, type ShaderFix } from './extras';
import { listMapWorlds, mapTile } from './world-map';
import { similarMods } from './similar-mods';
import { addSavedServer, cleanAddress, listSavedServers, pingServer, removeSavedServer } from './servers';
import { getVersionArt } from './version-art';
import { getUpdateState, installUpdate, requireNewestVersion, startUpdates } from './updates';
import { spotifyVoice } from './spotify';
import { forgetIslandGame, islandInGame, setGameSocial, startGameLink, setCommunityTagHandler, setIslandLook, setIslandMirror, setMenuHandlers, setScreenshotHandlers } from './icecore-client';
import { keptInTray, startTray, startedHidden, watchMainWindow } from './tray';
import { javaFix, javaReport } from './java-doctor';
import { watchSeen } from './clip-helpers';
import { clipsGameStarted, clipsGameStopped, closeClips, registerClipScheme, startClips } from './clips';
import { liveListen, setupLive } from './community-live';
import { communitySession } from './community';
import { launcherYields } from './game-priority';
import { launcherDataFolder } from './data-folder';
import { registerPageStorage, savedLook } from './page-storage';

const currentDirectory = dirname(fileURLToPath(import.meta.url));
let mainWindow: BrowserWindow | undefined;
/** The game runs now (started by this launcher). */
let gameRunning = false;
/** The window was closed while the game ran: it only hid, and the launcher closes when the game does. */
let hiddenForGame = false;
let appQuitting = false;
app.on('before-quit', () => { appQuitting = true; });

app.setName('ICECORE Client');
// The network runs inside the main process instead of a process of its own: one fewer program in the background.
app.commandLine.appendSwitch('enable-features', 'NetworkServiceInProcess2');
app.setPath('userData', launcherDataFolder(app.getPath('appData')));
registerClipScheme();

function sendToRenderer(channel: string, value: unknown) {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(channel, value);
}

function getMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) throw new Error('Launcher window is unavailable.');
  return mainWindow;
}

// The server the player is on, for the Discord status.
let serverWatch: NodeJS.Timeout | undefined;

function startServerWatch() {
  stopServerWatch();
  const check = () => { void gameActivity().then((activity) => { if (activity) setMinecraftServer(activity.server); }).catch(() => undefined); };
  serverWatch = setInterval(check, 10_000);
  serverWatch.unref();
  check();
}

function stopServerWatch() {
  if (serverWatch) clearInterval(serverWatch);
  serverWatch = undefined;
}

function launchMinecraft() {
  requireNewestVersion();
  const owner = getMainWindow();
  return launchSelectedVersion(
    owner,
    (message) => sendToRenderer('game:progress', message),
    (code) => {
      gameRunning = false;
      // Closed during the game: now that the game is closed too, so is the launcher.
      if (hiddenForGame && mainWindow && !mainWindow.isDestroyed() && !mainWindow.isVisible()) setTimeout(() => app.quit(), 1500);
      forgetIslandGame(); stopServerWatch(); setLauncherPresence(); setGamePlaying(undefined); clipsGameStopped(); launcherYields(false); sendToRenderer('game:exit', code); },
    (message) => sendToRenderer('game:error', message),
    (version, loader, instanceId, elapsedMs) => sendToRenderer('game:playtime', { version, loader, instanceId, elapsedMs }),
    (version, loader) => {
      const settings = getSettings();
      const profileId = settings.instanceId ?? instanceProfileId(settings.version, settings.loader);
      const profile = getInstanceProfiles().find((entry) => entry.id === profileId && entry.version === version && entry.loader === loader);
      gameRunning = true;
      setMinecraftPresence(profile?.name ?? `Minecraft ${version}`, version, loader, profile?.discordAvatarUrl);
      launcherYields(true);
      try {
        setGamePlaying({ version, loader, folder: getInstanceFolder(version, loader, profileId), started: Date.now() });
        clipsGameStarted(getInstanceFolder(version, loader, profileId), profile?.name ?? `Minecraft ${version}`);
        startServerWatch();
      } catch {
        setGamePlaying(undefined);
      }
    },
    (message) => sendToRenderer('game:advice', message),
  );
}

async function isAdminAccount() {
  const configuredName = getAdminMinecraftName().trim().toLocaleLowerCase();
  if (!configuredName) return false;
  const accounts = await getAccounts().catch(() => []);
  return accounts.some((account) => account.selected && account.minecraftName?.trim().toLocaleLowerCase() === configuredName);
}

async function requireAdminAccount() {
  if (!await isAdminAccount()) throw new Error('Only the configured launcher administrator can change this.');
}

function showMainWindow() {
  const window = getMainWindow();
  if (window.isMinimized()) window.restore();
  window.show();
  // Windows does not let a background app take focus, so lift the window above the game for a moment.
  window.setAlwaysOnTop(true);
  window.focus();
  window.setAlwaysOnTop(false);
}

setCommunityTagHandler((uuids) => communityTags(getMainWindow(), uuids));

setMenuHandlers({
  look: savedLook,
  wardrobe: getWardrobe,
  wearCape: (id) => wearCape(getMainWindow(), id),
});

setScreenshotHandlers({
  copy: async (path) => {
    const image = nativeImage.createFromPath((await findGameScreenshot(path)).path);
    if (image.isEmpty()) throw new Error('The screenshot could not be read.');
    await clipboard.write([new ClipboardItem({ 'image/png': new Blob([new Uint8Array(image.toPNG())], { type: 'image/png' }) })]);
  },
  open: async (path) => {
    const { id } = await findGameScreenshot(path);
    showMainWindow();
    sendToRenderer('gallery:open', id);
  },
});

function registerHandlers() {
  registerPageStorage();
  ipcMain.handle('launcher:bootstrap', async () => {
    const [accountsResult, versionsResult, modsResult, instancesResult] = await Promise.allSettled([
      getAccounts(),
      getVersionChoices(),
      listMods(),
      listInstances(),
    ]);
    const accounts = accountsResult.status === 'fulfilled' ? accountsResult.value : [];
    const configuredName = getAdminMinecraftName().trim().toLocaleLowerCase();
    const selectedAccount = accounts.find((account) => account.selected);
    return {
      appVersion: app.getVersion(),
      settings: getSettings(),
      newsPosts: getNewsPosts(),
      accounts,
      maxMemoryGb: maxMemoryGb(),
      isAdmin: Boolean(configuredName && selectedAccount?.minecraftName?.trim().toLocaleLowerCase() === configuredName),
      versions: versionsResult.status === 'fulfilled'
        ? versionsResult.value
        : requestedVersions.map((id) => ({ id, minecraftAvailable: false, fabricAvailable: false, installed: isVersionInstalled(id) })),
      mods: modsResult.status === 'fulfilled' ? modsResult.value : [],
      instances: instancesResult.status === 'fulfilled' ? instancesResult.value : [],
      authError: accountsResult.status === 'rejected' ? String(accountsResult.reason) : undefined,
      versionError: versionsResult.status === 'rejected' ? String(versionsResult.reason) : undefined,
    };
  });
  ipcMain.handle('settings:save', async (_event, settings) => {
    if (settings?.discordImageHostUrl !== undefined || settings?.communityServerUrl !== undefined) await requireAdminAccount();
    const before = getSettings().shareStatus;
    const saved = await updateSettings(settings);
    if (saved.shareStatus !== before) {
      if (saved.shareStatus) startDiscordPresence();
      else {
        await stopDiscordPresence();
        if (isCommunityConfigured()) void communityRequest(getMainWindow(), 'POST', '/v1/presence', { offline: true }).catch(() => undefined);
      }
    }
    return saved;
  });
  ipcMain.handle('versions:art', () => getVersionArt(requestedVersions));
  ipcMain.handle('update:state', () => getUpdateState());
  ipcMain.handle('update:install', () => installUpdate(getMainWindow()));
  ipcMain.handle('community:configured', () => isCommunityConfigured());
  ipcMain.handle('community:request', (_event, method: unknown, path: unknown, body: unknown) => communityRequest(getMainWindow(), method, path, body));
  setupLive(communitySession, getMainWindow, (poke) => sendToRenderer('community:live', poke));
  ipcMain.handle('community:live', (_event, room: unknown) => liveListen(room));
  ipcMain.handle('community:voice-send', (_event, to: unknown, seconds: unknown, bytes: unknown) => sendVoiceMessage(getMainWindow(), to, seconds, bytes));
  ipcMain.handle('community:voice-read', (_event, path: unknown) => readVoiceMessage(path));
  ipcMain.handle('island:hear', (_event, bytes: unknown, language: unknown) => islandHear(getMainWindow(), bytes, language));
  ipcMain.on('island:mirror', (_event, message: unknown) => setIslandMirror(message));
  ipcMain.on('island:look', (_event, look: unknown) => setIslandLook(look));
  ipcMain.handle('island:away-now', () => islandInGame());
  ipcMain.handle('spotify:voice', (_event, action: unknown) => {
    if (action !== 'play' && action !== 'pause' && action !== 'next' && action !== 'previous') throw new Error('Unknown Spotify action.');
    return spotifyVoice(action);
  });
  // The island moves into the game while the game shows it, and comes back when it stops.
  // Said again every second too, so a reloaded window learns where the island is.
  let islandAway = false;
  let islandToldAt = 0;
  setInterval(() => {
    const away = islandInGame();
    if (away === islandAway && Date.now() - islandToldAt < 1000) return;
    islandAway = away;
    islandToldAt = Date.now();
    sendToRenderer('island:away', away);
  }, 250).unref();
  ipcMain.handle('community:upload', (_event, bytes: unknown) => uploadCommunityPicture(getMainWindow(), bytes));
  ipcMain.handle('community:billing', (_event, kind: unknown) => openCommunityBilling(getMainWindow(), kind));
  ipcMain.handle('shop:upload', (_event, kind: unknown, bytes: unknown) => uploadShopFile(getMainWindow(), kind, bytes));
  ipcMain.handle('shop:coins', (_event, pack: unknown) => buyIceCoins(getMainWindow(), pack));
  ipcMain.handle('license:read', () => readFile(join(app.getAppPath(), 'LICENSE'), 'utf8'));
  ipcMain.handle('player:skin', async (_event, uuid: unknown) => (await getPlayerSkin(uuid))?.url);
  ipcMain.handle('discord:image-token-status', async () => { await requireAdminAccount(); return hasDiscordImageUploadToken(); });
  ipcMain.handle('discord:image-token-save', async (_event, token: string) => { await requireAdminAccount(); return saveDiscordImageUploadToken(token); });
  ipcMain.handle('news:save', (_event, post) => saveNewsPost(post));
  ipcMain.handle('news:remove', (_event, id: string) => removeNewsPost(id));
  ipcMain.handle('news:devlog', () => fetchDevlog());
  ipcMain.handle('news:discord', () => getDiscordPosts());
  ipcMain.handle('gallery:list-screenshots', () => listGameScreenshots());
  ipcMain.handle('gallery:read-screenshot', (_event, id: string) => readGameScreenshot(id));
  ipcMain.handle('gallery:rename-screenshot', (_event, id: string, name: string) => renameGameScreenshot(id, name));
  ipcMain.handle('gallery:save-edited', (_event, id: string, image: Uint8Array) => saveEditedScreenshot(id, image));
  ipcMain.handle('auth:set-client-id', (_event, clientId: string) => setMicrosoftClientId(clientId));
  ipcMain.handle('auth:sign-in', (_event, clientId?: string) => signInMicrosoft(
    getMainWindow(),
    clientId,
    (message) => sendToRenderer('auth:progress', message),
  ));
  ipcMain.handle('auth:select-account', (_event, accountId: string) => selectAccount(accountId));
  ipcMain.handle('auth:remove-account', (_event, accountId: string) => removeAccount(accountId));
  ipcMain.handle('game:select-version', async (_event, version: string) => {
    if (!requestedVersions.includes(version)) throw new Error('That Minecraft version is not in this launcher profile.');
    return updateSettings({ version });
  });
  ipcMain.handle('game:launch', () => launchMinecraft());
  // Only reports the crash check found can be opened from the launcher.
  const crashReports = new Set<string>();
  setCrashHandler((notice) => {
    if (notice.reportPath) crashReports.add(notice.reportPath);
    sendToRenderer('game:crash', notice);
  });
  setRecapHandler((recap) => sendToRenderer('game:recap', recap));
  setHostingHandlers((lines) => sendToRenderer('hosting:log', lines), (state) => sendToRenderer('hosting:state', state));
  ipcMain.handle('shared-options:get', () => getSharedOptions());
  ipcMain.handle('shared-options:set', (_event, change: { enabled?: unknown; groups?: unknown }) => setSharedOptions(change ?? {}));
  ipcMain.handle('shared-options:copy', (_event, place: InstancePlace) => copySharedOptions(place.version, place.loader, place.instanceId));
  ipcMain.handle('servers:check-mods', (_event, address: string, place: InstancePlace) => checkServerMods(address, place.version, place.loader, place.instanceId));
  setBisectHandler((round) => sendToRenderer('bisect:round', round));
  ipcMain.handle('bisect:status', (_event, place: InstancePlace) => bisectState(place.version, place.loader, place.instanceId));
  ipcMain.handle('bisect:start', (_event, place: InstancePlace) => bisectStart(place.version, place.loader, place.instanceId));
  ipcMain.handle('bisect:answer', (_event, place: InstancePlace, broken: boolean) => bisectAnswer(place.version, place.loader, place.instanceId, broken));
  ipcMain.handle('bisect:stop', (_event, place: InstancePlace, switchOff: string[]) => bisectStop(place.version, place.loader, place.instanceId, switchOff));
  ipcMain.handle('friends:activity', () => gameActivity());
  ipcMain.handle('hosting:state', () => ({ state: hostingState(), log: hostingLog() }));
  ipcMain.handle('hosting:start', (_event, options: HostOptions) => startHosting(options));
  ipcMain.handle('hosting:stop', () => stopHosting());
  ipcMain.handle('hosting:restart', () => restartHosting());
  ipcMain.handle('hosting:command', (_event, text: string) => hostingCommand(text));
  ipcMain.handle('hosting:allow', (_event, players: HostPlayer[]) => allowPlayers(Array.isArray(players) ? players.filter((player) => player && typeof player.name === 'string' && /^\w{1,16}$/.test(player.name) && (player.uuid === undefined || /^[0-9a-f-]{32,36}$/i.test(player.uuid))) : []));
  ipcMain.handle('hosting:kick', (_event, name: string) => kickPlayer(name));
  ipcMain.handle('hosting:folder', async () => {
    const state = hostingState();
    if (!state.version || !state.loader) return;
    await shell.openPath(serverFolderFor({ version: state.version, loader: state.loader, profileId: state.profileId }));
  });
  // Server software and plugins for "Host your world". A place names the instance whose server folder is meant.
  const hostPlace = (place: InstancePlace) => {
    if (!place || typeof place.version !== 'string' || !['fabric', 'forge', 'neoforge'].includes(place.loader)) throw new Error('Pick an instance first.');
    return serverFolderFor({ version: place.version, loader: place.loader, profileId: place.instanceId });
  };
  const engineOf = (engine: unknown) => { if (!isEngine(engine)) throw new Error('Unknown server software.'); return engine; };
  ipcMain.handle('hosting:engines', (_event, place: InstancePlace) => engineChoices(place.version, place.loader));
  ipcMain.handle('hosting:plugins', (_event, place: InstancePlace) => listPlugins(hostPlace(place)));
  ipcMain.handle('hosting:plugins:add', async (_event, place: InstancePlace) => {
    const folder = hostPlace(place);
    const result = await dialog.showOpenDialog({ title: 'Add server plugins', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Plugin files', extensions: ['jar'] }] });
    if (!result.canceled) await addPluginFiles(folder, result.filePaths);
    return listPlugins(folder);
  });
  ipcMain.handle('hosting:plugins:remove', async (_event, place: InstancePlace, file: string) => { await removePlugin(hostPlace(place), String(file)); return listPlugins(hostPlace(place)); });
  ipcMain.handle('hosting:plugins:toggle', async (_event, place: InstancePlace, file: string, enabled: boolean) => { await togglePlugin(hostPlace(place), String(file), enabled === true); return listPlugins(hostPlace(place)); });
  ipcMain.handle('hosting:plugins:search', (_event, query: string, version: string, engine: string) => searchPlugins(String(query ?? ''), String(version), engineOf(engine)));
  ipcMain.handle('hosting:plugins:install', async (_event, place: InstancePlace, projectId: string, engine: string) => {
    const folder = hostPlace(place);
    const file = await installPlugin(folder, String(projectId), place.version, engineOf(engine), hostingDownload);
    return { file, plugins: await listPlugins(folder) };
  });
  ipcMain.handle('hosting:plugins:folder', async (_event, place: InstancePlace) => {
    const folder = join(hostPlace(place), 'plugins');
    await mkdir(folder, { recursive: true });
    await shell.openPath(folder);
  });
  ipcMain.handle('map:worlds', (_event, place: InstancePlace) => listMapWorlds(folderOf(place)));
  ipcMain.handle('map:tile', (_event, place: InstancePlace, world: string, dimension: string, x: number, z: number) => mapTile(folderOf(place), world, dimension, x, z));
  ipcMain.handle('modpack:link:inspect', (_event, text: string) => inspectModpackLink(text));
  ipcMain.handle('modpack:link:install', (_event, text: string, name?: string) => installModpackLink(text, typeof name === 'string' ? name : undefined));
  ipcMain.handle('mods:similar', (_event, place: InstancePlace) => similarMods(folderOf(place), place.version, place.loader));
  ipcMain.handle('player:profile', () => playerProfile());
  ipcMain.handle('achievements:event', (_event, name: string) => achievementHappened(name));
  ipcMain.handle('fps:history', (_event, place: InstancePlace) => fpsHistory(place.version, place.loader, place.instanceId));
  ipcMain.handle('shaders:doctor', (_event, place: InstancePlace) => shaderDoctor(place.version, place.loader, place.instanceId));
  ipcMain.handle('shaders:fix', (_event, place: InstancePlace, fix: ShaderFix) => fixShaders(place.version, place.loader, place.instanceId, fix));
  ipcMain.handle('mods:needed-by', (_event, name: string, place: InstancePlace) => modsNeeding(name, place.version, place.loader, place.instanceId));
  ipcMain.handle('space:scan', async () => scanSpace(await spaceRoots()));
  ipcMain.handle('space:clean', async (_event, ids: string[]) => {
    if (isMinecraftRunning()) throw new Error('Close Minecraft first: it still writes some of these files.');
    return cleanSpace(await spaceRoots(), ids);
  });
  ipcMain.handle('gallery:wallpaper', (_event, id: string) => screenshotAsWallpaper(id));
  ipcMain.handle('crash:open-report', async (_event, path: string) => {
    if (typeof path !== 'string' || !crashReports.has(path)) throw new Error('That is not a crash report.');
    const error = await shell.openPath(path);
    if (error) throw new Error('Could not open the report: ' + error);
  });
  ipcMain.handle('java:report', () => javaReport());
  ipcMain.handle('java:fix', (_event, fix: 'automatic' | 'repair') => javaFix(fix));
  ipcMain.handle('instance:performance:get', (_event, place: InstancePlace) => getPerformanceProfile(folderOf(place)));
  ipcMain.handle('instance:performance:set', (_event, place: InstancePlace, profile: PerformanceProfile) => {
    if (isMinecraftRunning()) throw new Error('Close Minecraft first: it saves its own settings when it closes.');
    return applyPerformanceProfile(folderOf(place), place.version, profile);
  });
  ipcMain.handle('worlds:backups', (_event, place: InstancePlace) => listWorldBackups(folderOf(place)));
  ipcMain.handle('worlds:backup-now', (_event, place: InstancePlace, world: string) => backUpWorldNow(folderOf(place), world));
  ipcMain.handle('worlds:restore', (_event, place: InstancePlace, world: string, id: string) => {
    if (isMinecraftRunning()) throw new Error('Close Minecraft first: the world is open in the game.');
    return restoreWorldBackup(folderOf(place), world, id);
  });
  ipcMain.handle('mods:since-working', (_event, place: InstancePlace) => modsSinceWorking(place.version, place.loader, place.instanceId));
  ipcMain.handle('mods:restore-working', (_event, place: InstancePlace) => restoreLastWorkingMods(place.version, place.loader, place.instanceId));
  ipcMain.handle('servers:list', (_event, place: InstancePlace) => listSavedServers(folderOf(place)));
  ipcMain.handle('servers:add', (_event, place: InstancePlace, name: string, address: string) => addSavedServer(folderOf(place), name, address));
  ipcMain.handle('servers:remove', (_event, place: InstancePlace, address: string) => removeSavedServer(folderOf(place), address));
  ipcMain.handle('servers:ping', (_event, address: string) => pingServer(address));
  ipcMain.handle('game:launch-version', async (_event, version: string, loader?: 'fabric' | 'forge' | 'neoforge', instanceId?: string, server?: string) => {
    if (!requestedVersions.includes(version)) throw new Error('That Minecraft version is not in this launcher profile.');
    joinServerOnNextStart(server ? cleanAddress(server) : undefined);
    const selectedLoader = loader ?? getSettings().loader;
    if (!['fabric', 'forge', 'neoforge'].includes(selectedLoader)) throw new Error('Invalid mod loader.');
    const profiles = getInstanceProfiles().filter((profile) => profile.version === version && profile.loader === selectedLoader);
    const selectedProfile = instanceId
      ? profiles.find((profile) => profile.id === instanceId)
      : profiles.find((profile) => profile.id === getSettings().instanceId)
        ?? profiles.find((profile) => profile.id === instanceProfileId(version, selectedLoader))
        ?? profiles[0];
    if (instanceId && !selectedProfile) throw new Error('That instance profile is no longer available.');
    await updateSettings({ version, loader: selectedLoader, instanceId: selectedProfile?.id ?? instanceProfileId(version, selectedLoader) });
    return launchMinecraft();
  });
  ipcMain.handle('instance:details', (_event, version: string, section: 'mods' | 'shaders' | 'resourcepacks' | 'datapacks' | 'files' | 'logs' | 'worlds' | 'fps' | 'map', loader?: 'fabric' | 'forge' | 'neoforge', instanceId?: string) =>
    getInstanceDetails(version, section, loader, instanceId));
  const folderOf = (place: InstancePlace) => getInstanceFolder(place.version, place.loader, place.instanceId);
  ipcMain.handle('files:list', (_event, place: InstancePlace, path: string) => listFiles(folderOf(place), path));
  ipcMain.handle('files:read', (_event, place: InstancePlace, path: string) => readFileContent(folderOf(place), path));
  ipcMain.handle('files:write', (_event, place: InstancePlace, path: string, text: string, modified: number, force?: boolean) => writeFileContent(folderOf(place), path, text, modified, force === true));
  ipcMain.handle('files:create', (_event, place: InstancePlace, path: string, name: string, folder: boolean) => createEntry(folderOf(place), path, name, folder === true));
  ipcMain.handle('files:rename', (_event, place: InstancePlace, path: string, name: string) => renameEntry(folderOf(place), path, name));
  ipcMain.handle('files:trash', (_event, place: InstancePlace, paths: string[]) => trashEntries(folderOf(place), paths));
  ipcMain.handle('files:add', (_event, place: InstancePlace, path: string, sources: string[]) => addFiles(folderOf(place), path, sources));
  ipcMain.handle('files:open-folder', (_event, place: InstancePlace, path: string) => showInFolder(folderOf(place), path));
  ipcMain.handle('instance:modpack:inspect', (_event, path: string) => inspectModpack(path));
  ipcMain.handle('instance:modpack:import', (_event, path: string, name?: string) => importModpack(path, name));
  // .icepack: a whole instance in one file, or behind an install code.
  ipcMain.handle('instance:icepack:save', async (_event, version: string, loader: 'fabric' | 'forge' | 'neoforge', instanceId?: string) => {
    const pack = await makeIcepack(version, loader, instanceId, 'file');
    const result = await dialog.showSaveDialog(getMainWindow(), {
      title: 'Save .icepack',
      defaultPath: join(app.getPath('downloads'), `${pack.name.replace(/[\\/:*?"<>|]/g, '_')}.icepack`),
      filters: [{ name: 'ICECORE pack', extensions: ['icepack'] }],
    });
    if (result.canceled || !result.filePath) return undefined;
    await writeFile(result.filePath, pack.data);
    return { path: result.filePath, linked: pack.linked, included: pack.included, skipped: pack.skipped };
  });
  ipcMain.handle('instance:icepack:code', async (_event, version: string, loader: 'fabric' | 'forge' | 'neoforge', instanceId?: string) => {
    // Mods that are not on Modrinth are looked for on CurseForge, so the code brings every mod it can.
    const pack = await makeIcepack(version, loader, instanceId, 'code', (prints) => curseForgeByFingerprint(getMainWindow(), prints));
    return { code: await shareIcepack(getMainWindow(), pack.data), linked: pack.linked, included: pack.included, skipped: pack.skipped };
  });
  ipcMain.handle('icepack:code:inspect', (_event, code: string) => icepackCodeInfo(code));
  ipcMain.handle('icepack:code:install', async (_event, code: string, name?: string) => {
    const data = await downloadIcepackCode(code);
    const directory = await mkdtemp(join(tmpdir(), 'icecore-code-'));
    try {
      const file = join(directory, 'pack.icepack');
      await writeFile(file, data);
      return await importModpack(file, name, 'code');
    } finally {
      await rm(directory, { recursive: true, force: true }).catch(() => undefined);
    }
  });
  ipcMain.handle('instance:create', (_event, version: string, loader: 'fabric' | 'forge' | 'neoforge', name: string) => createInstance(version, loader, name));
  ipcMain.handle('instance:profile:update', (_event, id: string, update) => editInstanceProfile(id, update));
  ipcMain.handle('instance:delete', (_event, id: string) => deleteInstance(id));
  ipcMain.handle('mods:choose', async (_event, version?: string, loader?: 'fabric' | 'forge' | 'neoforge', instanceId?: string) => {
    const settings = getSettings();
    const selectedVersion = version ?? settings.version;
    const selectedLoader = loader ?? settings.loader;
    const selectedId = instanceId ?? settings.instanceId;
    const result = await dialog.showOpenDialog({
      title: 'Add Minecraft mods',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Java mod files', extensions: ['jar'] }],
    });
    if (result.canceled) return listMods(selectedVersion, selectedLoader, selectedId);
    await addMods(result.filePaths, selectedVersion, selectedLoader, selectedId);
    return listMods(selectedVersion, selectedLoader, selectedId);
  });
  ipcMain.handle('mods:set-enabled', (_event, name: string, enabled: boolean, version: string, loader: 'fabric' | 'forge' | 'neoforge', instanceId?: string) => setModEnabled(name, enabled === true, version, loader, instanceId));
  ipcMain.handle('mods:check', (_event, version: string, loader: 'fabric' | 'forge' | 'neoforge', instanceId?: string) => checkMods(version, loader, instanceId));
  ipcMain.handle('mods:remove', (_event, name: string, version?: string, loader?: 'fabric' | 'forge' | 'neoforge', instanceId?: string) => removeMod(name, version, loader, instanceId));
  ipcMain.handle('instance:import-files', (_event, paths: string[], version: string, loader: 'fabric' | 'forge' | 'neoforge', section: 'mods' | 'shaders' | 'resourcepacks' | 'datapacks', world?: string, instanceId?: string) => importInstanceFiles(paths, version, loader, section, world, instanceId));
  ipcMain.handle('instance:remove-pack', (_event, version: string, loader: 'fabric' | 'forge' | 'neoforge', section: 'shaders' | 'resourcepacks' | 'datapacks', fileName: string, world?: string, instanceId?: string) => removeInstancePack(version, loader, section, fileName, world, instanceId));
  ipcMain.handle('mods:open-folder', async (_event, version: string, loader: 'fabric' | 'forge' | 'neoforge', instanceId?: string) => {
    const directory = getModsDirectory(version, loader, instanceId);
    await mkdir(directory, { recursive: true });
    const error = await shell.openPath(directory);
    if (error) throw new Error(`Could not open the mods folder: ${error}`);
  });
  ipcMain.handle('modrinth:search', (_event, query: string, category: MarketplaceCategory, version: string, loader: MarketplaceLoader, page: number) => searchModrinthMods(query, category, version, loader, page));
  ipcMain.handle('curseforge:search', (_event, query: string, category: 'mod' | 'modpack', version: string, loader: MarketplaceLoader, page: number) => searchCurseForgeMods(query, category, version, loader, page));
  ipcMain.handle('curseforge:key-status', () => hasCurseForgeApiKey());
  ipcMain.handle('curseforge:key-save', (_event, key: string) => saveCurseForgeApiKey(key));
  ipcMain.handle('marketplace:open-project', async (_event, provider: 'modrinth' | 'curseforge', category: 'mod' | 'modpack', slug: string) => {
    if (!['modrinth', 'curseforge'].includes(provider) || !['mod', 'modpack'].includes(category) || typeof slug !== 'string' || !/^[a-zA-Z0-9-]{1,120}$/.test(slug)) {
      throw new Error('Invalid marketplace project.');
    }
    const url = provider === 'modrinth'
      ? `https://modrinth.com/${category}/${slug}`
      : `https://www.curseforge.com/minecraft/${category === 'modpack' ? 'modpacks' : 'mc-mods'}/${slug}`;
    await shell.openExternal(url);
  });
  ipcMain.handle('modrinth:versions', (_event, projectId: string, version: string, loader: 'fabric' | 'forge' | 'neoforge') => getModrinthVersions(projectId, version, loader));
  ipcMain.handle('modrinth:add', (_event, projectId: string, category: MarketplaceCategory, version: string, loader: 'fabric' | 'forge' | 'neoforge', world?: string, releaseId?: string, instanceId?: string) => addModrinthMod(projectId, category, version, loader, world, releaseId, undefined, instanceId));
  ipcMain.handle('modrinth:replace', (_event, projectId: string, version: string, loader: 'fabric' | 'forge' | 'neoforge', fileName: string, releaseId: string, instanceId?: string) => addModrinthMod(projectId, 'mod', version, loader, undefined, releaseId, fileName, instanceId));
  ipcMain.handle('skin:choose', async (_event, variant: 'classic' | 'slim') => {
    const result = await dialog.showOpenDialog({
      title: 'Choose a Minecraft skin',
      properties: ['openFile'],
      filters: [{ name: 'PNG image', extensions: ['png'] }],
    });
    if (result.canceled || !result.filePaths[0]) return '';
    const image = await readFile(result.filePaths[0]);
    return uploadSkin(getMainWindow(), image, result.filePaths[0].split(/[\\/]/).pop() ?? 'skin.png', variant);
  });
  ipcMain.handle('skins:list', () => getSkinLibrary());
  ipcMain.handle('skins:sync', () => syncCurrentSkin());
  ipcMain.handle('skins:capes', () => getOwnedCapes(getMainWindow()));
  ipcMain.handle('skins:import', async (_event, variant: 'classic' | 'slim', capeId?: string | null) => {
    const result = await dialog.showOpenDialog({
      title: 'Add a Minecraft skin',
      properties: ['openFile'],
      filters: [{ name: 'PNG skin', extensions: ['png'] }],
    });
    if (result.canceled || !result.filePaths[0]) return getSkinLibrary();
    return importSkin(result.filePaths[0], variant, capeId);
  });
  ipcMain.handle('skins:select', (_event, id: string) => selectSkin(id));
  ipcMain.handle('skins:update', (_event, id: string, variant: 'classic' | 'slim', capeId?: string | null) => updateSkin(id, variant, capeId));
  ipcMain.handle('skins:rename', (_event, id: string, name: string) => renameSkin(id, name));
  ipcMain.handle('skins:import-file', (_event, path: string, variant: 'classic' | 'slim', capeId?: string | null) => importSkin(path, variant, capeId));
  ipcMain.handle('skins:remove', (_event, id: string) => removeSkin(id));
  ipcMain.handle('skins:apply', (_event, id: string) => applySkin(getMainWindow(), id));
  ipcMain.handle('settings:choose-game-directory', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Choose Minecraft data directory',
      properties: ['openDirectory', 'createDirectory'],
      defaultPath: getSettings().gameDirectory,
    });
    if (!result.canceled && result.filePaths[0]) return updateSettings({ gameDirectory: result.filePaths[0] });
    return getSettings();
  });
  ipcMain.handle('settings:choose-java', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Choose Java executable',
      properties: ['openFile'],
      filters: [{ name: 'Java executable', extensions: ['exe'] }],
    });
    if (!result.canceled && result.filePaths[0]) return updateSettings({ javaPath: result.filePaths[0] });
    return getSettings();
  });
  ipcMain.handle('settings:open-game-directory', async () => {
    await shell.openPath(getSettings().gameDirectory);
  });
  ipcMain.handle('links:minecraft-api-review', async () => {
    await shell.openExternal('https://aka.ms/mce-reviewappid');
  });
}

// backgroundMaterial needs Windows 11 22H2.
const glassWindow = process.platform === 'win32' && Number(release().split('.')[2]) >= 22621;

let windowSeen = true;
ipcMain.handle('window:seen', () => windowSeen);

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 1024,
    minHeight: 576,
    fullscreen: false,
    show: !startedHidden(),
    icon: join(currentDirectory, '../renderer/icecore-crown.ico'),
    // Windows 11 blurs the desktop behind the window; older systems show the plain dark color.
    ...(glassWindow ? { backgroundMaterial: 'acrylic' as const, backgroundColor: '#00000000' } : { backgroundColor: '#07111d' }),
    autoHideMenuBar: true,
    ...(process.platform === 'win32' ? {
      // Not using "transparent" keeps Windows 11's native rounded corners, resizing and shadow.
      titleBarStyle: 'hidden' as const,
      // One pixel shorter than the 32px HTML title bar so its bottom border runs under the window buttons.
      titleBarOverlay: { color: glassWindow ? '#00000000' : '#07111d', symbolColor: '#c4eaf3', height: 31 },
    } : {}),
    webPreferences: {
      preload: join(currentDirectory, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // The island listens after "hey <name>" without a click first, also while the game is in front.
      autoplayPolicy: 'no-user-gesture-required',
      // It keeps hearing "hey <name>" while hidden behind the game or a stream: no slowed timers in the background.
      backgroundThrottling: false,
    },
  });
  mainWindow.removeMenu();
  // The hidden clip recorder must not keep the launcher running after its window is closed.
  mainWindow.on('closed', () => closeClips());
  watchMainWindow(mainWindow);
  // While the game runs, closing the window only hides it: the island (in the game), clips, voice commands, music and
  // the game's link to the launcher keep working. The launcher closes by itself when the game does.
  mainWindow.on('close', (event) => {
    if (appQuitting || !gameRunning || keptInTray()) return;
    event.preventDefault();
    mainWindow?.hide();
    hiddenForGame = true;
  });
  mainWindow.on('show', () => { hiddenForGame = false; });
  // Whether the window can be seen on any screen: the page keeps its animations only then (also without focus).
  const stopSeen = watchSeen(mainWindow, (seen) => { windowSeen = seen; sendToRenderer('window:seen', seen); });
  mainWindow.on('closed', stopSeen);

  if (process.env.ELECTRON_RENDERER_URL) {
    void mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    void mainWindow.loadFile(join(currentDirectory, '../renderer/index.html'));
  }
}

/** The ICECORE logo for the tray icon: built with the page, or from public/ while developing. */
function launcherIcon() {
  const built = join(currentDirectory, '../renderer/icecore-logo.ico');
  const source = join(app.getAppPath(), 'public/icecore-logo.ico');
  return existsSync(built) ? built : source;
}

// One launcher at a time, also in development: opening it again (also while it waits in the tray) shows the one that
// runs. Two at once would both write the same save file and could wipe each other's changes.
if (!app.requestSingleInstanceLock()) app.exit(0);
app.on('second-instance', () => {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
});

app.whenReady().then(async () => {
  await initializeState();
  await tidyInstanceFolders().catch((error: unknown) => console.warn('Instance folders:', error));
  delete process.env.ICECORE_ADMIN_MINECRAFT_NAME;
  const imageHostUrl = process.env.ICECORE_DISCORD_IMAGE_HOST_URL?.trim();
  const imageUploadToken = process.env.ICECORE_DISCORD_IMAGE_UPLOAD_TOKEN?.trim();
  delete process.env.ICECORE_DISCORD_IMAGE_HOST_URL;
  delete process.env.ICECORE_DISCORD_IMAGE_UPLOAD_TOKEN;
  if (imageHostUrl) await updateSettings({ discordImageHostUrl: imageHostUrl });
  if (imageUploadToken) await saveDiscordImageUploadToken(imageUploadToken);
  if (getSettings().shareStatus) startDiscordPresence();
  registerHandlers();
  // The game's Friends page is answered by the launcher window, which knows the account and the microphone.
  setGameSocial(async (op, args) => {
    const window = getMainWindow();
    if (!window || window.isDestroyed()) throw new Error('Open the launcher to use friends.');
    return window.webContents.executeJavaScript(`window.__icecoreSocial ? window.__icecoreSocial(${JSON.stringify(op)}, ${JSON.stringify(args)}) : { error: 'The launcher is still starting.' }`, true);
  });
  await startGameLink().catch((error: unknown) => console.warn('Game link:', error));
  await startClips(sendToRenderer).catch((error: unknown) => console.warn('Clips:', error));
  Menu.setApplicationMenu(null);
  createWindow();
  await startTray(() => mainWindow ?? undefined, launcherIcon()).catch((error: unknown) => console.warn('Tray:', error));
  startUpdates((state) => sendToRenderer('update:changed', state), getMainWindow);
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

let hostingClosed = false;
app.on('before-quit', (event) => {
  void stopDiscordPresence();
  // A hosted world is saved before the launcher closes.
  if (!hostingClosed && ['starting', 'running', 'preparing'].includes(hostingState().status)) {
    event.preventDefault();
    hostingClosed = true;
    void shutdownHosting().finally(() => app.quit());
  }
});