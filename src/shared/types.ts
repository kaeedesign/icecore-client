import type { SavedServer, ServerStatus } from '../main/servers';
import type { WorkingChanges, WorldWithBackups } from '../main/time-machine';
import type { ShaderFix, ShaderReport, SpaceGroup } from '../main/extras';
import type { FpsHistory, FpsSession } from '../main/fps-history';
import type { SharedGroup, SharedOptions } from '../main/shared-options';
import type { PerformanceProfile } from '../main/performance-profiles';
import type { AccountSummary, CapeOption, DiscordPost, InstanceProfileUpdate, LauncherSettings, NewsPost } from '../main/state';
import type { SkinAsset } from '../main/state';
import type { GameScreenshot, InstanceDetails, InstanceSection, LauncherInstance, MarketplaceCategory, MarketplaceLoader, MarketplacePage, ModFile, ModProblem, ModrinthProject, ModrinthVersion, VersionChoice, CrashNotice, SessionRecap, ServerModCheck, BisectRound } from '../main/game';
import type { BisectStatus } from '../main/bisect';
import type { MapDimension, MapWorld } from '../main/world-map';
import type { PackLink } from '../main/modpack-link';
import type { SimilarMod } from '../main/similar-mods';
import type { Achievement, AchievementEvent, PlayerStats } from '../main/achievements';
import type { ClipInfo, ClipSettings } from '../main/clips';
export type { ClipInfo, ClipSettings };
import type { ClipDetails, ClipEdit } from '../main/clip-editor';
export type { ClipDetails, ClipEdit };
export type ClipSource = { id: string; name: string; picture: string };
import type { JavaReport } from '../main/java-doctor';
export type { JavaReport };
import type { InstanceFile, InstanceFileContent } from '../main/instance-files';
import type { ModpackPreview } from '../main/modpack-import';
import type { PackCodeInfo } from '../main/community';

/** linked: mods downloaded from Modrinth on install; included: files inside the pack; skipped: files left out. */
export type IcepackShared = { linked: number; included: number; skipped: string[] };
export type { PackCodeInfo };

export type { SavedServer, ServerStatus, PerformanceProfile, CrashNotice, WorkingChanges, WorldWithBackups, SessionRecap, ShaderFix, ShaderReport, SpaceGroup, FpsHistory, FpsSession, SharedGroup, SharedOptions, ServerModCheck, BisectRound, BisectStatus, MapDimension, MapWorld, PackLink, SimilarMod, Achievement, AchievementEvent, PlayerStats };
export type { AccountSummary, CapeOption, DiscordPost, GameScreenshot, InstanceDetails, InstanceSection, InstanceProfileUpdate, LauncherInstance, LauncherSettings, MarketplaceCategory, MarketplaceLoader, MarketplacePage, ModFile, ModProblem, ModpackPreview, ModrinthProject, ModrinthVersion, NewsPost, SkinAsset, VersionChoice };

export type { InstanceFile, InstanceFileContent };

/** Which instance is meant. */
export interface InstancePlace {
  version: string;
  loader: LauncherSettings['loader'];
  instanceId?: string;
}

export interface LauncherBootstrap {
  appVersion: string;
  settings: LauncherSettings;
  newsPosts: NewsPost[];
  accounts: AccountSummary[];
  versions: VersionChoice[];
  instances: LauncherInstance[];
  mods: ModFile[];
  isAdmin: boolean;
  /** The most memory Minecraft may be given on this computer, in GB (all of it but what Windows needs). */
  maxMemoryGb: number;
  authError?: string;
  versionError?: string;
}

export interface LauncherBridge {
  getBootstrap(): Promise<LauncherBootstrap>;
  saveNewsPost(post: { id?: string; title: string; body: string; category: NewsPost['category']; media?: string[] }): Promise<NewsPost[]>;
  /** Every launcher update, newest first, from the update server; null when it cannot be reached. */
  devlog(): Promise<unknown[] | null>;
  removeNewsPost(id: string): Promise<NewsPost[]>;
  getDiscordPosts(): Promise<DiscordPost[]>;
  listGameScreenshots(): Promise<GameScreenshot[]>;
  readGameScreenshot(id: string): Promise<string>;
  renameGameScreenshot(id: string, name: string): Promise<string>;
  /** Saves a drawn-on copy next to the screenshot; returns the new screenshot id. */
  saveEditedScreenshot(id: string, image: Uint8Array): Promise<string>;
  clipSettings(): Promise<ClipSettings>;
  setClipSettings(change: Partial<ClipSettings>): Promise<ClipSettings>;
  listClips(): Promise<ClipInfo[]>;
  takeClip(reason?: 'island'): Promise<'taken' | 'not-playing' | 'off' | 'off-in-game' | 'again'>;
  deleteClip(id: string): Promise<void>;
  revealClip(id: string): Promise<void>;
  openClipsFolder(): Promise<void>;
  renameClip(id: string, name: string): Promise<string>;
  clipDetails(id: string): Promise<ClipDetails>;
  exportClip(id: string, edit: Partial<ClipEdit>): Promise<{ id: string; size: number }>;
  copyClip(id: string): Promise<void>;
  /** Sends the clip to the Community server; answers with its file name for a post. */
  uploadClipToCommunity(id: string): Promise<string>;
  /** Uploads a clip and copies a link that plays it inline in Discord (an embed like Medal's); answers with the link. */
  /** With an edit, the edited clip is shared from a temporary file and nothing is added to the library. */
  shareClipLink(id: string, title: string, edit?: unknown): Promise<string>;
  /** Each separate sound track of a clip as its own file, for the editor to play with its own volume. */
  clipTrackFiles(id: string): Promise<Array<{ name: string; url: string; lag: number; silent: boolean }>>;
  clipMicrophones(): Promise<string[]>;
  clipSources(): Promise<{ screens: ClipSource[]; windows: ClipSource[] }>;
  onClipProgress(listener: (value: { id: string; ratio: number }) => void): () => void;
  /** Whether the launcher can be seen on any screen (not minimized or covered by other windows). */
  windowSeen(): Promise<boolean>;
  onWindowSeen(listener: (seen: boolean) => void): () => void;
  onClipSaved(listener: (clip: { id: string; name: string }) => void): () => void;
  onClipNotice(listener: (message: string) => void): () => void;
  /** Sound from the chosen microphone for the listener (16 kHz, 16-bit mono). */
  voiceSound(bytes: Uint8Array): void;
  /** What the island shows now, for the island in the game (the ICECORE mod draws the same). */
  /** Whether the game shows the island right now (asked, not waited for). */
  islandAwayNow(): Promise<boolean>;
  /** Spotify asked out loud: opened first when it is not running. */
  spotifyVoice(action: 'play' | 'pause' | 'next' | 'previous'): Promise<'done' | 'already' | 'opened' | 'none'>;
  islandMirror(message: IslandMirror): void;
  /** The island's colours and name, for the island in the game. */
  islandLook(look: { light: string; deep: string; name: string }): void;
  /** True when the island has moved into the game, false when it comes back. */
  onIslandAway(listener: (away: boolean) => void): () => void;
  /** Whether something listens for the island's name now. */
  voiceWanted(): Promise<boolean>;
  /** Free memory (RAM) in bytes, so the island does not load its brain when the computer is short of it. */
  freeMemory(): Promise<number>;
  /** The listener (re)started and wants sound. */
  onVoiceMic(listener: () => void): () => void;
  onVoiceCommand(listener: (command: string) => void): () => void;
  javaReport(): Promise<JavaReport>;
  javaFix(fix: 'automatic' | 'repair'): Promise<JavaReport>;
  trayAction(action: 'open' | 'play' | 'clips' | 'quit'): Promise<void>;
  traySettings(): Promise<{ closeToTray: boolean; startWithWindows: boolean }>;
  setCloseToTray(enabled: boolean): Promise<{ closeToTray: boolean; startWithWindows: boolean }>;
  setStartWithWindows(enabled: boolean): Promise<{ closeToTray: boolean; startWithWindows: boolean }>;
  onTrayShown(listener: () => void): () => void;
  onTrayCommand(listener: (command: 'play' | 'clips') => void): () => void;
  onOpenScreenshot(listener: (id: string) => void): () => void;
  saveSettings(settings: Partial<LauncherSettings>): Promise<LauncherSettings>;
  hasDiscordImageUploadToken(): Promise<boolean>;
  saveDiscordImageUploadToken(token: string): Promise<boolean>;
  setMicrosoftClientId(clientId: string): Promise<void>;
  signInMicrosoft(clientId?: string): Promise<AccountSummary>;
  selectAccount(accountId: string): Promise<AccountSummary>;
  removeAccount(accountId: string): Promise<void>;
  selectVersion(version: string): Promise<LauncherSettings>;
  launchGame(): Promise<{ pid?: number }>;
  launchVersion(version: string, loader?: LauncherSettings['loader'], instanceId?: string, server?: string): Promise<{ pid?: number }>;
  onGameCrash(callback: (notice: CrashNotice) => void): () => void;
  onGameRecap(callback: (recap: SessionRecap) => void): () => void;
  getSharedOptions(): Promise<SharedOptions>;
  setSharedOptions(change: { enabled?: boolean; groups?: SharedGroup[] }): Promise<SharedOptions>;
  copySharedOptions(place: InstancePlace): Promise<{ instances: number; settings: number }>;
  checkServerMods(address: string, place: InstancePlace): Promise<ServerModCheck>;
  onBisectRound(callback: (round: BisectRound) => void): () => void;
  bisectStatus(place: InstancePlace): Promise<BisectStatus>;
  startBisect(place: InstancePlace): Promise<BisectStatus>;
  answerBisect(place: InstancePlace, broken: boolean): Promise<BisectStatus>;
  stopBisect(place: InstancePlace, switchOff: string[]): Promise<void>;
  mapWorlds(place: InstancePlace): Promise<MapWorld[]>;
  mapTile(place: InstancePlace, world: string, dimension: MapDimension, x: number, z: number): Promise<string | undefined>;
  inspectModpackLink(text: string): Promise<PackLink>;
  installModpackLink(text: string, name?: string): Promise<LauncherInstance[]>;
  similarMods(place: InstancePlace): Promise<SimilarMod[]>;
  playerProfile(): Promise<{ stats: PlayerStats; list: Achievement[]; fresh: Achievement[] }>;
  achievementEvent(name: AchievementEvent): Promise<Achievement[]>;
  fpsHistory(place: InstancePlace): Promise<FpsHistory>;
  shaderDoctor(place: InstancePlace): Promise<ShaderReport>;
  fixShaders(place: InstancePlace, fix: ShaderFix): Promise<void>;
  modsNeeding(name: string, place: InstancePlace): Promise<string[]>;
  scanSpace(): Promise<SpaceGroup[]>;
  cleanSpace(ids: SpaceGroup['id'][]): Promise<number>;
  setWallpaper(id: string): Promise<void>;
  openCrashReport(path: string): Promise<void>;
  getPerformanceProfile(place: InstancePlace): Promise<PerformanceProfile | null>;
  setPerformanceProfile(place: InstancePlace, profile: PerformanceProfile): Promise<PerformanceProfile>;
  listWorldBackups(place: InstancePlace): Promise<WorldWithBackups[]>;
  backUpWorldNow(place: InstancePlace, world: string): Promise<void>;
  restoreWorldBackup(place: InstancePlace, world: string, id: string): Promise<void>;
  modsSinceWorking(place: InstancePlace): Promise<WorkingChanges | null>;
  restoreWorkingMods(place: InstancePlace): Promise<WorkingChanges>;
  listServers(place: InstancePlace): Promise<SavedServer[]>;
  addServer(place: InstancePlace, name: string, address: string): Promise<SavedServer[]>;
  removeServer(place: InstancePlace, address: string): Promise<SavedServer[]>;
  pingServer(address: string): Promise<ServerStatus>;
  getInstanceDetails(version: string, section: InstanceSection, loader?: LauncherSettings['loader'], instanceId?: string): Promise<InstanceDetails>;
  createInstance(version: string, loader: LauncherSettings['loader'], name: string): Promise<LauncherInstance[]>;
  updateInstanceProfile(id: string, update: InstanceProfileUpdate): Promise<LauncherInstance[]>;
  deleteInstance(id: string): Promise<LauncherInstance[]>;
  inspectModpack(file: File): Promise<ModpackPreview>;
  importModpack(file: File, name?: string): Promise<LauncherInstance[]>;
  /** Undefined when the save window was closed. */
  saveIcepack(version: string, loader: LauncherSettings['loader'], instanceId?: string): Promise<IcepackShared & { path: string } | undefined>;
  shareIcepackCode(version: string, loader: LauncherSettings['loader'], instanceId?: string): Promise<IcepackShared & { code: string }>;
  inspectIcepackCode(code: string): Promise<PackCodeInfo>;
  installIcepackCode(code: string, name?: string): Promise<LauncherInstance[]>;
  onAuthProgress(listener: (message: string) => void): () => void;
  chooseMods(version?: string, loader?: LauncherSettings['loader'], instanceId?: string): Promise<ModFile[]>;
  importInstanceFiles(files: File[], version: string, loader: LauncherSettings['loader'], section: 'mods' | 'shaders' | 'resourcepacks' | 'datapacks', world?: string, instanceId?: string): Promise<void>;
  removeMod(name: string, version?: string, loader?: LauncherSettings['loader'], instanceId?: string): Promise<ModFile[]>;
  setModEnabled(name: string, enabled: boolean, version: string, loader: LauncherSettings['loader'], instanceId?: string): Promise<ModFile[]>;
  checkMods(version: string, loader: LauncherSettings['loader'], instanceId?: string): Promise<ModProblem[]>;
  removeInstancePack(version: string, loader: LauncherSettings['loader'], section: 'shaders' | 'resourcepacks' | 'datapacks', fileName: string, world?: string, instanceId?: string): Promise<void>;
  openModsFolder(version: string, loader: LauncherSettings['loader'], instanceId?: string): Promise<void>;
  searchModrinth(query: string, category: MarketplaceCategory, version: string, loader: MarketplaceLoader, page: number): Promise<MarketplacePage>;
  searchCurseForge(query: string, category: 'mod' | 'modpack', version: string, loader: MarketplaceLoader, page: number): Promise<MarketplacePage>;
  hasCurseForgeApiKey(): Promise<boolean>;
  saveCurseForgeApiKey(key: string): Promise<boolean>;
  openMarketplaceProject(provider: 'modrinth' | 'curseforge', category: 'mod' | 'modpack', slug: string): Promise<void>;
  getModrinthVersions(projectId: string, version: string, loader: LauncherSettings['loader']): Promise<ModrinthVersion[]>;
  addModrinth(projectId: string, category: MarketplaceCategory, version: string, loader: LauncherSettings['loader'], world?: string, releaseId?: string, instanceId?: string): Promise<{ requiredDependencies: number; installedDependencies: number }>;
  replaceModrinthMod(projectId: string, version: string, loader: LauncherSettings['loader'], fileName: string, releaseId: string, instanceId?: string): Promise<{ requiredDependencies: number; installedDependencies: number }>;
  chooseSkin(variant: 'classic' | 'slim'): Promise<string>;
  listSkins(): Promise<SkinAsset[]>;
  /** The skin library if the account wears a skin that was not selected yet. */
  syncCurrentSkin(): Promise<SkinAsset[] | undefined>;
  getOwnedCapes(): Promise<CapeOption[]>;
  addSkin(variant: 'classic' | 'slim', capeId?: string | null): Promise<SkinAsset[]>;
  importSkinFile(file: File, variant: 'classic' | 'slim', capeId?: string | null): Promise<SkinAsset[]>;
  renameSkin(id: string, name: string): Promise<SkinAsset[]>;
  updateSkin(id: string, variant: 'classic' | 'slim', capeId?: string | null): Promise<SkinAsset[]>;
  selectSkin(id: string): Promise<SkinAsset[]>;
  removeSkin(id: string): Promise<SkinAsset[]>;
  applySkin(id: string): Promise<{ skinUrl: string; skins: SkinAsset[] }>;
  chooseGameDirectory(): Promise<LauncherSettings>;
  chooseJava(): Promise<LauncherSettings>;
  openGameDirectory(): Promise<void>;
  getUpdateState(): Promise<UpdateState>;
  installUpdate(): Promise<void>;
  onUpdateState(listener: (state: UpdateState) => void): () => void;
  isCommunityConfigured(): Promise<boolean>;
  listInstanceFiles(place: InstancePlace, path: string): Promise<InstanceFile[]>;
  readInstanceFile(place: InstancePlace, path: string): Promise<InstanceFileContent>;
  writeInstanceFile(place: InstancePlace, path: string, text: string, modified: number, force?: boolean): Promise<{ changed: true } | { changed: false; modified: number }>;
  createInstanceFile(place: InstancePlace, path: string, name: string, folder: boolean): Promise<void>;
  renameInstanceFile(place: InstancePlace, path: string, name: string): Promise<void>;
  trashInstanceFiles(place: InstancePlace, paths: string[]): Promise<void>;
  addInstanceFiles(place: InstancePlace, path: string, files: File[]): Promise<void>;
  openInstanceFolder(place: InstancePlace, path: string): Promise<void>;
  getVersionArt(): Promise<Record<string, string>>;
  uploadCommunityPicture(bytes: Uint8Array): Promise<string>;
  sendVoiceMessage(to: string, seconds: number, bytes: Uint8Array): Promise<unknown>;
  readVoiceMessage(path: string): Promise<Uint8Array>;
  /** A spoken question to the island turned into text (any accent or language). */
  islandHear(bytes: Uint8Array, language?: string): Promise<string>;
  communityRequest(method: 'GET' | 'POST', path: string, body?: unknown): Promise<unknown>;
  /** Live chat: listen for the player's news and for this chat room (undefined: no room on screen). */
  communityLive(room?: string): Promise<void>;
  onCommunityLive(listener: (poke: CommunityPoke) => void): () => void;
  openCommunityBilling(kind: 'checkout' | 'portal'): Promise<void>;
  uploadShopFile(kind: 'model' | 'texture', bytes: Uint8Array): Promise<{ file: string; type: string }>;
  buyIceCoins(pack: string): Promise<void>;
  readLicense(): Promise<string>;
  getPlayerSkinUrl(uuid: string): Promise<string | undefined>;
  openMinecraftApiReview(): Promise<void>;
  onProgress(listener: (message: string) => void): () => void;
  /** What Minecraft is doing now, for friends: version and server name; null when the game is closed. */
  gameActivity(): Promise<{ version: string; loader: string; server?: string } | null>;
  hostingState(): Promise<{ state: HostState; log: string[] }>;
  startHosting(options: HostOptions): Promise<void>;
  stopHosting(): Promise<void>;
  restartHosting(): Promise<void>;
  hostingCommand(text: string): Promise<void>;
  allowHostPlayers(players: HostPlayer[]): Promise<void>;
  kickHostPlayer(name: string): Promise<void>;
  openHostingFolder(): Promise<void>;
  hostEngines(place: InstancePlace): Promise<EngineChoice[]>;
  hostPlugins(place: InstancePlace): Promise<PluginFile[]>;
  addHostPlugins(place: InstancePlace): Promise<PluginFile[]>;
  removeHostPlugin(place: InstancePlace, file: string): Promise<PluginFile[]>;
  toggleHostPlugin(place: InstancePlace, file: string, enabled: boolean): Promise<PluginFile[]>;
  searchHostPlugins(query: string, version: string, engine: ServerEngine): Promise<PluginHit[]>;
  installHostPlugin(place: InstancePlace, projectId: string, engine: ServerEngine): Promise<{ file: string; plugins: PluginFile[] }>;
  openHostPluginsFolder(place: InstancePlace): Promise<void>;
  onHostingLog(listener: (lines: string[]) => void): () => void;
  onHostingState(listener: (state: HostState) => void): () => void;
  onGameExit(listener: (code: number | null) => void): () => void;
  onGameError(listener: (message: string) => void): () => void;
  /** Advice after a session, such as giving Minecraft more memory. */
  onGameAdvice(listener: (message: string) => void): () => void;
  onPlaytime(listener: (playtime: { version: string; loader: LauncherSettings['loader']; instanceId: string; elapsedMs: number }) => void): () => void;
}

export type UpdateState =
  | { status: 'none' }
  | { status: 'available'; version: string; notes: string }
  | { status: 'downloading'; version: string; notes: string; percent: number };

export type HostPlayer = { uuid?: string; name: string };
export type HostOptions = {
  version: string; loader: 'fabric' | 'forge' | 'neoforge'; profileId?: string; world: string;
  port?: number; memoryMb?: number; viewDistance?: number; maxPlayers?: number; boost?: boolean; upnp?: boolean;
  host: HostPlayer; allowed: HostPlayer[]; eulaAccepted: boolean; motd?: string; engine?: ServerEngine;
};
export type HostState = {
  status: 'stopped' | 'preparing' | 'starting' | 'running' | 'stopping' | 'crashed';
  step?: string; world?: string; version?: string; loader?: 'fabric' | 'forge' | 'neoforge'; profileId?: string; port?: number;
  startedAt?: number; readyAt?: number; players: string[];
  router?: { ok: boolean; external?: string; local?: string; problem?: string; cgnat?: boolean };
  memoryMb?: number; error?: string; engine?: ServerEngine;
};
export type ServerEngine = 'mods' | 'vanilla' | 'paper' | 'purpur' | 'folia' | 'spigot' | 'arclight' | 'mohist' | 'youer';
export type EngineChoice = { id: ServerEngine; label: string; plugins: boolean; mods: boolean; available: boolean; about: string; why?: string };
export type PluginFile = { file: string; name: string; enabled: boolean; size: number };
export type PluginHit = { id: string; title: string; description: string; icon: string | null; downloads: number; author: string };

/** Something changed on the Community server: a friend wrote, a chat room got a message, or new invites. */
export type CommunityPoke = { kind: 'dm'; from: string; deleted?: string } | { kind: 'room'; channel: string } | { kind: 'inbox' };

/** One message of the island, sent to the game so it shows the same one at the same moment. */
export type IslandMirror =
  | { phase: 'start'; id: number; at: number; kind: string; title: string; text: string; name: string; mood: string; icon: string; thinking: boolean; calm: boolean; light: string; deep: string }
  | { phase: 'end'; id: number; at: number };
