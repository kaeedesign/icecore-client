import { app, nativeImage, safeStorage } from 'electron';
import { getPlayerSkin } from './player-skin';
import type { BrowserWindow } from 'electron';
import { MicrosoftAuth } from 'eml-lib';
import type { Account as EmlAccount } from 'eml-lib';
import { createHash, randomUUID } from 'node:crypto';
import { totalmem } from 'node:os';
import { copyFile, mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join } from 'node:path';
import { isFolderName, profilesRoot } from './instance-folders';

export interface MinecraftProfile {
  id: string;
  name: string;
  skins: Array<{ id: string; state: string; url: string; variant: string }>;
  capes?: Array<{ id: string; state: string; url: string; alias?: string }>;
}

export interface CapeOption {
  id: string;
  name: string;
  url: string;
  active: boolean;
}

export interface AccountSummary {
  id: string;
  username: string;
  displayName: string;
  minecraftName?: string;
  uuid?: string;
  skinUrl?: string;
  selected: boolean;
}

export interface LauncherSettings {
  microsoftClientId: string;
  gameDirectory: string;
  javaPath: string;
  version: string;
  loader: 'fabric' | 'forge' | 'neoforge';
  instanceId?: string;
  memory: number;
  showSkinUsername: boolean;
  /** The game on Discord, and the ICECORE badge and group tags in the game. */
  shareStatus: boolean;
  discordChannelId: string;
  discordImageHostUrl: string;
  communityServerUrl: string;
  /** Extra Java arguments the player typed in Settings, for example -XX:+UseZGC. */
  launchArgs: string;
}

export type ClientMenuKey = 'RSHIFT' | 'RCONTROL' | 'RALT' | 'F8' | 'F9' | 'INSERT';
export type MusicHudPreset = 'COMPACT' | 'PLAYER' | 'MINIMAL' | 'LYRICS' | 'CUSTOM';
export type MusicHudAnchor = 'TOP_LEFT' | 'TOP_CENTER' | 'TOP_RIGHT' | 'CENTER_LEFT' | 'CENTER' | 'CENTER_RIGHT' | 'BOTTOM_LEFT' | 'BOTTOM_CENTER' | 'BOTTOM_RIGHT';
export type LyricsDisplayMode = 'SUBTITLE' | 'ATTACHED' | 'MINIMAL' | 'CUSTOM';

export interface MusicHudConfig {
  enabled: boolean;
  hideWhenInactive: boolean;
  hideWhenPaused: boolean;
  preset: MusicHudPreset;
  anchor: MusicHudAnchor;
  x: number;
  y: number;
  scale: number;
  width: number;
  opacity: number;
  showArtwork: boolean;
  showAlbum: boolean;
  showProgress: boolean;
  showTimes: boolean;
  showControls: boolean;
  lyricsEnabled: boolean;
  lyricsMode: LyricsDisplayMode;
  lyricsScale: number;
  lyricsWidth: number;
  lyricsOpacity: number;
  lyricsPreviousLines: number;
  lyricsUpcomingLines: number;
  lyricsOffsetMs: number;
  lyricsColor: string;
  lyricsHighlightColor: string;
}

export interface ClientConfig {
  clientMenuEnabled: boolean;
  menuKey: ClientMenuKey;
  accentColor: string;
  menuAnimation: boolean;
  handPositionsEnabled: boolean;
  handPositions: { rightX: number; rightY: number; rightZ: number; leftX: number; leftY: number; leftZ: number };
  lyricsEnabled: boolean;
  lyricsPath: string;
  lyricsHeightOffset: number;
  lyricsScale: number;
  musicHud: MusicHudConfig;
}

export interface InstanceProfile {
  id: string;
  name: string;
  version: string;
  loader: LauncherSettings['loader'];
  avatarDataUrl?: string;
  bannerDataUrl?: string;
  discordAvatarUrl?: string;
  /** The folder in ICECORE/profiles. Without it the instance is still in its old place. */
  folder?: string;
}

export interface InstanceProfileUpdate {
  name?: string;
  loader?: LauncherSettings['loader'];
  avatarDataUrl?: string | null;
  bannerDataUrl?: string | null;
}

interface StoredSkin {
  id: string;
  name: string;
  customName?: boolean;
  variant: 'classic' | 'slim';
  path: string;
  capeId?: string | null;
  capeAccountId?: string;
  /** Where Mojang keeps this skin; known once an account wore it. */
  textureUrl?: string;
}

export interface SkinAsset {
  id: string;
  name: string;
  variant: 'classic' | 'slim';
  previewUrl: string;
  selected: boolean;
  capeId?: string | null;
  capeUrl?: string;
}

export interface NewsPost {
  id: string;
  title: string;
  body: string;
  category: 'news' | 'announcement';
  createdAt: string;
  /** Pictures (data URLs, at most 3 MB each) and GIFs (GIPHY links), up to 4. */
  media?: string[];
}

export interface DiscordPost {
  id: string;
  author: string;
  body: string;
  createdAt: string;
}

interface PersistedState {
  settings: LauncherSettings;
  clientConfigs: Record<string, ClientConfig>;
  instancePlaytime: Record<string, number>;
  instanceLastPlayed: Record<string, number>;
  instanceProfiles: InstanceProfile[];
  instanceProfilesInitialized: boolean;
  selectedAccountId?: string;
  adminMinecraftName?: string;
  encryptedMsalCache?: string;
  encryptedMsalClientId?: string;
  encryptedEmlAccounts?: string;
  encryptedEmlClientId?: string;
  encryptedCurseForgeApiKey?: string;
  encryptedDiscordImageUploadToken?: string;
  profiles: Record<string, MinecraftProfile>;
  skins: StoredSkin[];
  selectedSkinId?: string;
  newsPosts: NewsPost[];
}

let state: PersistedState;
let statePath: string;
let emlAccounts: Record<string, EmlAccount> = {};
let emlAccountsLoaded = false;
const DEFAULT_MICROSOFT_CLIENT_ID = 'fc416597-ba45-4577-be91-18319269624d';
const CLIENT_MENU_KEYS: ClientMenuKey[] = ['RSHIFT', 'RCONTROL', 'RALT', 'F8', 'F9', 'INSERT'];
const MUSIC_HUD_PRESETS: MusicHudPreset[] = ['COMPACT', 'PLAYER', 'MINIMAL', 'LYRICS', 'CUSTOM'];
const MUSIC_HUD_ANCHORS: MusicHudAnchor[] = ['TOP_LEFT', 'TOP_CENTER', 'TOP_RIGHT', 'CENTER_LEFT', 'CENTER', 'CENTER_RIGHT', 'BOTTOM_LEFT', 'BOTTOM_CENTER', 'BOTTOM_RIGHT'];
const LYRICS_DISPLAY_MODES: LyricsDisplayMode[] = ['SUBTITLE', 'ATTACHED', 'MINIMAL', 'CUSTOM'];

const defaultClientConfig = (): ClientConfig => ({
  clientMenuEnabled: true,
  menuKey: 'RSHIFT',
  accentColor: '#38E7F2',
  menuAnimation: true,
  handPositionsEnabled: true,
  handPositions: { rightX: 0, rightY: 0, rightZ: 0, leftX: 0, leftY: 0, leftZ: 0 },
  lyricsEnabled: true,
  lyricsPath: '',
  lyricsHeightOffset: 0.65,
  lyricsScale: 1,
  musicHud: {
    enabled: true,
    hideWhenInactive: true,
    hideWhenPaused: false,
    preset: 'PLAYER',
    anchor: 'BOTTOM_LEFT',
    x: 14,
    y: 14,
    scale: 1,
    width: 280,
    opacity: 0.92,
    showArtwork: true,
    showAlbum: false,
    showProgress: true,
    showTimes: true,
    showControls: true,
    lyricsEnabled: false,
    lyricsMode: 'ATTACHED',
    lyricsScale: 1,
    lyricsWidth: 420,
    lyricsOpacity: 0.95,
    lyricsPreviousLines: 1,
    lyricsUpcomingLines: 1,
    lyricsOffsetMs: 0,
    lyricsColor: '#DDE8F0',
    lyricsHighlightColor: '#38E7F2',
  },
});

function normalizedClientConfig(value: unknown): ClientConfig {
  const defaults = defaultClientConfig();
  const candidate = value && typeof value === 'object' ? value as Partial<ClientConfig> : {};
  const positions = candidate.handPositions && typeof candidate.handPositions === 'object' ? candidate.handPositions : defaults.handPositions;
  const music = candidate.musicHud && typeof candidate.musicHud === 'object' ? candidate.musicHud : defaults.musicHud;
  const bounded = (input: unknown, min: number, max: number, fallback: number) =>
    typeof input === 'number' && Number.isFinite(input) ? Math.max(min, Math.min(max, input)) : fallback;
  return {
    clientMenuEnabled: typeof candidate.clientMenuEnabled === 'boolean' ? candidate.clientMenuEnabled : defaults.clientMenuEnabled,
    menuKey: CLIENT_MENU_KEYS.includes(candidate.menuKey as ClientMenuKey) ? candidate.menuKey as ClientMenuKey : defaults.menuKey,
    accentColor: typeof candidate.accentColor === 'string' && /^#[0-9a-f]{6}$/i.test(candidate.accentColor) ? candidate.accentColor : defaults.accentColor,
    menuAnimation: typeof candidate.menuAnimation === 'boolean' ? candidate.menuAnimation : defaults.menuAnimation,
    handPositionsEnabled: typeof candidate.handPositionsEnabled === 'boolean' ? candidate.handPositionsEnabled : defaults.handPositionsEnabled,
    handPositions: {
      rightX: bounded(positions.rightX, -1, 1, 0),
      rightY: bounded(positions.rightY, -1, 1, 0),
      rightZ: bounded(positions.rightZ, -1, 1, 0),
      leftX: bounded(positions.leftX, -1, 1, 0),
      leftY: bounded(positions.leftY, -1, 1, 0),
      leftZ: bounded(positions.leftZ, -1, 1, 0),
    },
    lyricsEnabled: typeof candidate.lyricsEnabled === 'boolean' ? candidate.lyricsEnabled : defaults.lyricsEnabled,
    lyricsPath: typeof candidate.lyricsPath === 'string' && candidate.lyricsPath.length <= 2048 ? candidate.lyricsPath : defaults.lyricsPath,
    lyricsHeightOffset: bounded(candidate.lyricsHeightOffset, 0, 3, defaults.lyricsHeightOffset),
    lyricsScale: bounded(candidate.lyricsScale, 0.5, 2, defaults.lyricsScale),
    musicHud: {
      enabled: typeof music.enabled === 'boolean' ? music.enabled : defaults.musicHud.enabled,
      hideWhenInactive: typeof music.hideWhenInactive === 'boolean' ? music.hideWhenInactive : defaults.musicHud.hideWhenInactive,
      hideWhenPaused: typeof music.hideWhenPaused === 'boolean' ? music.hideWhenPaused : defaults.musicHud.hideWhenPaused,
      preset: MUSIC_HUD_PRESETS.includes(music.preset) ? music.preset : defaults.musicHud.preset,
      anchor: MUSIC_HUD_ANCHORS.includes(music.anchor) ? music.anchor : defaults.musicHud.anchor,
      x: bounded(music.x, -2000, 2000, defaults.musicHud.x),
      y: bounded(music.y, -2000, 2000, defaults.musicHud.y),
      scale: bounded(music.scale, 0.5, 2, defaults.musicHud.scale),
      width: bounded(music.width, 160, 600, defaults.musicHud.width),
      opacity: bounded(music.opacity, 0.1, 1, defaults.musicHud.opacity),
      showArtwork: typeof music.showArtwork === 'boolean' ? music.showArtwork : defaults.musicHud.showArtwork,
      showAlbum: typeof music.showAlbum === 'boolean' ? music.showAlbum : defaults.musicHud.showAlbum,
      showProgress: typeof music.showProgress === 'boolean' ? music.showProgress : defaults.musicHud.showProgress,
      showTimes: typeof music.showTimes === 'boolean' ? music.showTimes : defaults.musicHud.showTimes,
      showControls: typeof music.showControls === 'boolean' ? music.showControls : defaults.musicHud.showControls,
      lyricsEnabled: typeof music.lyricsEnabled === 'boolean' ? music.lyricsEnabled : defaults.musicHud.lyricsEnabled,
      lyricsMode: LYRICS_DISPLAY_MODES.includes(music.lyricsMode) ? music.lyricsMode : defaults.musicHud.lyricsMode,
      lyricsScale: bounded(music.lyricsScale, 0.5, 2, defaults.musicHud.lyricsScale),
      lyricsWidth: bounded(music.lyricsWidth, 160, 800, defaults.musicHud.lyricsWidth),
      lyricsOpacity: bounded(music.lyricsOpacity, 0.1, 1, defaults.musicHud.lyricsOpacity),
      lyricsPreviousLines: Math.round(bounded(music.lyricsPreviousLines, 0, 3, defaults.musicHud.lyricsPreviousLines)),
      lyricsUpcomingLines: Math.round(bounded(music.lyricsUpcomingLines, 0, 3, defaults.musicHud.lyricsUpcomingLines)),
      lyricsOffsetMs: Math.round(bounded(music.lyricsOffsetMs, -10000, 10000, defaults.musicHud.lyricsOffsetMs)),
      lyricsColor: typeof music.lyricsColor === 'string' && /^#[0-9a-f]{6}$/i.test(music.lyricsColor) ? music.lyricsColor : defaults.musicHud.lyricsColor,
      lyricsHighlightColor: typeof music.lyricsHighlightColor === 'string' && /^#[0-9a-f]{6}$/i.test(music.lyricsHighlightColor) ? music.lyricsHighlightColor : defaults.musicHud.lyricsHighlightColor,
    },
  };
}

function clientConfigKey(version: string, loader: LauncherSettings['loader'], instanceId?: string) {
  return `${version}:${loader}:${instanceId ?? instanceProfileId(version, loader)}`;
}

const defaults = (): PersistedState => ({
  settings: {
    microsoftClientId: DEFAULT_MICROSOFT_CLIENT_ID,
    gameDirectory: join(app.getPath('userData'), 'game'),
    javaPath: '',
    version: '1.21.1',
    loader: 'fabric',
    memory: 4,
    showSkinUsername: true,
    shareStatus: true,
    discordChannelId: '',
    discordImageHostUrl: '',
    communityServerUrl: '',
    launchArgs: '',
  },
  clientConfigs: {},
  profiles: {},
  instancePlaytime: {},
  instanceLastPlayed: {},
  instanceProfiles: [],
  instanceProfilesInitialized: false,
  skins: [],
  newsPosts: [],
});

let stateWrite = Promise.resolve();

/** Everything but 3 GB, which Windows and the launcher keep for themselves; never less than 2. */
export function maxMemoryGb() {
  return Math.max(2, Math.floor(totalmem() / 1024 ** 3) - 3);
}

export function instanceProfileId(version: string, loader: LauncherSettings['loader']) {
  return `${version}-${loader}`;
}

export function createInstanceProfileId(version: string, loader: LauncherSettings['loader']) {
  return `${instanceProfileId(version, loader)}-${randomUUID()}`;
}

function profileImageDataUrl(value: unknown, width: number, height: number) {
  if (typeof value !== 'string' || value.length > 7_000_000) throw new Error('Profile images must be PNG files smaller than 5 MB.');
  const match = /^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) throw new Error('Choose a PNG profile image.');
  const image = Buffer.from(match[1], 'base64');
  if (image.length < 24 || image.length > 5 * 1024 * 1024 || image.toString('base64') !== match[1] ||
      !image.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ||
      image.toString('ascii', 12, 16) !== 'IHDR' || image.readUInt32BE(16) !== width || image.readUInt32BE(20) !== height) {
    throw new Error(`Use a ${width} × ${height} PNG image.`);
  }
  return value;
}

function isInstanceProfile(value: unknown): value is InstanceProfile {
  if (!value || typeof value !== 'object') return false;
  const profile = value as Partial<InstanceProfile>;
  const legacyId = typeof profile.version === 'string' && typeof profile.id === 'string'
    && (['fabric', 'forge', 'neoforge'] as const).some((loader) => profile.id === instanceProfileId(profile.version!, loader))
    ? profile.id
    : '';
  const uniqueId = typeof profile.version === 'string' && typeof profile.id === 'string' && profile.id.startsWith(`${profile.version}-`)
    && /^(?:fabric|forge|neoforge)-[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(profile.id.slice(profile.version.length + 1));
  if (typeof profile.version !== 'string' || !/^\d{1,3}(?:\.\d{1,3}){1,2}$/.test(profile.version) ||
      !['fabric', 'forge', 'neoforge'].includes(profile.loader ?? '') ||
      (profile.id !== legacyId && !uniqueId) ||
      typeof profile.name !== 'string' || !profile.name.trim() || profile.name.length > 40) return false;
  if (profile.discordAvatarUrl !== undefined && (typeof profile.discordAvatarUrl !== 'string' || profile.discordAvatarUrl.length > 2048)) return false;
  try {
    if (profile.avatarDataUrl !== undefined) profileImageDataUrl(profile.avatarDataUrl, 520, 520);
    if (profile.bannerDataUrl !== undefined) profileImageDataUrl(profile.bannerDataUrl, 1040, 360);
    if (profile.discordAvatarUrl !== undefined) {
      const avatarUrl = new URL(profile.discordAvatarUrl);
      if (avatarUrl.protocol !== 'https:' || avatarUrl.username || avatarUrl.password) return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Each instance also keeps everything about itself in its own folder: a note (name, version, loader, play time, when
 * it was last played) and its picture and banner as PNG files. If the launcher's own file is ever lost, the list and
 * all of that come back from the folders.
 */
const INSTANCE_NOTE = 'icecore-instance.json';
const IMAGE_FILES = { avatarDataUrl: ['icecore-avatar.png', 520, 520], bannerDataUrl: ['icecore-banner.png', 1040, 360] } as const;
type InstanceNote = { id: string; name: string; version: string; loader: LauncherSettings['loader']; playtimeMs?: number; lastPlayed?: number; discordAvatarUrl?: string };
const notesWritten = new Map<string, string>();

async function writeInstanceNotes() {
  for (const profile of state.instanceProfiles) {
    if (!profile.folder || !isFolderName(profile.folder)) continue;
    const folder = join(profilesRoot(), profile.folder);
    const key = instancePlaytimeKey(profile.version, profile.loader, profile.id);
    const note: InstanceNote = {
      id: profile.id, name: profile.name, version: profile.version, loader: profile.loader,
      playtimeMs: state.instancePlaytime[key], lastPlayed: state.instanceLastPlayed[key], discordAvatarUrl: profile.discordAvatarUrl,
    };
    const text = JSON.stringify(note, null, 2);
    if (notesWritten.get(`${profile.folder}/note`) !== text) {
      await writeFile(join(folder, INSTANCE_NOTE), text, 'utf8').then(() => notesWritten.set(`${profile.folder}/note`, text), () => undefined);
    }
    for (const [field, [file]] of Object.entries(IMAGE_FILES) as Array<[keyof typeof IMAGE_FILES, (typeof IMAGE_FILES)[keyof typeof IMAGE_FILES]]>) {
      const value = profile[field] ?? '';
      const mark = `${profile.folder}/${file}`;
      if (notesWritten.get(mark) === value) continue;
      const done = () => notesWritten.set(mark, value);
      // A picture taken away is taken away from the folder too, so it does not come back by itself.
      if (value) await writeFile(join(folder, file), Buffer.from(value.split(',')[1], 'base64')).then(done, () => undefined);
      else await rm(join(folder, file), { force: true }).then(done, () => undefined);
    }
  }
}

async function readInstanceImage(folder: string, field: keyof typeof IMAGE_FILES) {
  const [file, width, height] = IMAGE_FILES[field];
  const bytes = await readFile(join(profilesRoot(), folder, file)).catch(() => undefined);
  if (!bytes) return undefined;
  try {
    return profileImageDataUrl(`data:image/png;base64,${bytes.toString('base64')}`, width, height);
  } catch {
    return undefined;
  }
}

/**
 * Puts back from the instance folders whatever the launcher's file forgot: whole instances that are missing from the
 * list, and the play time, last played day and pictures of the ones it still knows.
 */
async function recoverInstances() {
  const folders = await readdir(profilesRoot(), { withFileTypes: true }).catch(() => []);
  let found = 0;
  for (const entry of folders) {
    if (!entry.isDirectory() || !isFolderName(entry.name)) continue;
    const note = await readFile(join(profilesRoot(), entry.name, INSTANCE_NOTE), 'utf8').then((text) => JSON.parse(text) as Partial<InstanceNote>, () => undefined);
    if (!note) continue;
    let profile = state.instanceProfiles.find((known) => known.id === note.id);
    if (!profile) {
      // Only into a folder no other instance uses.
      if (state.instanceProfiles.some((known) => known.folder?.toLowerCase() === entry.name.toLowerCase())) continue;
      const candidate = { id: note.id, name: note.name, version: note.version, loader: note.loader, folder: entry.name } as InstanceProfile;
      if (!isInstanceProfile(candidate)) continue;
      state.instanceProfiles.push(candidate);
      profile = candidate;
      found++;
    }
    if (profile.folder?.toLowerCase() !== entry.name.toLowerCase()) continue;
    for (const field of Object.keys(IMAGE_FILES) as Array<keyof typeof IMAGE_FILES>) {
      if (!profile[field]) {
        const image = await readInstanceImage(entry.name, field);
        if (image) profile[field] = image;
      }
    }
    if (!profile.discordAvatarUrl && typeof note.discordAvatarUrl === 'string' && /^https:\/\//.test(note.discordAvatarUrl) && note.discordAvatarUrl.length <= 2048) {
      profile.discordAvatarUrl = note.discordAvatarUrl;
    }
    const key = instancePlaytimeKey(profile.version, profile.loader, profile.id);
    // Play time only grows, so the larger of the two is the right one.
    if (Number.isFinite(note.playtimeMs) && note.playtimeMs! > (state.instancePlaytime[key] ?? 0)) state.instancePlaytime[key] = note.playtimeMs!;
    if (Number.isFinite(note.lastPlayed) && note.lastPlayed! > (state.instanceLastPlayed[key] ?? 0)) state.instanceLastPlayed[key] = note.lastPlayed!;
  }
  if (found) state.instanceProfilesInitialized = true;
  return found;
}

/** A copy of the launcher's file each day in ICECORE/backups (outside the launcher's own data), the last 14 kept. */
const backupsRoot = () => join(profilesRoot(), '..', 'backups');
let lastSnapshotDay = '';

async function dailySnapshot(text: string) {
  const day = new Date().toISOString().slice(0, 10);
  if (day === lastSnapshotDay) return;
  await mkdir(backupsRoot(), { recursive: true });
  await writeFile(join(backupsRoot(), `launcher-state-${day}.json`), text, 'utf8');
  lastSnapshotDay = day;
  const old = (await readdir(backupsRoot())).filter((name) => /^launcher-state-\d{4}-\d{2}-\d{2}\.json$/.test(name)).sort().reverse().slice(14);
  for (const name of old) await rm(join(backupsRoot(), name), { force: true });
}

/**
 * Saves the launcher's file safely: written to a new file first and only then swapped in, so a crash, a power cut or
 * an update closing the launcher halfway can never leave half a file. The one before is kept as a backup.
 */
async function saveState() {
  const pending = stateWrite.catch(() => undefined).then(async () => {
    const text = JSON.stringify(state, null, 2);
    const fresh = `${statePath}.new`;
    await writeFile(fresh, text, 'utf8');
    // Only a file that reads back whole becomes the backup.
    const current = await readFile(statePath, 'utf8').catch(() => '');
    if (current && current !== text && (() => { try { JSON.parse(current); return true; } catch { return false; } })()) {
      await writeFile(`${statePath}.backup`, current, 'utf8').catch(() => undefined);
    }
    await rename(fresh, statePath);
    await writeInstanceNotes();
    await dailySnapshot(text).catch(() => undefined);
  });
  stateWrite = pending;
  await pending;
}

/** Reads the launcher's file, or its backup when the file itself is broken. */
async function readSavedState(): Promise<Partial<PersistedState> | undefined> {
  // The file, then its backup, then the daily copies from newest to oldest.
  const daily = (await readdir(backupsRoot()).catch(() => [] as string[])).filter((name) => /^launcher-state-\d{4}-\d{2}-\d{2}\.json$/.test(name)).sort().reverse().map((name) => join(backupsRoot(), name));
  for (const path of [statePath, `${statePath}.backup`, ...daily]) {
    const text = await readFile(path, 'utf8').catch(() => undefined);
    if (text === undefined) continue;
    try {
      return JSON.parse(text) as Partial<PersistedState>;
    } catch {
      // Kept aside, never written over: whatever is in it can still be saved by hand.
      if (path === statePath) await copyFile(path, `${statePath}.broken-${Date.now()}`).catch(() => undefined);
    }
  }
  return undefined;
}

export async function initializeState() {
  statePath = join(app.getPath('userData'), 'launcher-state.json');
  try {
    const saved = await readSavedState();
    if (!saved) throw new Error('No saved state.');
    const savedSettings = { ...(saved.settings as (Partial<LauncherSettings> & { spotifyClientId?: unknown }) | undefined) };
    delete savedSettings.spotifyClientId;
    state = {
      ...defaults(),
      ...saved,
      settings: {
        ...defaults().settings,
        ...savedSettings,
        microsoftClientId: saved.settings?.microsoftClientId?.trim() || DEFAULT_MICROSOFT_CLIENT_ID,
      },
      clientConfigs: saved.clientConfigs && typeof saved.clientConfigs === 'object' ? saved.clientConfigs : {},
      profiles: saved.profiles ?? {},
      instancePlaytime: saved.instancePlaytime && typeof saved.instancePlaytime === 'object' ? saved.instancePlaytime : {},
      instanceLastPlayed: saved.instanceLastPlayed && typeof saved.instanceLastPlayed === 'object' ? saved.instanceLastPlayed : {},
      instanceProfiles: Array.isArray(saved.instanceProfiles) ? saved.instanceProfiles.filter(isInstanceProfile) : [],
      instanceProfilesInitialized: saved.instanceProfilesInitialized === true,
      skins: saved.skins ?? [],
      newsPosts: Array.isArray(saved.newsPosts) ? saved.newsPosts : [],
    };
  } catch {
    state = defaults();
  }
  if (state.settings.instanceId && !state.instanceProfiles.some((profile) => profile.id === state.settings.instanceId && profile.version === state.settings.version && profile.loader === state.settings.loader)) {
    delete state.settings.instanceId;
  }
  const configuredAdminName = process.env.ICECORE_ADMIN_MINECRAFT_NAME?.trim();
  if (!state.adminMinecraftName && configuredAdminName && /^[A-Za-z0-9_]{3,16}$/.test(configuredAdminName)) {
    state.adminMinecraftName = configuredAdminName;
  }
  for (const skin of state.skins) {
    if (skin.capeId === undefined) {
      skin.capeId = null;
      delete skin.capeAccountId;
    }
  }
  // What was chosen in the installer is taken over once.
  const choices = join(app.getPath('userData'), 'install-choices.json');
  try {
    const { shareStatus } = JSON.parse(await readFile(choices, 'utf8')) as { shareStatus?: unknown };
    if (typeof shareStatus === 'boolean') state.settings.shareStatus = shareStatus;
    await rm(choices, { force: true });
  } catch { /* No installer ran since the last start. */ }
  const recovered = await recoverInstances();
  if (recovered) console.log(`Put back ${recovered} instance(s) from their folders.`);
  await saveState();
}

function requireState() {
  if (!state) throw new Error('Launcher state is not initialized.');
  return state;
}

async function loadEmlAccounts() {
  requireState();
  if (emlAccountsLoaded) return;
  if (state.encryptedEmlClientId && state.encryptedEmlClientId !== state.settings.microsoftClientId.trim()) {
    throw new Error('Saved Microsoft accounts were created with a different app ID. Sign in again.');
  }
  emlAccountsLoaded = true;
  emlAccounts = {};
  if (!state.encryptedEmlAccounts) return;
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('Windows secure storage is unavailable; saved Microsoft accounts cannot be opened safely.');
  }
  try {
    const stored = JSON.parse(safeStorage.decryptString(Buffer.from(state.encryptedEmlAccounts, 'base64'))) as Record<string, EmlAccount>;
    emlAccounts = Object.fromEntries(Object.entries(stored).filter(([id, account]) =>
      account && typeof account.name === 'string' && account.uuid === id && typeof account.accessToken === 'string' && typeof account.refreshToken === 'string'));
  } catch {
    emlAccountsLoaded = false;
    throw new Error('Saved Microsoft account data could not be decrypted. Remove the account and sign in again.');
  }
}

async function persistEmlAccounts() {
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('Windows secure storage is unavailable; Microsoft tokens cannot be saved safely.');
  }
  state.encryptedEmlAccounts = safeStorage.encryptString(JSON.stringify(emlAccounts)).toString('base64');
  state.encryptedEmlClientId = state.settings.microsoftClientId.trim();
  await saveState();
}

export function hasCurseForgeApiKey() {
  return Boolean(process.env.ICECORE_CURSEFORGE_API_KEY?.trim() || requireState().encryptedCurseForgeApiKey);
}

export function getCurseForgeApiKey() {
  requireState();
  const environmentKey = process.env.ICECORE_CURSEFORGE_API_KEY?.trim();
  if (environmentKey) return environmentKey;
  const encryptedKey = state.encryptedCurseForgeApiKey;
  if (!encryptedKey) return '';
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Windows secure storage is unavailable; the CurseForge API key cannot be opened safely.');
  try {
    return safeStorage.decryptString(Buffer.from(encryptedKey, 'base64'));
  } catch {
    throw new Error('The saved CurseForge API key could not be decrypted. Enter it again.');
  }
}

export async function saveCurseForgeApiKey(value: string) {
  requireState();
  if (typeof value !== 'string' || value.length > 1024) throw new Error('Invalid CurseForge API key.');
  const key = value.trim();
  if (!key) {
    delete state.encryptedCurseForgeApiKey;
    await saveState();
    return false;
  }
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Windows secure storage is unavailable; the CurseForge API key cannot be saved safely.');
  state.encryptedCurseForgeApiKey = safeStorage.encryptString(key).toString('base64');
  await saveState();
  return true;
}

class MinecraftProfileError extends Error {
  constructor(readonly status: number) { super(`Minecraft profile could not be loaded (HTTP ${status}).`); }
}

async function getMinecraftProfile(accessToken: string): Promise<MinecraftProfile> {
  const response = await fetch('https://api.minecraftservices.com/minecraft/profile', {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new MinecraftProfileError(response.status);
  const profile = await response.json() as MinecraftProfile;
  if (typeof profile.id !== 'string' || typeof profile.name !== 'string' || !Array.isArray(profile.skins)) {
    throw new Error('Minecraft returned an invalid player profile.');
  }
  return profile;
}

export function getNewsPosts(): NewsPost[] {
  return [...requireState().newsPosts];
}

const NEWS_MEDIA = /^(data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+|https:\/\/media\d?\.giphy\.com\/media\/[A-Za-z0-9]+\/[a-z0-9_]+\.(webp|gif))$/;

export async function saveNewsPost(input: { id?: string; title: string; body: string; category: NewsPost['category']; media?: unknown }): Promise<NewsPost[]> {
  if (!input || typeof input.title !== 'string' || typeof input.body !== 'string' ||
      (input.category !== 'news' && input.category !== 'announcement') ||
      (input.id !== undefined && typeof input.id !== 'string')) throw new Error('Invalid post.');
  const title = input.title.trim();
  const body = input.body.trim();
  const media = Array.isArray(input.media) ? input.media : [];
  if (media.length > 4 || media.some((item) => typeof item !== 'string' || item.length > 4_200_000 || !NEWS_MEDIA.test(item))) throw new Error('Up to 4 pictures or GIFs, each under 3 MB.');
  if (!title || title.length > 120 || (!body && !media.length) || body.length > 5000) throw new Error('Add a title and message within the character limits.');
  const posts = requireState().newsPosts;
  const existing = input.id ? posts.find((post) => post.id === input.id) : undefined;
  if (input.id && !existing) throw new Error('Post not found.');
  const post: NewsPost = { id: existing?.id ?? randomUUID(), title, body, category: input.category, createdAt: existing?.createdAt ?? new Date().toISOString(), ...(media.length ? { media: media as string[] } : {}) };
  state.newsPosts = existing ? posts.map((item) => item.id === existing.id ? post : item) : [post, ...posts];
  await saveState();
  return getNewsPosts();
}

export async function removeNewsPost(id: string): Promise<NewsPost[]> {
  if (typeof id !== 'string') throw new Error('Invalid post.');
  state.newsPosts = requireState().newsPosts.filter((post) => post.id !== id);
  await saveState();
  return getNewsPosts();
}

export async function getDiscordPosts(): Promise<DiscordPost[]> {
  const channelId = requireState().settings.discordChannelId;
  if (!channelId) return [];
  if (!/^\d{17,20}$/.test(channelId)) throw new Error('Invalid Discord channel ID.');
  const token = process.env.ICECORE_DISCORD_BOT_TOKEN?.trim();
  if (!token) throw new Error('Discord bot token is not configured on this PC.');
  const response = await fetch(`https://discord.com/api/v10/channels/${channelId}/messages?limit=20`, {
    headers: { Authorization: `Bot ${token}` },
    signal: AbortSignal.timeout(10000),
    redirect: 'error',
  });
  if (!response.ok) throw new Error(`Discord channel could not be loaded (HTTP ${response.status}).`);
  const messages: unknown = await response.json();
  if (!Array.isArray(messages)) throw new Error('Discord returned an invalid response.');
  return messages.flatMap((message: unknown) => {
    if (!message || typeof message !== 'object') return [];
    const item = message as { id?: unknown; content?: unknown; timestamp?: unknown; author?: { global_name?: unknown; username?: unknown } };
    if (typeof item.id !== 'string' || typeof item.content !== 'string' || !item.content.trim() || typeof item.timestamp !== 'string' || !Number.isFinite(Date.parse(item.timestamp))) return [];
    const author = typeof item.author?.global_name === 'string' ? item.author.global_name : typeof item.author?.username === 'string' ? item.author.username : 'Discord';
    return [{ id: item.id, author: author.slice(0, 100), body: item.content.slice(0, 2000), createdAt: item.timestamp }];
  });
}

function toSummary(account: EmlAccount, selectedAccountId?: string): AccountSummary {
  const profile = state.profiles[account.uuid];
  return {
    id: account.uuid,
    username: account.xbox?.gamertag || account.name,
    displayName: account.name,
    minecraftName: profile?.name,
    uuid: account.uuid,
    skinUrl: profile?.skins?.find((skin) => skin.state === 'ACTIVE')?.url,
    selected: account.uuid === selectedAccountId,
  };
}

export async function getAccounts(): Promise<AccountSummary[]> {
  requireState();
  if (!state.settings.microsoftClientId.trim()) return [];
  await loadEmlAccounts();
  return Object.values(emlAccounts).map((account) => toSummary(account, state.selectedAccountId));
}

export async function setMicrosoftClientId(clientId: string) {
  requireState();
  const nextId = clientId.trim();
  if (nextId && !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(nextId)) {
    throw new Error('Enter the application (client) ID from your Microsoft app registration.');
  }
  if (nextId !== state.settings.microsoftClientId) {
    state.settings.microsoftClientId = nextId;
    state.encryptedMsalCache = undefined;
    state.encryptedMsalClientId = undefined;
    state.encryptedEmlAccounts = undefined;
    state.encryptedEmlClientId = undefined;
    state.selectedAccountId = undefined;
    state.profiles = {};
    emlAccounts = {};
    emlAccountsLoaded = true;
  }
  await saveState();
}

export async function signInMicrosoft(mainWindow: BrowserWindow, clientId?: string, onProgress: (message: string) => void = () => {}): Promise<AccountSummary> {
  if (clientId !== undefined) await setMicrosoftClientId(clientId);
  const configuredClientId = state.settings.microsoftClientId.trim();
  if (!configuredClientId) throw new Error('Add your approved Microsoft app ID in Settings before signing in.');
  await loadEmlAccounts();
  onProgress('Opening Microsoft sign-in');
  const auth = new MicrosoftAuth(mainWindow, configuredClientId);
  const account = await auth.auth();
  onProgress('Loading Minecraft profile');
  emlAccounts[account.uuid] = account;
  // The sign-in itself already worked, so a busy Minecraft server must not undo it.
  const profile = await getMinecraftProfile(account.accessToken).catch((error: unknown): MinecraftProfile => {
    if (!(error instanceof MinecraftProfileError) || (error.status !== 429 && error.status < 500)) throw error;
    return state.profiles[account.uuid] ?? { id: account.uuid.replaceAll('-', ''), name: account.name, skins: [] };
  });
  state.selectedAccountId = account.uuid;
  state.profiles[account.uuid] = profile;
  await persistEmlAccounts();
  await saveState();
  return toSummary(account, state.selectedAccountId);
}

export async function selectAccount(accountId: string) {
  await loadEmlAccounts();
  const account = emlAccounts[accountId];
  if (!account) throw new Error('That Microsoft account is no longer available.');
  state.selectedAccountId = accountId;
  await saveState();
  return toSummary(account, accountId);
}

export async function removeAccount(accountId: string) {
  await loadEmlAccounts();
  delete emlAccounts[accountId];
  delete state.profiles[accountId];
  if (state.selectedAccountId === accountId) state.selectedAccountId = undefined;
  await persistEmlAccounts();
}

export function getSelectedAccountId() {
  requireState();
  return state.selectedAccountId;
}

const PROFILE_FRESH_MS = 10 * 60_000;
const profileTimes = new Map<string, number>();
const credentialRequests = new Map<string, Promise<MinecraftCredential>>();
type MinecraftCredential = { accountId: string; profile: MinecraftProfile; accessToken: string; account: EmlAccount };

/** When the access token stops working. The token says so itself, so Minecraft does not have to be asked. */
function tokenExpires(token: string) {
  try {
    const { exp } = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()) as { exp?: unknown };
    return typeof exp === 'number' ? exp * 1000 : 0;
  } catch {
    return 0;
  }
}

/** Minecraft only allows a few account requests per minute, so calls at the same time share one answer. */
export function getSelectedMinecraftCredential(mainWindow: BrowserWindow): Promise<MinecraftCredential> {
  const key = requireState().selectedAccountId ?? '';
  const running = credentialRequests.get(key);
  if (running) return running;
  const request = loadMinecraftCredential(mainWindow).finally(() => credentialRequests.delete(key));
  credentialRequests.set(key, request);
  return request;
}

async function loadMinecraftCredential(mainWindow: BrowserWindow): Promise<MinecraftCredential> {
  await loadEmlAccounts();
  const accountId = state.selectedAccountId;
  if (!accountId) throw new Error('Sign in to a Microsoft account before playing.');
  let account = emlAccounts[accountId];
  if (!account) throw new Error('The selected Microsoft account is no longer available.');
  const refresh = async () => {
    account = await new MicrosoftAuth(mainWindow, state.settings.microsoftClientId.trim()).refresh(account);
    emlAccounts[accountId] = account;
    // Saved at once: Microsoft may already have replaced the old token.
    await persistEmlAccounts();
  };
  let renewed = false;
  if (tokenExpires(account.accessToken) < Date.now() + 10 * 60_000) {
    await refresh();
    renewed = true;
  }
  let profile = state.profiles[accountId];
  if (!profile || renewed || Date.now() - (profileTimes.get(accountId) ?? 0) > PROFILE_FRESH_MS) {
    try {
      try {
        profile = await getMinecraftProfile(account.accessToken);
      } catch (error) {
        if (renewed || !(error instanceof MinecraftProfileError) || error.status !== 401) throw error;
        await refresh();
        profile = await getMinecraftProfile(account.accessToken);
      }
      state.profiles[accountId] = profile;
      await saveState();
    } catch (error) {
      // Minecraft is busy; the name and skin from last time are good enough.
      if (!profile || !(error instanceof MinecraftProfileError) || (error.status !== 429 && error.status < 500)) throw error;
      console.warn(error.message);
    }
    profileTimes.set(accountId, Date.now());
  }
  return { accountId, profile, accessToken: account.accessToken, account };
}

/** The capes the selected account owns, as last read from Minecraft: no network, for the in-game skin menu. */
export function savedCapes() {
  requireState();
  const accountId = state.selectedAccountId;
  const capes = accountId && Array.isArray(state.profiles[accountId]?.capes) ? state.profiles[accountId].capes! : [];
  return capes.filter((cape) => cape && typeof cape.id === 'string' && capeTextureUrl(cape))
    .map((cape) => ({ id: cape.id, name: typeof cape.alias === 'string' && cape.alias.trim() ? cape.alias.trim() : 'Cape' }));
}

export async function getOwnedCapes(mainWindow: BrowserWindow): Promise<CapeOption[]> {
  const { profile } = await getSelectedMinecraftCredential(mainWindow);
  return (Array.isArray(profile.capes) ? profile.capes : [])
    .filter((cape) => cape && typeof cape.id === 'string' && typeof cape.url === 'string')
    .map((cape) => ({ id: cape.id, name: typeof cape.alias === 'string' && cape.alias.trim() ? cape.alias : 'Cape', url: capeTextureUrl(cape) ?? '', active: cape.state === 'ACTIVE' }))
    .filter((cape) => cape.url.length > 0);
}

const capeImages = new Map<string, Promise<Buffer>>();

/** A cape's texture, kept on disk: the address of a texture never changes what it shows. */
function capeImage(url: string) {
  let image = capeImages.get(url);
  if (!image) {
    image = (async () => {
      const path = join(app.getPath('userData'), 'capes', `${createHash('sha1').update(url).digest('hex')}.png`);
      const saved = await readFile(path).catch(() => undefined);
      if (saved?.length) return saved;
      const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
      if (!response.ok) throw new Error(`Cape download failed (HTTP ${response.status}).`);
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.length < 24 || bytes.length > 2 * 1024 * 1024 || bytes.readUInt32BE(0) !== 0x89504e47) throw new Error('The cape is not a picture.');
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, bytes).catch(() => undefined);
      return bytes;
    })();
    image.catch(() => capeImages.delete(url));
    capeImages.set(url, image);
  }
  return image;
}

/** What the in-game Capes page shows: the worn skin and the account's capes with their pictures. */
export async function getWardrobe() {
  requireState();
  const accountId = state.selectedAccountId;
  const profile = accountId ? state.profiles[accountId] : undefined;
  if (!profile) throw new Error('Sign in to Minecraft in the launcher first.');
  const picture = (bytes: Uint8Array) => `data:image/png;base64,${Buffer.from(bytes).toString('base64')}`;
  const owned = (Array.isArray(profile.capes) ? profile.capes : []).filter((cape) => cape && typeof cape.id === 'string' && capeTextureUrl(cape));
  const capes = (await Promise.all(owned.map(async (cape) => {
    const image = await capeImage(capeTextureUrl(cape)!).catch(() => undefined);
    return image && { id: cape.id, name: typeof cape.alias === 'string' && cape.alias.trim() ? cape.alias.trim() : 'Cape', image: picture(image) };
  }))).filter((cape) => cape !== undefined);
  let skin = '', slim = false;
  const worn = state.skins.find((entry) => entry.id === state.selectedSkinId);
  if (worn) {
    skin = await readFile(worn.path).then(picture, () => '');
    slim = worn.variant === 'slim';
  }
  if (!skin) {
    const current = await getPlayerSkin(profile.id).catch(() => undefined);
    const response = current && await fetch(current.url, { signal: AbortSignal.timeout(15000) }).catch(() => undefined);
    if (current && response?.ok) {
      skin = picture(new Uint8Array(await response.arrayBuffer()));
      slim = current.variant === 'slim';
    }
  }
  return { skin, slim, active: owned.find((cape) => cape.state === 'ACTIVE')?.id ?? '', capes };
}

async function sendCape(credential: Awaited<ReturnType<typeof getSelectedMinecraftCredential>>, capeId: string | null) {
  const response = await fetch('https://api.minecraftservices.com/minecraft/profile/capes/active', {
    method: capeId === null ? 'DELETE' : 'PUT',
    headers: { Authorization: `Bearer ${credential.accessToken}`, ...(capeId === null ? {} : { 'Content-Type': 'application/json' }) },
    body: capeId === null ? undefined : JSON.stringify({ capeId }),
    signal: AbortSignal.timeout(15000),
  }).catch((error: unknown) => { throw new Error(`cape update failed: ${String(error)}`); });
  if (!response.ok) throw new Error(`cape update failed (HTTP ${response.status}).`);
  const profile = state.profiles[credential.accountId] ?? credential.profile;
  if (Array.isArray(profile.capes)) {
    profile.capes = profile.capes.filter((cape) => cape && typeof cape.id === 'string').map((cape) => ({ ...cape, state: cape.id === capeId ? 'ACTIVE' : 'INACTIVE' }));
  }
  state.profiles[credential.accountId] = profile;
}

/** Wears a cape (null: none) without touching the skin; the worn skin remembers it, so it isn't changed back later. */
export async function wearCape(mainWindow: BrowserWindow, capeId: string | null) {
  const credential = await getSelectedMinecraftCredential(mainWindow);
  if (capeId !== null && (!Array.isArray(credential.profile.capes) || !credential.profile.capes.some((cape) => cape && cape.id === capeId))) {
    throw new Error('This cape is not available on the selected account.');
  }
  await sendCape(credential, capeId).catch((error: Error) => { throw new Error(error.message.replace(/^cape/, 'The cape')); });
  const skin = state.skins.find((entry) => entry.id === state.selectedSkinId);
  if (skin) {
    skin.capeId = capeId;
    skin.capeAccountId = capeId === null ? undefined : credential.accountId;
  }
  await saveState();
}

function capeTextureUrl(cape?: { url: string }) {
  if (!cape || typeof cape.url !== 'string') return undefined;
  try {
    const url = new URL(cape.url);
    if (!['http:', 'https:'].includes(url.protocol) || url.hostname !== 'textures.minecraft.net') return undefined;
    url.protocol = 'https:';
    return url.href;
  } catch {
    return undefined;
  }
}

function validateSkinImage(image: Uint8Array) {
  if (image.byteLength > 4 * 1024 * 1024) throw new Error('Skin images must be smaller than 4 MB.');
  if (image.byteLength < 24 || image[0] !== 0x89 || image[1] !== 0x50 || image[2] !== 0x4e || image[3] !== 0x47) {
    throw new Error('Choose a valid PNG skin image.');
  }
  const width = (image[16] << 24) | (image[17] << 16) | (image[18] << 8) | image[19];
  const height = (image[20] << 24) | (image[21] << 16) | (image[22] << 8) | image[23];
  if (width !== 64 || (height !== 64 && height !== 32)) {
    throw new Error('Minecraft skins must be 64 × 64 or 64 × 32 pixels.');
  }
}

export async function getSkinLibrary() {
  requireState();
  const accountId = state.selectedAccountId;
  const capes = accountId && Array.isArray(state.profiles[accountId]?.capes) ? state.profiles[accountId].capes! : [];
  const skins = await Promise.all(state.skins.map(async (skin) => {
    const image = await readFile(skin.path);
    const cape = skin.capeId && skin.capeAccountId === accountId ? capes.find((entry) => entry && entry.id === skin.capeId) : undefined;
    return {
      id: skin.id,
      name: !skin.customName && /\.png$/i.test(skin.name) ? 'Skin' : skin.name,
      variant: skin.variant,
      previewUrl: `data:image/png;base64,${image.toString('base64')}`,
      selected: skin.id === state.selectedSkinId,
      capeId: skin.capeId,
      capeUrl: capeTextureUrl(cape || undefined),
    } satisfies SkinAsset;
  }));
  return skins;
}

const skinPixels = (image: Uint8Array) => {
  const picture = nativeImage.createFromBuffer(Buffer.from(image));
  return picture.isEmpty() ? undefined : picture.toBitmap();
};
const checkedSkins = new Set<string>();

/** Once per account and start: puts the skin the account wears in the library and selects it. Undefined when nothing changed. */
export async function syncCurrentSkin(accountId = requireState().selectedAccountId) {
  if (!accountId || checkedSkins.has(accountId)) return undefined;
  const profile = state.profiles[accountId];
  if (!profile) return undefined;
  checkedSkins.add(accountId);
  const worn = await getPlayerSkin(profile.id, true);
  if (!worn) {
    checkedSkins.delete(accountId);
    return undefined;
  }
  const response = await fetch(worn.url, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`Skin download failed (HTTP ${response.status}).`);
  const image = new Uint8Array(await response.arrayBuffer());
  validateSkinImage(image);
  const pixels = skinPixels(image);
  let match = state.skins.find((skin) => skin.textureUrl === worn.url);
  for (const skin of match ? [] : state.skins) {
    if (skin.variant !== worn.variant) continue;
    const saved = await readFile(skin.path).then(skinPixels, () => undefined);
    if (pixels && saved?.equals(pixels)) { match = skin; break; }
  }
  // The player may have changed account or skin while this was loading.
  if (state.selectedAccountId !== accountId || appliedSkins.has(accountId)) return undefined;
  if (match) {
    match.textureUrl = worn.url;
  } else {
    const id = randomUUID();
    const directory = join(app.getPath('userData'), 'skins');
    const path = join(directory, `${id}.png`);
    await mkdir(directory, { recursive: true });
    await writeFile(path, image);
    match = { id, name: 'Current skin', variant: worn.variant, path, textureUrl: worn.url };
    state.skins.push(match);
  }
  state.selectedSkinId = match.id;
  await saveState();
  return getSkinLibrary();
}

/** Accounts whose skin was changed in this launcher run; Mojang's public profile can lag behind that. */
const appliedSkins = new Set<string>();

export async function importSkin(filePath: string, variant: 'classic' | 'slim', capeId?: string | null) {
  requireState();
  if (variant !== 'classic' && variant !== 'slim') throw new Error('Choose a valid skin model.');
  if (capeId !== undefined && capeId !== null && (typeof capeId !== 'string' || !capeId)) throw new Error('Choose a valid cape.');
  const capeAccountId = typeof capeId === 'string' ? state.selectedAccountId : undefined;
  if (typeof capeId === 'string' && (!capeAccountId || !Array.isArray(state.profiles[capeAccountId]?.capes) || !state.profiles[capeAccountId].capes!.some((cape) => cape && cape.id === capeId))) {
    throw new Error('That cape is not available on the selected account.');
  }
  if (extname(filePath).toLowerCase() !== '.png') throw new Error('Choose a PNG skin file.');
  const image = await readFile(filePath);
  return importSkinBytes(image, variant, capeId);
}

export async function importSkinBytes(image: Uint8Array, variant: 'classic' | 'slim', capeId?: string | null) {
  requireState();
  if (variant !== 'classic' && variant !== 'slim') throw new Error('Choose a valid skin model.');
  if (capeId !== undefined && capeId !== null && (typeof capeId !== 'string' || !capeId)) throw new Error('Choose a valid cape.');
  const capeAccountId = typeof capeId === 'string' ? state.selectedAccountId : undefined;
  if (typeof capeId === 'string' && (!capeAccountId || !Array.isArray(state.profiles[capeAccountId]?.capes) || !state.profiles[capeAccountId].capes!.some((cape) => cape && cape.id === capeId))) {
    throw new Error('That cape is not available on the selected account.');
  }
  validateSkinImage(image);
  const id = randomUUID();
  const directory = join(app.getPath('userData'), 'skins');
  const path = join(directory, `${id}.png`);
  await mkdir(directory, { recursive: true });
  await writeFile(path, image);
  state.skins.push({ id, name: 'Skin', variant, path, capeId, capeAccountId });
  state.selectedSkinId = id;
  await saveState();
  return getSkinLibrary();
}

export async function updateSkin(id: string, variant: 'classic' | 'slim', capeId?: string | null) {
  requireState();
  if (variant !== 'classic' && variant !== 'slim') throw new Error('Choose a valid skin model.');
  const skin = state.skins.find((entry) => entry.id === id);
  if (!skin) throw new Error('That saved skin is no longer available.');
  if (typeof capeId === 'string') {
    const accountId = state.selectedAccountId;
    if (!accountId || !Array.isArray(state.profiles[accountId]?.capes) || !state.profiles[accountId].capes!.some((cape) => cape && cape.id === capeId)) {
      throw new Error('That cape is not available on the selected account.');
    }
    skin.capeId = capeId;
    skin.capeAccountId = accountId;
  } else if (capeId === null) {
    skin.capeId = null;
    skin.capeAccountId = undefined;
  }
  skin.variant = variant;
  await saveState();
  return getSkinLibrary();
}

export async function selectSkin(id: string) {
  requireState();
  if (!state.skins.some((skin) => skin.id === id)) throw new Error('That saved skin is no longer available.');
  state.selectedSkinId = id;
  await saveState();
  return getSkinLibrary();
}

export async function removeSkin(id: string) {
  requireState();
  const skin = state.skins.find((entry) => entry.id === id);
  if (!skin) throw new Error('That saved skin is no longer available.');
  await rm(skin.path, { force: true });
  state.skins = state.skins.filter((entry) => entry.id !== id);
  if (state.selectedSkinId === id) state.selectedSkinId = state.skins[0]?.id;
  await saveState();
  return getSkinLibrary();
}

export async function applySkin(mainWindow: BrowserWindow, id: string) {
  requireState();
  const skin = state.skins.find((entry) => entry.id === id);
  if (!skin) throw new Error('Choose a saved skin first.');
  const credential = await getSelectedMinecraftCredential(mainWindow);
  appliedSkins.add(credential.accountId);
  if (skin.capeId !== undefined) {
    if (skin.capeId !== null && (credential.accountId !== skin.capeAccountId || !Array.isArray(credential.profile.capes) || !credential.profile.capes.some((cape) => cape && cape.id === skin.capeId))) {
      throw new Error('This cape is not available on the selected account.');
    }
  }
  const image = await readFile(skin.path);
  const skinUrl = await uploadSkin(mainWindow, image, skin.name, skin.variant, credential);
  if (skin.capeId !== undefined) {
    await sendCape(credential, skin.capeId).catch((error: Error) => { throw new Error(`Skin applied, but ${error.message}`); });
  }
  state.selectedSkinId = id;
  skin.textureUrl = skinUrl.replace(/^http:/, 'https:') || undefined;
  await saveState();
  return { skinUrl, skins: await getSkinLibrary() };
}

export async function uploadSkin(mainWindow: BrowserWindow, image: Uint8Array, fileName: string, variant: 'classic' | 'slim', selectedCredential?: Awaited<ReturnType<typeof getSelectedMinecraftCredential>>) {
  validateSkinImage(image);
  const { accessToken, accountId } = selectedCredential ?? await getSelectedMinecraftCredential(mainWindow);
  const body = new FormData();
  body.append('variant', variant);
  const imageBuffer = new ArrayBuffer(image.byteLength);
  new Uint8Array(imageBuffer).set(image);
  body.append('file', new Blob([imageBuffer], { type: 'image/png' }), fileName);
  const response = await fetch('https://api.minecraftservices.com/minecraft/profile/skins', {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}` },
    body,
  });
  if (!response.ok) throw new Error(`Skin upload failed (${response.status}).`);
  const profile = await getMinecraftProfile(accessToken);
  state.profiles[accountId] = profile;
  profileTimes.set(accountId, Date.now());
  await saveState();
  return profile.skins?.[0]?.url ?? '';
}

export function getSettings() {
  return requireState().settings;
}

export function getLegacyClientConfig(version: string, loader: LauncherSettings['loader'], instanceId?: string) {
  return normalizedClientConfig(requireState().clientConfigs[clientConfigKey(version, loader, instanceId)]);
}

export async function discardLegacyClientConfig(version: string, loader: LauncherSettings['loader'], instanceId?: string) {
  const currentState = requireState();
  const key = clientConfigKey(version, loader, instanceId);
  if (currentState.clientConfigs[key] === undefined) return;
  delete currentState.clientConfigs[key];
  await saveState();
}

export function getAdminMinecraftName() {
  return requireState().adminMinecraftName ?? '';
}

export async function updateSettings(update: Partial<LauncherSettings>) {
  requireState();
  if (update.loader !== undefined && !['fabric', 'forge', 'neoforge'].includes(update.loader)) {
    throw new Error('Invalid mod loader.');
  }
  if (update.memory !== undefined && (typeof update.memory !== 'number' || !Number.isInteger(update.memory * 4) || update.memory < 2 || update.memory > maxMemoryGb())) {
    throw new Error(`Memory must be between 2 and ${maxMemoryGb()} GB in 0.25 GB increments.`);
  }
  if (update.showSkinUsername !== undefined && typeof update.showSkinUsername !== 'boolean') {
    throw new Error('Skin username visibility must be enabled or disabled.');
  }
  if (update.shareStatus !== undefined && typeof update.shareStatus !== 'boolean') throw new Error('Sharing the game status must be on or off.');
  if (update.discordChannelId !== undefined && (typeof update.discordChannelId !== 'string' || (update.discordChannelId !== '' && !/^\d{17,20}$/.test(update.discordChannelId)))) {
    throw new Error('Enter a valid Discord channel ID.');
  }
  if (update.discordImageHostUrl !== undefined) {
    if (typeof update.discordImageHostUrl !== 'string' || update.discordImageHostUrl.length > 512) throw new Error('Enter a valid Discord image host URL.');
    const hostUrl = update.discordImageHostUrl.trim();
    if (hostUrl) {
      const parsed = new URL(hostUrl);
      if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.search || parsed.hash) throw new Error('The Discord image host must be a public HTTPS base URL.');
      update = { ...update, discordImageHostUrl: parsed.origin + parsed.pathname.replace(/\/+$/, '') };
    } else update = { ...update, discordImageHostUrl: '' };
  }
  if (update.launchArgs !== undefined) {
    if (typeof update.launchArgs !== 'string' || update.launchArgs.length > 2000) throw new Error('Launch arguments can be up to 2000 characters.');
    update = { ...update, launchArgs: update.launchArgs.replace(/\s+/g, ' ').trim() };
  }
  if (update.communityServerUrl !== undefined) {
    if (typeof update.communityServerUrl !== 'string' || update.communityServerUrl.length > 512) throw new Error('Enter a valid server address.');
    const address = update.communityServerUrl.trim();
    const parsed = address ? new URL(address) : undefined;
    if (parsed && (parsed.protocol !== 'https:' || parsed.username || parsed.password)) throw new Error('The server address must start with https://');
    update = { ...update, communityServerUrl: parsed?.origin ?? '' };
  }
  const version = update.version ?? state.settings.version;
  const loader = update.loader ?? state.settings.loader;
  if (update.instanceId !== undefined) {
    const profile = state.instanceProfiles.find((entry) => entry.id === update.instanceId && entry.version === version && entry.loader === loader);
    if (!profile && update.instanceId !== instanceProfileId(version, loader)) throw new Error('That instance profile is no longer available.');
  } else if (update.version !== undefined || update.loader !== undefined) {
    const currentProfile = state.instanceProfiles.find((entry) => entry.id === state.settings.instanceId && entry.version === version && entry.loader === loader);
    const matchingProfile = currentProfile ?? state.instanceProfiles.find((entry) => entry.version === version && entry.loader === loader);
    update = { ...update, instanceId: matchingProfile?.id ?? instanceProfileId(version, loader) };
  }
  state.settings = { ...state.settings, ...update };
  await saveState();
  return state.settings;
}

export async function renameSkin(id: string, name: string) {
  requireState();
  const skin = state.skins.find((entry) => entry.id === id);
  if (!skin) throw new Error('That saved skin is no longer available.');
  const trimmedName = name.trim();
  if (!trimmedName || trimmedName.length > 64) throw new Error('Skin names must contain 1 to 64 characters.');
  skin.name = trimmedName;
  skin.customName = true;
  await saveState();
  return getSkinLibrary();
}

function instancePlaytimeKey(version: string, loader: LauncherSettings['loader'], id = instanceProfileId(version, loader)) {
  return id === instanceProfileId(version, loader) ? `${loader}:${version}` : `instance:${id}`;
}

export function getInstancePlaytime(version: string, loader: LauncherSettings['loader'], id?: string) {
  requireState();
  const value = state.instancePlaytime[instancePlaytimeKey(version, loader, id)];
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0;
}

export const getInstanceLastPlayed = (version: string, loader: LauncherSettings['loader'], id?: string): number | undefined => requireState().instanceLastPlayed[instancePlaytimeKey(version, loader, id)];

export async function addInstancePlaytime(version: string, loader: LauncherSettings['loader'], elapsedMs: number, id?: string) {
  requireState();
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return;
  const key = instancePlaytimeKey(version, loader, id);
  state.instancePlaytime[key] = getInstancePlaytime(version, loader, id) + elapsedMs;
  state.instanceLastPlayed[key] = Date.now();
  await saveState();
}

export function getInstanceProfiles() {
  return requireState().instanceProfiles.map((profile) => ({ ...profile }));
}

export function getDiscordImageUploadToken() {
  requireState();
  const encryptedToken = state.encryptedDiscordImageUploadToken;
  if (!encryptedToken) return '';
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Windows secure storage is unavailable; the Discord image upload token cannot be opened safely.');
  try {
    return safeStorage.decryptString(Buffer.from(encryptedToken, 'base64'));
  } catch {
    throw new Error('The saved Discord image upload token could not be decrypted. Enter it again.');
  }
}

export function hasDiscordImageUploadToken() {
  return Boolean(requireState().encryptedDiscordImageUploadToken);
}

export async function saveDiscordImageUploadToken(value: string) {
  requireState();
  if (typeof value !== 'string' || value.length > 256) throw new Error('Invalid image upload token.');
  const token = value.trim();
  if (!token) {
    delete state.encryptedDiscordImageUploadToken;
    await saveState();
    return false;
  }
  if (!/^[A-Za-z0-9_-]{32,128}$/.test(token)) throw new Error('Enter the Cloudflare image upload token.');
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Windows secure storage is unavailable; the image upload token cannot be saved safely.');
  state.encryptedDiscordImageUploadToken = safeStorage.encryptString(token).toString('base64');
  await saveState();
  return true;
}

export async function setInstanceDiscordAvatarUrl(id: string, value: string | undefined) {
  requireState();
  const profile = state.instanceProfiles.find((entry) => entry.id === id);
  if (!profile) throw new Error('That instance profile is no longer available.');
  if (value !== undefined) {
    if (typeof value !== 'string' || value.length > 2048) throw new Error('Invalid Discord avatar URL.');
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Discord avatar URLs must use HTTPS.');
    profile.discordAvatarUrl = url.href;
  } else delete profile.discordAvatarUrl;
  await saveState();
}

export async function createInstanceProfile(version: string, loader: LauncherSettings['loader'], name: string) {
  requireState();
  const trimmedName = typeof name === 'string' ? name.trim() : '';
  if (!trimmedName || trimmedName.length > 40 || /[\u0000-\u001f]/.test(trimmedName)) throw new Error('Instance names must contain 1 to 40 printable characters.');
  const id = createInstanceProfileId(version, loader);
  const profile: InstanceProfile = { id, name: trimmedName, version, loader };
  state.instanceProfiles.push(profile);
  state.instanceProfilesInitialized = true;
  await saveState();
  return { ...profile };
}

export async function setInstanceFolder(id: string, folder: string) {
  requireState();
  const profile = state.instanceProfiles.find((entry) => entry.id === id);
  if (!profile) throw new Error('That instance profile is no longer available.');
  profile.folder = folder;
  await saveState();
}

export async function updateInstanceProfile(id: string, update: InstanceProfileUpdate) {
  requireState();
  if (!update || typeof update !== 'object') throw new Error('Invalid instance profile.');
  const profile = state.instanceProfiles.find((entry) => entry.id === id);
  if (!profile) throw new Error('That instance profile is no longer available.');
  const loader = update.loader ?? profile.loader;
  if (!['fabric', 'forge', 'neoforge'].includes(loader)) throw new Error('Invalid mod loader.');
  let name = profile.name;
  if (update.name !== undefined) {
    name = typeof update.name === 'string' ? update.name.trim() : '';
    if (!name || name.length > 40 || /[\u0000-\u001f]/.test(name)) throw new Error('Instance names must contain 1 to 40 printable characters.');
  }
  const avatarDataUrl = update.avatarDataUrl === undefined
    ? profile.avatarDataUrl
    : update.avatarDataUrl === null ? undefined : profileImageDataUrl(update.avatarDataUrl, 520, 520);
  const bannerDataUrl = update.bannerDataUrl === undefined
    ? profile.bannerDataUrl
    : update.bannerDataUrl === null ? undefined : profileImageDataUrl(update.bannerDataUrl, 1040, 360);
  profile.loader = loader;
  profile.name = name;
  if (avatarDataUrl === undefined) delete profile.avatarDataUrl;
  else profile.avatarDataUrl = avatarDataUrl;
  if (bannerDataUrl === undefined) delete profile.bannerDataUrl;
  else profile.bannerDataUrl = bannerDataUrl;
  await saveState();
  return { ...profile };
}

export async function removeInstanceProfile(id: string) {
  requireState();
  const profile = state.instanceProfiles.find((entry) => entry.id === id);
  if (!profile) throw new Error('That instance profile is no longer available.');
  state.instanceProfiles = state.instanceProfiles.filter((entry) => entry.id !== id);
  delete state.instancePlaytime[instancePlaytimeKey(profile.version, profile.loader, profile.id)];
  delete state.instanceLastPlayed[instancePlaytimeKey(profile.version, profile.loader, profile.id)];
  await saveState();
  return { ...profile };
}