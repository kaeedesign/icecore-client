import { contextBridge, ipcRenderer, webUtils, type IpcRendererEvent } from 'electron';
import type { BisectRound, CommunityPoke, CrashNotice, HostState, SessionRecap, LauncherBridge, UpdateState } from '../shared/types';

const launcher: LauncherBridge = {
  getBootstrap: () => ipcRenderer.invoke('launcher:bootstrap'),
  saveNewsPost: (post) => ipcRenderer.invoke('news:save', post),
  removeNewsPost: (id) => ipcRenderer.invoke('news:remove', id),
  devlog: () => ipcRenderer.invoke('news:devlog'),
  getDiscordPosts: () => ipcRenderer.invoke('news:discord'),
  listGameScreenshots: () => ipcRenderer.invoke('gallery:list-screenshots'),
  readGameScreenshot: (id) => ipcRenderer.invoke('gallery:read-screenshot', id),
  renameGameScreenshot: (id, name) => ipcRenderer.invoke('gallery:rename-screenshot', id, name),
  saveEditedScreenshot: (id, image) => ipcRenderer.invoke('gallery:save-edited', id, image),
  clipSettings: () => ipcRenderer.invoke('clips:settings'),
  setClipSettings: (change) => ipcRenderer.invoke('clips:set', change),
  listClips: () => ipcRenderer.invoke('clips:list'),
  takeClip: (reason?: 'island') => ipcRenderer.invoke('clips:take', reason),
  deleteClip: (id) => ipcRenderer.invoke('clips:delete', id),
  revealClip: (id) => ipcRenderer.invoke('clips:reveal', id),
  openClipsFolder: () => ipcRenderer.invoke('clips:folder'),
  renameClip: (id, name) => ipcRenderer.invoke('clips:rename', id, name),
  clipDetails: (id) => ipcRenderer.invoke('clips:details', id),
  exportClip: (id, edit) => ipcRenderer.invoke('clips:export', id, edit),
  copyClip: (id) => ipcRenderer.invoke('clips:copy', id),
  uploadClipToCommunity: (id) => ipcRenderer.invoke('clips:community-upload', id),
  shareClipLink: (id, title, edit) => ipcRenderer.invoke('clips:share-link', id, title, edit),
  clipTrackFiles: (id) => ipcRenderer.invoke('clips:track-files', id),
  clipMicrophones: () => ipcRenderer.invoke('clips:microphones'),
  clipSources: () => ipcRenderer.invoke('clips:sources'),
  windowSeen: () => ipcRenderer.invoke('window:seen'),
  onWindowSeen: (listener) => {
    const handler = (_event: IpcRendererEvent, seen: boolean) => listener(seen);
    ipcRenderer.on('window:seen', handler);
    return () => ipcRenderer.removeListener('window:seen', handler);
  },
  onClipProgress: (listener) => {
    const handler = (_event: IpcRendererEvent, value: { id: string; ratio: number }) => listener(value);
    ipcRenderer.on('clips:export-progress', handler);
    return () => ipcRenderer.removeListener('clips:export-progress', handler);
  },
  onClipSaved: (listener) => {
    const handler = (_event: IpcRendererEvent, clip: { id: string; name: string }) => listener(clip);
    ipcRenderer.on('clips:saved', handler);
    return () => ipcRenderer.removeListener('clips:saved', handler);
  },
  onClipNotice: (listener) => {
    const handler = (_event: IpcRendererEvent, message: string) => listener(message);
    ipcRenderer.on('clips:notice', handler);
    return () => ipcRenderer.removeListener('clips:notice', handler);
  },
  javaReport: () => ipcRenderer.invoke('java:report'),
  javaFix: (fix) => ipcRenderer.invoke('java:fix', fix),
  trayAction: (action) => ipcRenderer.invoke('tray:action', action),
  traySettings: () => ipcRenderer.invoke('tray:settings'),
  setCloseToTray: (enabled) => ipcRenderer.invoke('tray:set', { closeToTray: enabled }),
  setStartWithWindows: (enabled) => ipcRenderer.invoke('tray:set', { startWithWindows: enabled }),
  onTrayShown: (listener) => {
    const handler = () => listener();
    ipcRenderer.on('tray:shown', handler);
    return () => ipcRenderer.removeListener('tray:shown', handler);
  },
  onTrayCommand: (listener) => {
    const play = () => listener('play');
    const clips = () => listener('clips');
    ipcRenderer.on('tray:play', play);
    ipcRenderer.on('tray:clips', clips);
    return () => { ipcRenderer.removeListener('tray:play', play); ipcRenderer.removeListener('tray:clips', clips); };
  },
  voiceSound: (bytes) => ipcRenderer.send('voice:sound', bytes),
  islandAwayNow: () => ipcRenderer.invoke('island:away-now'),
  spotifyVoice: (action) => ipcRenderer.invoke('spotify:voice', action),
  islandMirror: (message) => ipcRenderer.send('island:mirror', message),
  islandLook: (look) => ipcRenderer.send('island:look', look),
  onIslandAway: (listener) => {
    const handler = (_event: IpcRendererEvent, away: boolean) => listener(away === true);
    ipcRenderer.on('island:away', handler);
    return () => ipcRenderer.removeListener('island:away', handler);
  },
  voiceWanted: () => ipcRenderer.invoke('voice:wanted'),
  freeMemory: () => ipcRenderer.invoke('system:free-memory'),
  onVoiceMic: (listener) => {
    const handler = () => listener();
    ipcRenderer.on('voice:mic', handler);
    return () => ipcRenderer.removeListener('voice:mic', handler);
  },
  onVoiceCommand: (listener) => {
    const handler = (_event: IpcRendererEvent, command: string) => listener(command);
    ipcRenderer.on('voice:command', handler);
    return () => ipcRenderer.removeListener('voice:command', handler);
  },
  onOpenScreenshot: (listener) => {
    const handler = (_event: IpcRendererEvent, id: string) => listener(id);
    ipcRenderer.on('gallery:open', handler);
    return () => ipcRenderer.removeListener('gallery:open', handler);
  },
  saveSettings: (settings) => ipcRenderer.invoke('settings:save', settings),
  hasDiscordImageUploadToken: () => ipcRenderer.invoke('discord:image-token-status'),
  saveDiscordImageUploadToken: (token) => ipcRenderer.invoke('discord:image-token-save', token),
  setMicrosoftClientId: (clientId) => ipcRenderer.invoke('auth:set-client-id', clientId),
  signInMicrosoft: (clientId) => ipcRenderer.invoke('auth:sign-in', clientId),
  selectAccount: (accountId) => ipcRenderer.invoke('auth:select-account', accountId),
  removeAccount: (accountId) => ipcRenderer.invoke('auth:remove-account', accountId),
  selectVersion: (version) => ipcRenderer.invoke('game:select-version', version),
  launchGame: () => ipcRenderer.invoke('game:launch'),
  launchVersion: (version, loader, instanceId, server) => ipcRenderer.invoke('game:launch-version', version, loader, instanceId, server),
  getInstanceDetails: (version, section, loader, instanceId) => ipcRenderer.invoke('instance:details', version, section, loader, instanceId),
  createInstance: (version, loader, name) => ipcRenderer.invoke('instance:create', version, loader, name),
  updateInstanceProfile: (id, update) => ipcRenderer.invoke('instance:profile:update', id, update),
  deleteInstance: (id) => ipcRenderer.invoke('instance:delete', id),
  inspectModpack: (file) => ipcRenderer.invoke('instance:modpack:inspect', webUtils.getPathForFile(file)),
  importModpack: (file, name) => ipcRenderer.invoke('instance:modpack:import', webUtils.getPathForFile(file), name),
  saveIcepack: (version, loader, instanceId) => ipcRenderer.invoke('instance:icepack:save', version, loader, instanceId),
  shareIcepackCode: (version, loader, instanceId) => ipcRenderer.invoke('instance:icepack:code', version, loader, instanceId),
  inspectIcepackCode: (code) => ipcRenderer.invoke('icepack:code:inspect', code),
  installIcepackCode: (code, name) => ipcRenderer.invoke('icepack:code:install', code, name),
  onAuthProgress: (listener) => {
    const handler = (_event: IpcRendererEvent, message: string) => listener(message);
    ipcRenderer.on('auth:progress', handler);
    return () => ipcRenderer.removeListener('auth:progress', handler);
  },
  chooseMods: (version, loader, instanceId) => ipcRenderer.invoke('mods:choose', version, loader, instanceId),
  importInstanceFiles: (files, version, loader, section, world, instanceId) => ipcRenderer.invoke('instance:import-files', files.map((file) => webUtils.getPathForFile(file)), version, loader, section, world, instanceId),
  removeMod: (name, version, loader, instanceId) => ipcRenderer.invoke('mods:remove', name, version, loader, instanceId),
  setModEnabled: (name, enabled, version, loader, instanceId) => ipcRenderer.invoke('mods:set-enabled', name, enabled, version, loader, instanceId),
  checkMods: (version, loader, instanceId) => ipcRenderer.invoke('mods:check', version, loader, instanceId),
  onGameCrash: (callback) => {
    const listener = (_event: IpcRendererEvent, notice: CrashNotice) => callback(notice);
    ipcRenderer.on('game:crash', listener);
    return () => ipcRenderer.removeListener('game:crash', listener);
  },
  onGameRecap: (callback) => {
    const listener = (_event: IpcRendererEvent, recap: SessionRecap) => callback(recap);
    ipcRenderer.on('game:recap', listener);
    return () => ipcRenderer.removeListener('game:recap', listener);
  },
  getSharedOptions: () => ipcRenderer.invoke('shared-options:get'),
  setSharedOptions: (change) => ipcRenderer.invoke('shared-options:set', change),
  copySharedOptions: (place) => ipcRenderer.invoke('shared-options:copy', place),
  checkServerMods: (address, place) => ipcRenderer.invoke('servers:check-mods', address, place),
  onBisectRound: (callback) => {
    const listener = (_event: IpcRendererEvent, round: BisectRound) => callback(round);
    ipcRenderer.on('bisect:round', listener);
    return () => ipcRenderer.removeListener('bisect:round', listener);
  },
  bisectStatus: (place) => ipcRenderer.invoke('bisect:status', place),
  startBisect: (place) => ipcRenderer.invoke('bisect:start', place),
  answerBisect: (place, broken) => ipcRenderer.invoke('bisect:answer', place, broken),
  stopBisect: (place, switchOff) => ipcRenderer.invoke('bisect:stop', place, switchOff),
  mapWorlds: (place) => ipcRenderer.invoke('map:worlds', place),
  mapTile: (place, world, dimension, x, z) => ipcRenderer.invoke('map:tile', place, world, dimension, x, z),
  inspectModpackLink: (text) => ipcRenderer.invoke('modpack:link:inspect', text),
  installModpackLink: (text, name) => ipcRenderer.invoke('modpack:link:install', text, name),
  similarMods: (place) => ipcRenderer.invoke('mods:similar', place),
  playerProfile: () => ipcRenderer.invoke('player:profile'),
  achievementEvent: (name) => ipcRenderer.invoke('achievements:event', name),
  fpsHistory: (place) => ipcRenderer.invoke('fps:history', place),
  shaderDoctor: (place) => ipcRenderer.invoke('shaders:doctor', place),
  fixShaders: (place, fix) => ipcRenderer.invoke('shaders:fix', place, fix),
  modsNeeding: (name, place) => ipcRenderer.invoke('mods:needed-by', name, place),
  scanSpace: () => ipcRenderer.invoke('space:scan'),
  cleanSpace: (ids) => ipcRenderer.invoke('space:clean', ids),
  setWallpaper: (id) => ipcRenderer.invoke('gallery:wallpaper', id),
  openCrashReport: (path) => ipcRenderer.invoke('crash:open-report', path),
  getPerformanceProfile: (place) => ipcRenderer.invoke('instance:performance:get', place),
  setPerformanceProfile: (place, profile) => ipcRenderer.invoke('instance:performance:set', place, profile),
  listWorldBackups: (place) => ipcRenderer.invoke('worlds:backups', place),
  backUpWorldNow: (place, world) => ipcRenderer.invoke('worlds:backup-now', place, world),
  restoreWorldBackup: (place, world, id) => ipcRenderer.invoke('worlds:restore', place, world, id),
  modsSinceWorking: (place) => ipcRenderer.invoke('mods:since-working', place),
  restoreWorkingMods: (place) => ipcRenderer.invoke('mods:restore-working', place),
  listServers: (place) => ipcRenderer.invoke('servers:list', place),
  addServer: (place, name, address) => ipcRenderer.invoke('servers:add', place, name, address),
  removeServer: (place, address) => ipcRenderer.invoke('servers:remove', place, address),
  pingServer: (address) => ipcRenderer.invoke('servers:ping', address),
  removeInstancePack: (version, loader, section, fileName, world, instanceId) => ipcRenderer.invoke('instance:remove-pack', version, loader, section, fileName, world, instanceId),
  openModsFolder: (version, loader, instanceId) => ipcRenderer.invoke('mods:open-folder', version, loader, instanceId),
  searchModrinth: (query, category, version, loader, page) => ipcRenderer.invoke('modrinth:search', query, category, version, loader, page),
  searchCurseForge: (query, category, version, loader, page) => ipcRenderer.invoke('curseforge:search', query, category, version, loader, page),
  hasCurseForgeApiKey: () => ipcRenderer.invoke('curseforge:key-status'),
  saveCurseForgeApiKey: (key) => ipcRenderer.invoke('curseforge:key-save', key),
  openMarketplaceProject: (provider, category, slug) => ipcRenderer.invoke('marketplace:open-project', provider, category, slug),
  getModrinthVersions: (projectId, version, loader) => ipcRenderer.invoke('modrinth:versions', projectId, version, loader),
  addModrinth: (projectId, category, version, loader, world, releaseId, instanceId) => ipcRenderer.invoke('modrinth:add', projectId, category, version, loader, world, releaseId, instanceId),
  replaceModrinthMod: (projectId, version, loader, fileName, releaseId, instanceId) => ipcRenderer.invoke('modrinth:replace', projectId, version, loader, fileName, releaseId, instanceId),
  chooseSkin: (variant) => ipcRenderer.invoke('skin:choose', variant),
  listSkins: () => ipcRenderer.invoke('skins:list'),
  syncCurrentSkin: () => ipcRenderer.invoke('skins:sync'),
  getOwnedCapes: () => ipcRenderer.invoke('skins:capes'),
  addSkin: (variant, capeId) => ipcRenderer.invoke('skins:import', variant, capeId),
  importSkinFile: (file, variant, capeId) => ipcRenderer.invoke('skins:import-file', webUtils.getPathForFile(file), variant, capeId),
  renameSkin: (id, name) => ipcRenderer.invoke('skins:rename', id, name),
  updateSkin: (id, variant, capeId) => ipcRenderer.invoke('skins:update', id, variant, capeId),
  selectSkin: (id) => ipcRenderer.invoke('skins:select', id),
  removeSkin: (id) => ipcRenderer.invoke('skins:remove', id),
  applySkin: (id) => ipcRenderer.invoke('skins:apply', id),
  chooseGameDirectory: () => ipcRenderer.invoke('settings:choose-game-directory'),
  chooseJava: () => ipcRenderer.invoke('settings:choose-java'),
  openGameDirectory: () => ipcRenderer.invoke('settings:open-game-directory'),
  getUpdateState: () => ipcRenderer.invoke('update:state'),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  onUpdateState: (listener) => {
    const handler = (_event: IpcRendererEvent, state: UpdateState) => listener(state);
    ipcRenderer.on('update:changed', handler);
    return () => ipcRenderer.removeListener('update:changed', handler);
  },
  isCommunityConfigured: () => ipcRenderer.invoke('community:configured'),
  listInstanceFiles: (place, path) => ipcRenderer.invoke('files:list', place, path),
  readInstanceFile: (place, path) => ipcRenderer.invoke('files:read', place, path),
  writeInstanceFile: (place, path, text, modified, force) => ipcRenderer.invoke('files:write', place, path, text, modified, force),
  createInstanceFile: (place, path, name, folder) => ipcRenderer.invoke('files:create', place, path, name, folder),
  renameInstanceFile: (place, path, name) => ipcRenderer.invoke('files:rename', place, path, name),
  trashInstanceFiles: (place, paths) => ipcRenderer.invoke('files:trash', place, paths),
  addInstanceFiles: (place, path, files) => ipcRenderer.invoke('files:add', place, path, files.map((file) => webUtils.getPathForFile(file))),
  openInstanceFolder: (place, path) => ipcRenderer.invoke('files:open-folder', place, path),
  getVersionArt: () => ipcRenderer.invoke('versions:art'),
  sendVoiceMessage: (to, seconds, bytes) => ipcRenderer.invoke('community:voice-send', to, seconds, bytes),
  readVoiceMessage: (path) => ipcRenderer.invoke('community:voice-read', path),
  islandHear: (bytes, language) => ipcRenderer.invoke('island:hear', bytes, language),
  uploadCommunityPicture: (bytes) => ipcRenderer.invoke('community:upload', bytes),
  communityRequest: (method, path, body) => ipcRenderer.invoke('community:request', method, path, body),
  communityLive: (room) => ipcRenderer.invoke('community:live', room),
  onCommunityLive: (listener) => {
    const handler = (_event: IpcRendererEvent, poke: CommunityPoke) => listener(poke);
    ipcRenderer.on('community:live', handler);
    return () => ipcRenderer.removeListener('community:live', handler);
  },
  openCommunityBilling: (kind) => ipcRenderer.invoke('community:billing', kind),
  uploadShopFile: (kind, bytes) => ipcRenderer.invoke('shop:upload', kind, bytes),
  buyIceCoins: (pack) => ipcRenderer.invoke('shop:coins', pack),
  readLicense: () => ipcRenderer.invoke('license:read'),
  getPlayerSkinUrl: (uuid) => ipcRenderer.invoke('player:skin', uuid),
  openMinecraftApiReview: () => ipcRenderer.invoke('links:minecraft-api-review'),
  onProgress: (listener) => {
    const handler = (_event: IpcRendererEvent, message: string) => listener(message);
    ipcRenderer.on('game:progress', handler);
    return () => ipcRenderer.removeListener('game:progress', handler);
  },
  gameActivity: () => ipcRenderer.invoke('friends:activity'),
  hostingState: () => ipcRenderer.invoke('hosting:state'),
  startHosting: (options) => ipcRenderer.invoke('hosting:start', options),
  stopHosting: () => ipcRenderer.invoke('hosting:stop'),
  restartHosting: () => ipcRenderer.invoke('hosting:restart'),
  hostingCommand: (text) => ipcRenderer.invoke('hosting:command', text),
  allowHostPlayers: (players) => ipcRenderer.invoke('hosting:allow', players),
  kickHostPlayer: (name) => ipcRenderer.invoke('hosting:kick', name),
  openHostingFolder: () => ipcRenderer.invoke('hosting:folder'),
  hostEngines: (place) => ipcRenderer.invoke('hosting:engines', place),
  hostPlugins: (place) => ipcRenderer.invoke('hosting:plugins', place),
  addHostPlugins: (place) => ipcRenderer.invoke('hosting:plugins:add', place),
  removeHostPlugin: (place, file) => ipcRenderer.invoke('hosting:plugins:remove', place, file),
  toggleHostPlugin: (place, file, enabled) => ipcRenderer.invoke('hosting:plugins:toggle', place, file, enabled),
  searchHostPlugins: (query, version, engine) => ipcRenderer.invoke('hosting:plugins:search', query, version, engine),
  installHostPlugin: (place, projectId, engine) => ipcRenderer.invoke('hosting:plugins:install', place, projectId, engine),
  openHostPluginsFolder: (place) => ipcRenderer.invoke('hosting:plugins:folder', place),
  onHostingLog: (listener) => {
    const handler = (_event: IpcRendererEvent, lines: string[]) => listener(lines);
    ipcRenderer.on('hosting:log', handler);
    return () => ipcRenderer.removeListener('hosting:log', handler);
  },
  onHostingState: (listener) => {
    const handler = (_event: IpcRendererEvent, state: HostState) => listener(state);
    ipcRenderer.on('hosting:state', handler);
    return () => ipcRenderer.removeListener('hosting:state', handler);
  },
  onGameExit: (listener) => {
    const handler = (_event: IpcRendererEvent, code: number | null) => listener(code);
    ipcRenderer.on('game:exit', handler);
    return () => ipcRenderer.removeListener('game:exit', handler);
  },
  onGameAdvice: (listener) => {
    const handler = (_event: IpcRendererEvent, message: string) => listener(message);
    ipcRenderer.on('game:advice', handler);
    return () => ipcRenderer.removeListener('game:advice', handler);
  },
  onGameError: (listener) => {
    const handler = (_event: IpcRendererEvent, message: string) => listener(message);
    ipcRenderer.on('game:error', handler);
    return () => ipcRenderer.removeListener('game:error', handler);
  },
  onPlaytime: (listener) => {
    const handler = (_event: IpcRendererEvent, playtime: { version: string; loader: 'fabric' | 'forge' | 'neoforge'; instanceId: string; elapsedMs: number }) => listener(playtime);
    ipcRenderer.on('game:playtime', handler);
    return () => ipcRenderer.removeListener('game:playtime', handler);
  },
};

contextBridge.exposeInMainWorld('launcher', launcher);

/** Only the main launcher page keeps a copy of its localStorage in a file (see main/page-storage.ts). */
function keepPageStorage() {
  if (!/(^\/$|\/index\.html$)/.test(location.pathname)) return;
  const islandPoints = (text: string | null) => {
    try { return Number((JSON.parse(text ?? 'null') as { points?: unknown } | null)?.points) || 0; } catch { return 0; }
  };
  try {
    const saved = ipcRenderer.sendSync('page-storage:load') as Record<string, string>;
    for (const [key, value] of Object.entries(saved ?? {})) {
      const current = localStorage.getItem(key);
      if (current === null || (key === 'islandSoul' && islandPoints(value) > islandPoints(current))) localStorage.setItem(key, value);
    }
  } catch (error) {
    console.warn('Could not bring back saved page values:', error);
  }
  let last = '';
  const send = () => {
    try {
      const values: Record<string, string> = {};
      for (let index = 0; index < localStorage.length; index += 1) {
        const key = localStorage.key(index);
        if (key !== null) values[key] = localStorage.getItem(key) ?? '';
      }
      const text = JSON.stringify(values);
      if (text === last) return;
      last = text;
      ipcRenderer.send('page-storage:save', values);
    } catch { /* Next time. */ }
  };
  setInterval(send, 5000);
  window.addEventListener('beforeunload', send);
  window.addEventListener('DOMContentLoaded', send);
}
keepPageStorage();
// Only for the hidden clip recorder window.
contextBridge.exposeInMainWorld('icecoreRecorder', {
  onStart: (listener: (options: { sound: boolean }) => void) => { ipcRenderer.on('clips:start', (_event, options) => listener(options)); },
  soundReady: (sampleRate: number) => ipcRenderer.send('clips:sound-ready', sampleRate),
  sound: (bytes: Uint8Array) => ipcRenderer.send('clips:sound', bytes),
  error: (message: string) => ipcRenderer.send('clips:recorder-error', String(message).slice(0, 300)),
});