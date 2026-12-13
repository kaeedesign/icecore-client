import { app, nativeImage, type BrowserWindow } from 'electron';
import { clipsPrepareGame } from './clips';
import { Launcher as EmlLauncher } from 'eml-lib';
import ArgumentManager from 'eml-lib/lib/launcher/argumentmanager.js';
import { joinServerArgs, pingServer, cleanAddress } from './servers';
import { diagnoseCrash, type CrashDiagnosis, type InstalledMod } from './crash-doctor';
import { backUpPlayedWorlds, rememberWorkingMods, restoreWorkingMods, workingChanges } from './time-machine';
import { enableShaderPack, setWallpaper, shaderReport, useFancyGraphics, type ShaderFix } from './extras';
import { finishFpsSession, fpsSessionFile, readFpsHistory, startFpsSession } from './fps-history';
import { inspectPackLink, installPackLink } from './modpack-link';
import { evaluateAchievements, recordEvent, type PlayerStats } from './achievements';
import { answerBisect, bisectStatus, isBisecting, startBisect, stopBisect, type Identity } from './bisect';
import { cleanShared, eraOf, isSharedKey, readShared, writeShared, type SharedOptions } from './shared-options';
import './legacy-fabric';
import './legacy-forge';
import { freeFolder, isFolderName, moveToProfiles, profilePath, removeOldLink } from './instance-folders';
import { getLegacyNeoForgeLoaders, legacyNeoForgeVersion } from './legacy-neoforge';
import { createHash, randomUUID } from 'node:crypto';
import { open as openZip, readAllEntries, readEntry } from '@xmcl/unzip';
import { constants } from 'node:fs';
import { realpath, copyFile, cp, lstat, mkdir, open, readFile, readlink, readdir, rename, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { delimiter, basename, dirname, extname, isAbsolute, join, resolve } from 'node:path';
import { renameScreenshotPlace, screenshotPlaces } from './screenshot-places';
import { existsSync } from 'node:fs';
import { addInstancePlaytime, applySkin as applySavedSkin, createInstanceProfile, discardLegacyClientConfig, getCurseForgeApiKey, getDiscordImageUploadToken, getInstanceLastPlayed, getInstancePlaytime, getInstanceProfiles, getLegacyClientConfig, getSelectedMinecraftCredential, getSettings, getSkinLibrary, importSkinBytes, instanceProfileId, removeInstanceProfile, renameSkin, savedCapes, setInstanceFolder, setInstanceDiscordAvatarUrl, updateInstanceProfile, updateSettings, updateSkin, type ClientConfig, type InstanceProfileUpdate, type LauncherSettings } from './state';
import { deleteDiscordInstanceImage, uploadDiscordInstanceImage } from './discord-images';
import { inspectModpack as inspectModpackArchive, prepareModpack, type ModpackPreview, type PackSource } from './modpack-import';
import { buildIcepack, type FindElsewhere, type IcepackResult } from './modpack-export';
import { MojangAPI } from './mojang-api';
import { boostFilePrefix, boostModIds, enableLegacyVbo, gcLogArgs, gcLogPath, markBoostFailed, memoryAdvice, performanceJvmArgs, preparePerformanceBoost, showIcecoreLoading } from './performance';
import { hasModernClient, prepareIcecoreFabricClient, prepareIcecoreForgeClient, prepareIcecoreModernClient, type IcecoreSkinLibrary } from './icecore-client';

/** What new players get as ready instances. */
export const requestedVersions = ['26.3', '26.2', '26.1.2', '1.21.11', '1.21.10', '1.21.8', '1.21.5', '1.21.4', '1.21.1', '1.20.6', '1.20.4', '1.20.1', '1.19.4', '1.19.2', '1.18.2', '1.17.1', '1.16.5', '1.12.2', '1.8.9', '1.7.10'];

export interface VersionChoice {
  id: string;
  minecraftAvailable: boolean;
  fabricAvailable: boolean;
  loaderName: 'Fabric' | 'Legacy Fabric';
  /** The game files are on this computer. */
  installed: boolean;
}

export interface ModFile {
  name: string;
  /** What the mod calls itself. */
  title?: string;
  size: number;
  projectId?: string;
  versionId?: string;
  projectTitle?: string;
  iconUrl?: string;
  iconDataUrl?: string;
  /** False when the jar is switched off (renamed to .jar.disabled); the game does not load it. */
  enabled: boolean;
  /** The mod's own id, and the version it writes in its file. */
  modId?: string;
  modVersion?: string;
}

/** Something about the mods that will probably stop the game, found before it starts. */
export interface ModProblem {
  kind: 'duplicate' | 'missing';
  /** For a duplicate: the mod id. For a missing mod: the id that is needed. */
  id: string;
  /** The files involved: the doubles, or the mods that need the missing one. */
  files: string[];
}

export interface ModrinthProject {
  projectId: string;
  slug: string;
  title: string;
  description: string;
  iconUrl?: string;
  downloads: number;
}

export interface ModrinthVersion {
  id: string;
  name: string;
  versionNumber: string;
  versionType: string;
  datePublished: string;
}

export interface LauncherInstance {
  id: string;
  name: string;
  version: string;
  loader: LauncherSettings['loader'];
  avatarDataUrl?: string;
  bannerDataUrl?: string;
  discordAvatarUrl?: string;
  minecraftAvailable: boolean;
  fabricAvailable: boolean;
  loaderName: VersionChoice['loaderName'];
  loaderAvailable: boolean;
  canChangeLoader: boolean;
  selected: boolean;
  mods: ModFile[];
  playtimeMs: number;
  lastPlayed?: number;
}

export type MarketplaceCategory = 'mod' | 'shader' | 'resourcepack' | 'datapack' | 'modpack';
export type MarketplaceLoader = LauncherSettings['loader'] | 'quilt';

export interface MarketplacePage {
  items: ModrinthProject[];
  total: number;
  page: number;
  pageSize: number;
}

function validateMarketplaceCategory(category: MarketplaceCategory) {
  if (!['mod', 'shader', 'resourcepack', 'datapack', 'modpack'].includes(category)) throw new Error('Invalid marketplace category.');
}

export type InstanceSection = 'mods' | 'shaders' | 'resourcepacks' | 'datapacks' | 'files' | 'logs' | 'worlds' | 'fps' | 'map';

export type { ModpackPreview } from './modpack-import';

export interface InstanceFileEntry {
  name: string;
  kind: 'FILE' | 'FOLDER';
  size: number;
  projectTitle?: string;
  iconUrl?: string;
  iconDataUrl?: string;
  fileName?: string;
  world?: string;
}

export interface InstanceDetails {
  version: string;
  section: InstanceSection;
  mods: ModFile[];
  entries: InstanceFileEntry[];
  logText?: string;
}

export interface GameScreenshot {
  id: string;
  instance: string;
  name: string;
  size: number;
  modifiedAt: number;
  /** Where it was taken: a server name (never its address) or Singleplayer, when the game logs tell. */
  place?: string;
}

const gameRoot = (settings = getSettings()) => resolve(settings.gameDirectory);
const screenshotExtensions = new Map([['.png', 'image/png'], ['.jpg', 'image/jpeg'], ['.jpeg', 'image/jpeg']]);

export async function applyClientSkin(mainWindow: BrowserWindow, image: Uint8Array, variant: 'classic' | 'slim') {
  const skins = await importSkinBytes(image, variant);
  const skin = skins.find((entry) => entry.selected);
  if (!skin) throw new Error('The edited skin could not be saved in the launcher.');
  return applySavedSkin(mainWindow, skin.id);
}

/** Saves an image to the skin library under a name; importSkinBytes selects the new skin, so that is the one to rename. */
async function importNamedSkin(image: Uint8Array, variant: 'classic' | 'slim', name: string) {
  const skins = await importSkinBytes(image, variant);
  const skin = skins.find((entry) => entry.selected);
  if (!skin) throw new Error('The skin could not be saved in the launcher.');
  return renameSkin(skin.id, name);
}

/** Copies another player's current skin into the library using Mojang's public profile API. */
async function importSkinFromUsername(username: string) {
  const lookup = await fetch(`https://api.mojang.com/users/profiles/minecraft/${encodeURIComponent(username)}`, { signal: AbortSignal.timeout(10000) });
  if (lookup.status === 204 || lookup.status === 404) throw new Error(`No Minecraft player is named ${username}.`);
  if (!lookup.ok) throw new Error(`Mojang player lookup failed (HTTP ${lookup.status}).`);
  const player = await lookup.json() as { id?: string; name?: string };
  if (!player.id) throw new Error(`No Minecraft player is named ${username}.`);
  const profileResponse = await fetch(`https://sessionserver.mojang.com/session/minecraft/profile/${player.id}`, { signal: AbortSignal.timeout(10000) });
  if (!profileResponse.ok) throw new Error(`Mojang profile lookup failed (HTTP ${profileResponse.status}).`);
  const profile = await profileResponse.json() as { properties?: Array<{ name?: string; value?: string }> };
  const encoded = profile.properties?.find((property) => property.name === 'textures')?.value;
  const textures = encoded ? JSON.parse(Buffer.from(encoded, 'base64').toString('utf8')) as { textures?: { SKIN?: { url?: string; metadata?: { model?: string } } } } : {};
  const skin = textures.textures?.SKIN;
  if (!skin?.url) throw new Error(`${player.name ?? username} is using a default skin.`);
  const skinUrl = new URL(skin.url);
  if (skinUrl.hostname !== 'textures.minecraft.net') throw new Error('Mojang returned an unexpected skin address.');
  skinUrl.protocol = 'https:';
  const download = await fetch(skinUrl, { signal: AbortSignal.timeout(15000) });
  if (!download.ok) throw new Error(`Skin download failed (HTTP ${download.status}).`);
  const image = new Uint8Array(await download.arrayBuffer());
  return importNamedSkin(image, skin.metadata?.model === 'slim' ? 'slim' : 'classic', player.name ?? username);
}

/** Every folder the game saves screenshots to: one per instance, plus the shared game directory. */
async function screenshotFolders() {
  const instances = join(app.getPath('userData'), 'instances');
  const names = new Map<string, string>();
  const own: { key: string; instance: string; directory: string }[] = [];
  for (const profile of getInstanceProfiles()) {
    try {
      const root = instanceRoot(profile.version, profile.loader, profile.id);
      // No folder of the old place can have a colon in its name.
      if (profile.folder) own.push({ key: `profiles:${profile.folder}`, instance: profile.name, directory: join(root, 'screenshots') });
      else names.set(basename(root), profile.name);
    } catch {
      // A damaged profile entry must not hide the other instances.
    }
  }
  const entries = await readdir(instances, { withFileTypes: true }).catch(() => []);
  return [
    { key: '', instance: '', directory: join(gameRoot(), 'screenshots') },
    ...own,
    ...entries.filter((entry) => entry.isDirectory()).map((entry) => ({
      key: entry.name,
      instance: names.get(entry.name) || entry.name,
      directory: join(instances, entry.name, 'screenshots'),
    })),
  ];
}

export async function listGameScreenshots(): Promise<GameScreenshot[]> {
  const lists = await Promise.all((await screenshotFolders()).map(async ({ key, instance, directory }) => {
    const entries = await readdir(directory, { withFileTypes: true }).catch(() => []);
    const shots: GameScreenshot[] = (await Promise.all(entries.filter((entry) => entry.isFile() && screenshotExtensions.has(extname(entry.name).toLowerCase())).map(async (entry) => {
      const info = await stat(join(directory, entry.name)).catch(() => undefined);
      return info ? [{ id: `${key}/${entry.name}`, name: entry.name, instance, size: info.size, modifiedAt: info.mtimeMs }] : [];
    }))).flat();
    if (!shots.length) return shots;
    // Instances log in their own folder; older sessions logged in the shared one.
    const root = dirname(directory);
    const logFolders = [...new Set([join(root, 'logs'), join(gameRoot(), 'logs')])];
    const places = await screenshotPlaces(root, logFolders, shots).catch(() => new Map<string, string>());
    return shots.map((shot) => (places.has(shot.name) ? { ...shot, place: places.get(shot.name) } : shot));
  }));
  return lists.flat().sort((first, second) => second.modifiedAt - first.modifiedAt);
}

/** Turns a gallery id ("instance folder/file name") into a path, but only inside a known screenshots folder. */
async function screenshotPath(id: string) {
  const separator = typeof id === 'string' ? id.indexOf('/') : -1;
  const name = separator < 0 ? '' : id.slice(separator + 1);
  if (!name || basename(name) !== name || name === '.' || name === '..') throw new Error('Invalid screenshot name.');
  if (!screenshotExtensions.has(extname(name).toLowerCase())) throw new Error('Unsupported screenshot format.');
  const folder = (await screenshotFolders()).find((candidate) => candidate.key === id.slice(0, separator));
  if (!folder) throw new Error('That instance is no longer available.');
  const path = join(folder.directory, name);
  const info = await lstat(path);
  if (!info.isFile() || info.size > 40 * 1024 * 1024) throw new Error('Screenshot is unavailable or too large.');
  return path;
}

/** Gives a screenshot another name in the same folder; the file type stays. Returns the new gallery id. */
export async function renameGameScreenshot(id: string, wanted: unknown) {
  const path = await screenshotPath(id);
  if (typeof wanted !== 'string') throw new Error('Invalid name.');
  const extension = extname(path);
  // Windows does not allow these characters, nor names ending in a dot or space.
  let name = wanted.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').trim().replace(/[. ]+$/, '');
  if (name.toLowerCase().endsWith(extension.toLowerCase())) name = name.slice(0, -extension.length).trim();
  if (!name || name.length > 100) throw new Error('Give a name of 1 to 100 characters.');
  if (/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(name)) throw new Error('Windows does not allow that name.');
  const target = join(dirname(path), `${name}${extension}`);
  if (target === path) return id;
  if (target.toLowerCase() !== path.toLowerCase() && await stat(target).then(() => true, () => false)) throw new Error('A screenshot with that name is already there.');
  await rename(path, target);
  await renameScreenshotPlace(dirname(dirname(path)), basename(path), `${name}${extension}`);
  return `${id.slice(0, id.indexOf('/'))}/${name}${extension}`;
}

/** Saves a drawn-on copy next to a screenshot as "<name> edited.png" (then " edited 2", ...); the original stays as it was. */
export async function saveEditedScreenshot(id: string, image: unknown) {
  const path = await screenshotPath(id);
  if (!(image instanceof Uint8Array) || image.byteLength < 24 || image.byteLength > 64 * 1024 * 1024) throw new Error('The edited picture is not valid.');
  const png = Buffer.from(image);
  if (!png.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) throw new Error('The edited picture is not a PNG.');
  const base = basename(path, extname(path)).replace(/ edited( \d+)?$/, '');
  for (let number = 1; number < 1000; number++) {
    const name = `${base} edited${number === 1 ? '' : ` ${number}`}.png`;
    try {
      await writeFile(join(dirname(path), name), png, { flag: 'wx' });
      return `${id.slice(0, id.indexOf('/'))}/${name}`;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    }
  }
  throw new Error('Too many edited copies of this screenshot.');
}

export async function readGameScreenshot(id: string): Promise<string> {
  const path = await screenshotPath(id);
  const image = await readFile(path);
  return `data:${screenshotExtensions.get(extname(path).toLowerCase())};base64,${image.toString('base64')}`;
}

/** Finds the gallery entry for a file the game reports. The game sees instances through junctions, so real paths are compared. */
export async function findGameScreenshot(path: string): Promise<{ id: string; path: string }> {
  const directory = await realpath(dirname(resolve(path)));
  for (const folder of await screenshotFolders()) {
    const real = await realpath(folder.directory).catch(() => undefined);
    if (real !== directory) continue;
    const id = `${folder.key}/${basename(path)}`;
    return { id, path: await screenshotPath(id) };
  }
  throw new Error('That screenshot is not in the launcher gallery.');
}

const fabricMetaUrl = 'https://meta.fabricmc.net';
const legacyFabricMetaUrl = 'https://meta.legacyfabric.net';
const legacyFabricVersions = new Set(['1.12.2', '1.8.9', '1.7.10']);
const instanceRoot = (version: string, loader = getSettings().loader, profileId?: string) => {
  const settings = getSettings();
  const id = profileId ?? (settings.version === version && settings.loader === loader ? settings.instanceId : undefined) ?? instanceProfileId(version, loader);
  const folder = getInstanceProfiles().find((profile) => profile.id === id)?.folder;
  return isFolderName(folder) ? profilePath(folder) : oldInstanceRoot(version, id);
};

/** Where instances were before they got their own named folders. */
const oldInstanceRoot = (version: string, id: string) => {
  const suffix = id.startsWith(`${version}-`) ? id.slice(version.length + 1) : '';
  const match = /^(fabric|forge|neoforge)(?:-([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}))?$/i.exec(suffix);
  if (!match) throw new Error('Invalid instance profile.');
  const directory = match[2] ? id : `${version.replace(/[^A-Za-z0-9._-]/g, '_')}${match[1] === 'fabric' ? '' : `-${match[1]}`}`;
  return join(app.getPath('userData'), 'instances', directory);
};

const takenFolders = () => getInstanceProfiles().flatMap((profile) => (profile.folder ? [profile.folder] : []));

/** Gives every instance a folder with its own name. One that is in use is moved the next time. */
export async function tidyInstanceFolders() {
  for (const profile of getInstanceProfiles()) {
    if (isFolderName(profile.folder)) continue;
    try {
      await setInstanceFolder(profile.id, await moveToProfiles(oldInstanceRoot(profile.version, profile.id), profile.name, takenFolders()));
    } catch (error) {
      console.warn(`Instance folder of ${profile.id}:`, error);
    }
  }
}

/** Splits the player's launch arguments at spaces; "quoted parts" stay together. Only Java options are kept. */
export function splitLaunchArgs(text: string) {
  const parts: string[] = [];
  let current = '';
  let quote = '';
  let started = false;
  for (const letter of text) {
    if (quote) {
      if (letter === quote) quote = '';
      else current += letter;
    } else if (letter === '"' || letter === "'") {
      quote = letter;
      started = true;
    } else if (/\s/.test(letter)) {
      if (started) parts.push(current);
      current = '';
      started = false;
    } else {
      current += letter;
      started = true;
    }
  }
  if (started) parts.push(current);
  return parts.filter((part) => part.startsWith('-') && part.length > 1);
}

function sanitizeProfileName(name: string) {
  const slug = name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
  if (!slug) throw new Error('The instance name cannot be used as a profile folder.');
  return slug;
}

const emlRootPath = () => {
  const appData = process.platform === 'win32'
    ? process.env.APPDATA ?? app.getPath('appData')
    : process.platform === 'darwin'
      ? join(process.env.HOME ?? app.getPath('home'), 'Library', 'Application Support')
      : process.env.HOME ?? app.getPath('home');
  return join(appData, process.platform === 'darwin' ? 'icecore' : '.icecore');
};

async function ensureDirectoryJunction(linkPath: string, targetPath: string) {
  const link = resolve(linkPath);
  const target = resolve(targetPath);
  if (link === target) return;
  await mkdir(dirname(link), { recursive: true });
  await mkdir(target, { recursive: true });
  try {
    const info = await lstat(link);
    if (!info.isSymbolicLink()) throw new Error(`EML storage path already exists and is not a junction: ${link}`);
    const currentTarget = resolve(dirname(link), await readlink(link));
    if (currentTarget === target) return;
    await rm(link);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  await symlink(target, link, process.platform === 'win32' ? 'junction' : 'dir');
}

export function getModsDirectory(version: string, loader: LauncherSettings['loader'], profileId?: string) {
  if (!requestedVersions.includes(version) || !['fabric', 'forge', 'neoforge'].includes(loader)) throw new Error('Invalid instance.');
  return join(instanceRoot(version, loader, profileId), 'mods');
}
/** v marks how the jar was read; older entries are read again so they get ids and needs. */
type ModLook = { size: number; modified: number; title?: string; iconDataUrl?: string; v?: number; fabric?: IdsAndNeeds; forge?: IdsAndNeeds; modVersion?: string };
const MOD_LOOK_VERSION = 3;
const modLookCache = new Map<string, ModLook>();
// Reading every jar again on each start cost seconds of CPU with a big modpack, so what was found is kept on disk.
const modLookFile = () => join(app.getPath('userData'), 'mod-looks.json');
let modLooksLoaded: Promise<void> | undefined;
let modLooksSave: ReturnType<typeof setTimeout> | undefined;
function loadModLooks() {
  modLooksLoaded ??= readFile(modLookFile(), 'utf8').then((text) => {
    const saved = JSON.parse(text) as Record<string, ModLook>;
    for (const [path, look] of Object.entries(saved)) {
      if (typeof look?.size === 'number' && typeof look.modified === 'number' && !modLookCache.has(path)) modLookCache.set(path, look);
    }
  }).catch(() => undefined);
  return modLooksLoaded;
}
function saveModLooksSoon() {
  clearTimeout(modLooksSave);
  modLooksSave = setTimeout(() => {
    // The newest 4000 are kept; mods that were deleted fall off the end over time.
    const kept = Object.fromEntries([...modLookCache].slice(-4000));
    void writeFile(modLookFile(), JSON.stringify(kept)).catch((error: unknown) => console.warn('Mod looks:', error));
  }, 2000);
}
/** At most this many jars are opened at once, so a large mods folder does not flood the disk and memory. */
async function eachLimited<T, R>(items: T[], limit: number, work: (item: T) => Promise<R>) {
  const results: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await work(items[index]);
    }
  }));
  return results;
}
const modMetadataWrites = new Map<string, Promise<void>>();
type ModrinthInstalledMetadata = { projectId?: string; versionId?: string; projectTitle?: string; iconUrl?: string };
type ModrinthInstallContext = { visited: Set<string>; installedDependencies: number };
let minecraftLaunchInProgress = false;

export const isMinecraftRunning = () => minecraftLaunchInProgress;

function clientConfigProperties(config: ClientConfig) {
  const values: Record<string, string> = {
    clientMenuEnabled: String(config.clientMenuEnabled),
    menuKey: config.menuKey,
    accentColor: config.accentColor,
    menuAnimation: String(config.menuAnimation),
    handPositionsEnabled: String(config.handPositionsEnabled),
    rightX: String(config.handPositions.rightX),
    rightY: String(config.handPositions.rightY),
    rightZ: String(config.handPositions.rightZ),
    leftX: String(config.handPositions.leftX),
    leftY: String(config.handPositions.leftY),
    leftZ: String(config.handPositions.leftZ),
    lyricsEnabled: String(config.lyricsEnabled),
    lyricsPath: config.lyricsPath.replace(/\\/g, '/'),
    lyricsHeightOffset: String(config.lyricsHeightOffset),
    lyricsScale: String(config.lyricsScale),
    musicHudEnabled: String(config.musicHud.enabled),
    musicHudHideWhenInactive: String(config.musicHud.hideWhenInactive),
    musicHudHideWhenPaused: String(config.musicHud.hideWhenPaused),
    musicHudPreset: config.musicHud.preset,
    musicHudAnchor: config.musicHud.anchor,
    musicHudX: String(config.musicHud.x),
    musicHudY: String(config.musicHud.y),
    musicHudScale: String(config.musicHud.scale),
    musicHudWidth: String(config.musicHud.width),
    musicHudOpacity: String(config.musicHud.opacity),
    musicHudShowArtwork: String(config.musicHud.showArtwork),
    musicHudShowAlbum: String(config.musicHud.showAlbum),
    musicHudShowProgress: String(config.musicHud.showProgress),
    musicHudShowTimes: String(config.musicHud.showTimes),
    musicHudShowControls: String(config.musicHud.showControls),
    lyricsHudEnabled: String(config.musicHud.lyricsEnabled),
    lyricsDisplayMode: config.musicHud.lyricsMode,
    lyricsHudScale: String(config.musicHud.lyricsScale),
    lyricsHudWidth: String(config.musicHud.lyricsWidth),
    lyricsHudOpacity: String(config.musicHud.lyricsOpacity),
    lyricsPreviousLines: String(config.musicHud.lyricsPreviousLines),
    lyricsUpcomingLines: String(config.musicHud.lyricsUpcomingLines),
    lyricsOffsetMs: String(config.musicHud.lyricsOffsetMs),
    lyricsColor: config.musicHud.lyricsColor,
    lyricsHighlightColor: config.musicHud.lyricsHighlightColor,
  };
  const escape = (value: string) => value
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/=/g, '\\=')
    .replace(/[\u0080-\uFFFF]/g, (character) => `\\u${character.charCodeAt(0).toString(16).padStart(4, '0')}`);
  return Object.entries(values).map(([key, value]) => `${key}=${escape(value)}`).join('\n') + '\n';
}

async function updateModMetadata(root: string, update: (metadata: Record<string, ModrinthInstalledMetadata>) => void) {
  const previous = modMetadataWrites.get(root) ?? Promise.resolve();
  const pending = previous.catch(() => undefined).then(async () => {
    const path = join(root, 'modrinth-projects.json');
    let metadata: Record<string, ModrinthInstalledMetadata> = {};
    try {
      metadata = JSON.parse(await readFile(path, 'utf8'));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
    update(metadata);
    await writeFile(path, JSON.stringify(metadata, null, 2), 'utf8');
  });
  modMetadataWrites.set(root, pending);
  try {
    await pending;
  } finally {
    if (modMetadataWrites.get(root) === pending) modMetadataWrites.delete(root);
  }
}

/** Pictures of mods can be large; the launcher only shows them small. */
function smallIcon(data: Buffer) {
  if (data[0] !== 0x89 || data[1] !== 0x50 || data[2] !== 0x4e || data[3] !== 0x47) return undefined;
  if (data.length <= 16 * 1024) return `data:image/png;base64,${data.toString('base64')}`;
  const image = nativeImage.createFromBuffer(data);
  if (image.isEmpty()) return undefined;
  const { width, height } = image.getSize();
  const scale = Math.min(1, 128 / Math.max(width, height));
  return (scale < 1 ? image.resize({ width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)), quality: 'good' }) : image).toDataURL();
}

/** A text value of the first [[mods]] part, or from the top of the file. */
function tomlValue(text: string, key: string) {
  const first = /^\s*\[\[mods\]\]\s*(?:#.*)?$([\s\S]*?)(?=^\s*\[|(?![\s\S]))/m.exec(text)?.[1] ?? '';
  const pattern = new RegExp(`^\\s*${key}\\s*=\\s*(?:"([^"\\n]*)"|'([^'\\n]*)')`, 'm');
  const found = pattern.exec(first) ?? pattern.exec(text);
  return (found?.[1] ?? found?.[2])?.trim() || undefined;
}

type IdsAndNeeds = { ids: string[]; needs: string[] };
type ModIdentity = { fabric: IdsAndNeeds; forge: IdsAndNeeds; version?: string };
/** Loaders, Java and the game itself are always there, so nobody has to install them. */
const alwaysThere = new Set(['minecraft', 'java', 'fabricloader', 'fabric-loader', 'quilt_loader', 'forge', 'neoforge', 'fml', 'javafml', 'lowcodefml', 'mixinextras']);

/**
 * The ids a jar brings (its own, the ones it provides and the ones of jars packed inside it) and the ids it needs, once
 * as Fabric reads it and once as Forge and NeoForge read it. Packed jars are read too, one level deep, because many mods
 * carry their libraries that way.
 */
async function modIdentity(zip: Awaited<ReturnType<typeof openZip>>, entries: Awaited<ReturnType<typeof readAllEntries>>, depth: number): Promise<ModIdentity> {
  const fabricIds = new Set<string>();
  const fabricNeeds = new Set<string>();
  const forgeIds = new Set<string>();
  const forgeNeeds = new Set<string>();
  let version: string | undefined;
  const read = async (name: string) => {
    const entry = entries.find((item) => item.fileName === name && item.uncompressedSize <= 512 * 1024);
    return entry ? (await readEntry(zip, entry)).toString('utf8').replace(/^\uFEFF/, '') : undefined;
  };
  const fabric = await read('fabric.mod.json').catch(() => undefined);
  if (fabric !== undefined) {
    try {
      // Some authors leave line breaks inside strings, which JSON does not allow.
      const data = JSON.parse(fabric.replace(/\r?\n/g, ' ')) as { id?: unknown; version?: unknown; provides?: unknown; depends?: unknown };
      if (typeof data.id === 'string') fabricIds.add(data.id);
      if (typeof data.version === 'string') version = data.version;
      if (Array.isArray(data.provides)) for (const id of data.provides) if (typeof id === 'string') fabricIds.add(id);
      if (data.depends && typeof data.depends === 'object') for (const id of Object.keys(data.depends)) fabricNeeds.add(id);
    } catch {
      // Unreadable: the jar is shown without checks.
    }
  }
  const toml = await read('META-INF/neoforge.mods.toml').catch(() => undefined) ?? await read('META-INF/mods.toml').catch(() => undefined);
  if (toml !== undefined) {
    for (const match of toml.matchAll(/^\s*\[\[mods\]\]([\s\S]*?)(?=^\s*\[|(?![\s\S]))/gm)) {
      const id = /^\s*modId\s*=\s*["']([^"']+)["']/m.exec(match[1])?.[1];
      if (id) forgeIds.add(id);
      const modVersion = /^\s*version\s*=\s*["']([^"']+)["']/m.exec(match[1])?.[1];
      if (modVersion && !modVersion.includes('$')) version ??= modVersion;
    }
    for (const match of toml.matchAll(/^\s*\[\[dependencies\.[^\]]+\]\]([\s\S]*?)(?=^\s*\[|(?![\s\S]))/gm)) {
      const id = /^\s*modId\s*=\s*["']([^"']+)["']/m.exec(match[1])?.[1];
      const required = /^\s*mandatory\s*=\s*true/m.test(match[1]) || /^\s*type\s*=\s*["']required["']/im.test(match[1]);
      // Only for this side or both; a server-only need does not stop the game.
      const side = /^\s*side\s*=\s*["'](\w+)["']/m.exec(match[1])?.[1]?.toUpperCase() ?? 'BOTH';
      if (id && required && side !== 'SERVER') forgeNeeds.add(id);
    }
  }
  if (depth === 0) {
    const packed = entries.filter((item) => /^META-INF\/(?:jars|jarjar)\/[^/]+\.jar$/i.test(item.fileName) && item.uncompressedSize <= 16 * 1024 * 1024).slice(0, 60);
    for (const entry of packed) {
      try {
        const inner = await openZip(await readEntry(zip, entry), { lazyEntries: true, autoClose: false });
        try {
          const found = await modIdentity(inner, await readAllEntries(inner), 1);
          for (const id of found.fabric.ids) fabricIds.add(id);
          for (const id of found.forge.ids) forgeIds.add(id);
        } finally {
          inner.close();
        }
      } catch {
        // A packed jar that cannot be read only means fewer checks.
      }
    }
  }
  const finish = (ids: Set<string>, needs: Set<string>) => ({ ids: [...ids], needs: [...needs].filter((id) => !ids.has(id) && !alwaysThere.has(id)) });
  return { fabric: finish(fabricIds, fabricNeeds), forge: finish(forgeIds, forgeNeeds), ...(version ? { version } : {}) };
}

/** What a mod calls itself, and its picture, as written in its own file. */
async function getModLook(path: string, fileSize: number, modified: number): Promise<ModLook> {
  await loadModLooks();
  const cached = modLookCache.get(path);
  if (cached?.size === fileSize && cached.modified === modified && cached.v === MOD_LOOK_VERSION) return cached;
  let title: string | undefined;
  let iconDataUrl: string | undefined;
  let found: ModIdentity = { fabric: { ids: [], needs: [] }, forge: { ids: [], needs: [] } };
  let zip: Awaited<ReturnType<typeof openZip>> | undefined;
  try {
    const opened = await openZip(path, { lazyEntries: true, autoClose: false });
    zip = opened;
    const entries = await readAllEntries(opened);
    const text = async (name: string) => {
      const entry = entries.find((item) => item.fileName === name && item.uncompressedSize <= 256 * 1024);
      return entry ? (await readEntry(opened, entry)).toString('utf8').replace(/^\uFEFF/, '') : undefined;
    };
    let iconPath: string | undefined;
    found = await modIdentity(opened, entries, 0);
    const toml = await text('META-INF/neoforge.mods.toml') ?? await text('META-INF/mods.toml');
    const fabric = toml === undefined ? await text('fabric.mod.json') : undefined;
    const old = toml === undefined && fabric === undefined ? await text('mcmod.info') : undefined;
    if (toml !== undefined) {
      title = tomlValue(toml, 'displayName');
      iconPath = tomlValue(toml, 'logoFile');
    } else if (fabric !== undefined) {
      const metadata = JSON.parse(fabric) as { name?: unknown; icon?: string | Record<string, string> };
      if (typeof metadata.name === 'string') title = metadata.name.trim() || undefined;
      const icon = metadata.icon;
      iconPath = typeof icon === 'string' ? icon : icon && typeof icon === 'object' ? Object.entries(icon).sort(([left], [right]) => Number(right) - Number(left))[0]?.[1] : undefined;
    } else if (old !== undefined) {
      const parsed = JSON.parse(old) as unknown;
      const list = Array.isArray(parsed) ? parsed : (parsed as { modList?: unknown }).modList;
      const mod = Array.isArray(list) ? list[0] as { name?: unknown; logoFile?: unknown } | undefined : undefined;
      if (typeof mod?.name === 'string') title = mod.name.trim() || undefined;
      if (typeof mod?.logoFile === 'string') iconPath = mod.logoFile;
    }
    // Some mods leave a placeholder there.
    if (title && (title.length > 80 || /[${}]/.test(title))) title = undefined;
    if (typeof iconPath === 'string') {
      const wanted = iconPath.replace(/^\/+/, '');
      const entry = entries.find((item) => item.fileName === wanted && item.uncompressedSize <= 2 * 1024 * 1024);
      if (entry) iconDataUrl = smallIcon(await readEntry(opened, entry));
    }
  } catch {
    // A broken or unusual jar is shown with its file name.
  } finally {
    zip?.close();
  }
  const look: ModLook = { size: fileSize, modified, title, iconDataUrl, v: MOD_LOOK_VERSION, fabric: found.fabric, forge: found.forge, ...(found.version ? { modVersion: found.version } : {}) };
  modLookCache.delete(path);
  modLookCache.set(path, look);
  saveModLooksSoon();
  return look;
}

async function getPackIcon(path: string, isDirectory: boolean) {
  let zip: Awaited<ReturnType<typeof openZip>> | undefined;
  try {
    let icon: Buffer | undefined;
    if (isDirectory) {
      const iconPath = join(path, 'pack.png');
      const info = await stat(iconPath);
      if (info.isFile() && info.size <= 1024 * 1024) icon = await readFile(iconPath);
    } else if (extname(path).toLowerCase() === '.zip') {
      zip = await openZip(path, { lazyEntries: true, autoClose: false });
      const entry = (await readAllEntries(zip)).find((item) => item.fileName === 'pack.png' && item.uncompressedSize <= 1024 * 1024);
      if (entry) icon = await readEntry(zip, entry);
    }
    if (icon && icon[0] === 0x89 && icon[1] === 0x50 && icon[2] === 0x4e && icon[3] === 0x47) {
      return `data:image/png;base64,${icon.toString('base64')}`;
    }
  } catch {
    return undefined;
  } finally {
    zip?.close();
  }
  return undefined;
}

async function readInstalledMetadata(root: string): Promise<Record<string, ModrinthInstalledMetadata>> {
  try {
    return JSON.parse(await readFile(join(root, 'modrinth-projects.json'), 'utf8'));
  } catch {
    return {};
  }
}

async function getFabricGameVersions(metaUrl: string) {
  const response = await fetch(`${metaUrl}/v2/versions/game`);
  if (!response.ok) throw new Error(`Fabric metadata request failed (${response.status}).`);
  const versions = await response.json() as Array<{ version: string }>;
  return new Set(versions.map((version) => version.version));
}

export const isVersionInstalled = (id: string) => existsSync(join(gameRoot(), 'versions', id, `${id}.jar`));

export async function getVersionChoices(): Promise<VersionChoice[]> {
  const [minecraft, fabric, legacyFabric] = await Promise.all([
    MojangAPI.getVersions(),
    getFabricGameVersions(fabricMetaUrl),
    getFabricGameVersions(legacyFabricMetaUrl),
  ]);
  return requestedVersions.map((id) => {
    const usesLegacyFabric = legacyFabricVersions.has(id);
    return {
      id,
      minecraftAvailable: minecraft.some((version) => version.id === id),
      fabricAvailable: (usesLegacyFabric ? legacyFabric : fabric).has(id),
      loaderName: usesLegacyFabric ? 'Legacy Fabric' : 'Fabric',
      installed: isVersionInstalled(id),
    };
  });
}

async function getEmlLoaderVersion(versionId: string, selectedLoader: LauncherSettings['loader']) {
  if (selectedLoader === 'fabric') {
    const metaUrl = legacyFabricVersions.has(versionId) ? legacyFabricMetaUrl : fabricMetaUrl;
    const response = await fetch(`${metaUrl}/v2/versions/loader/${encodeURIComponent(versionId)}`, {
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error(`Fabric loader request failed (${response.status}).`);
    const loaders = await response.json() as Array<{ loader: { version: string; stable: boolean } }>;
    const loader = loaders.find((item) => item.loader.stable) ?? loaders[0];
    if (!loader) throw new Error(`Fabric has no loader build for Minecraft ${versionId}.`);
    return loader.loader.version;
  }
  if (selectedLoader === 'forge') {
    const response = await fetch('https://files.minecraftforge.net/net/minecraftforge/forge/promotions_slim.json', {
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error(`Forge version request failed (${response.status}).`);
    const metadata = await response.json() as { promos: Record<string, string> };
    const build = metadata.promos[`${versionId}-recommended`] ?? metadata.promos[`${versionId}-latest`];
    if (!build) throw new Error(`Forge has no recommended or latest version for Minecraft ${versionId}.`);
    return `${versionId}-${build}${versionId === '1.8.9' ? '-1.8.9' : ''}`;
  }

  if (versionId === legacyNeoForgeVersion) {
    const [newest] = await getLegacyNeoForgeLoaders();
    if (!newest) throw new Error(`NeoForge has no loader build for Minecraft ${versionId}.`);
    return newest;
  }
  // Minecraft 1.21.1 uses NeoForge 21.1.x; Minecraft 26.3 uses NeoForge 26.3.0.x.
  const parts = versionId.match(/^(?:1\.)?(\d+)(?:\.(\d+))?(?:\.(\d+))?$/);
  if (!parts || Number(parts[1]) < 20) throw new Error(`NeoForge is not available for Minecraft ${versionId}.`);
  const response = await fetch('https://maven.neoforged.net/api/maven/versions/releases/net/neoforged/neoforge');
  if (!response.ok) throw new Error(`Could not load NeoForge versions (${response.status}).`);
  const metadata = await response.json() as { versions?: string[] };
  const prefix = versionId.startsWith('1.') ? `${parts[1]}.${parts[2] ?? '0'}.` : `${parts[1]}.${parts[2] ?? '0'}.${parts[3] ?? '0'}.`;
  const versions = (metadata.versions ?? []).filter((version) => version.startsWith(prefix) && /^\d+(?:\.\d+){2,3}$/.test(version));
  versions.sort((left, right) => {
    const leftParts = left.split('.').map(Number);
    const rightParts = right.split('.').map(Number);
    for (let index = 0; index < Math.max(leftParts.length, rightParts.length); index++) {
      const difference = (rightParts[index] ?? 0) - (leftParts[index] ?? 0);
      if (difference) return difference;
    }
    return 0;
  });
  if (!versions[0]) throw new Error(`NeoForge has no loader build for Minecraft ${versionId}.`);
  return versions[0];
}

export function launchSelectedVersion(
  mainWindow: BrowserWindow,
  onProgress: (message: string) => void,
  onExit: (code: number | null) => void,
  onError: (message: string) => void = () => undefined,
  onPlaytime: (version: string, loader: LauncherSettings['loader'], instanceId: string, elapsedMs: number) => void = () => undefined,
  onGameStart: (version: string, loader: LauncherSettings['loader']) => void = () => undefined,
  onAdvice: (message: string) => void = () => undefined,
): Promise<{ pid?: number }> {
  if (minecraftLaunchInProgress) throw new Error('Minecraft is already launching or running.');
  minecraftLaunchInProgress = true;
  return launchWithEml(mainWindow, onProgress, onExit, onError, onPlaytime, onGameStart, onAdvice).catch((error: unknown) => {
    minecraftLaunchInProgress = false;
    throw error;
  });
}

async function launchWithEml(
  mainWindow: BrowserWindow,
  onProgress: (message: string) => void,
  onExit: (code: number | null) => void,
  onError: (message: string) => void,
  onPlaytime: (version: string, loader: LauncherSettings['loader'], instanceId: string, elapsedMs: number) => void,
  onGameStart: (version: string, loader: LauncherSettings['loader']) => void,
  onAdvice: (message: string) => void,
): Promise<{ pid?: number }> {
  const settings = getSettings();
  const credential = await getSelectedMinecraftCredential(mainWindow);
  await MojangAPI.getVersionMetadata(settings.version);
  const loaderVersion = await getEmlLoaderVersion(settings.version, settings.loader);
  const root = emlRootPath();
  const legacyFabricClient = settings.loader === 'fabric' && legacyFabricVersions.has(settings.version);
  const legacyForgeClient = settings.loader === 'forge' && settings.version === '1.8.9';
  const modernClient = !legacyFabricClient && !legacyForgeClient && hasModernClient(settings.loader, settings.version);
  const supportsClientConfig = modernClient || legacyFabricClient || legacyForgeClient;
  const clientConfigPath = supportsClientConfig
    ? join(instanceRoot(settings.version, settings.loader, settings.instanceId), 'config', 'icecore-client.properties')
    : undefined;
  if (clientConfigPath) {
    const config = getLegacyClientConfig(settings.version, settings.loader, settings.instanceId);
    await mkdir(dirname(clientConfigPath), { recursive: true });
    try {
      await writeFile(clientConfigPath, clientConfigProperties(config), { encoding: 'utf8', flag: 'wx' });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    }
    await discardLegacyClientConfig(settings.version, settings.loader, settings.instanceId);
  }
  const skinLibrary: IcecoreSkinLibrary = {
    list: getSkinLibrary,
    apply: (id) => applySavedSkin(mainWindow, id),
    importImage: (image, variant, name) => importNamedSkin(image, variant, name),
    importUsername: importSkinFromUsername,
    capes: savedCapes,
    update: async (id, variant, capeId) => {
      const library = await updateSkin(id, variant, capeId);
      if (library.find((skin) => skin.id === id)?.selected) await applySavedSkin(mainWindow, id);
    },
  };
  const icecoreClient = legacyForgeClient
    ? await prepareIcecoreForgeClient(loaderVersion, (image, variant) => applyClientSkin(mainWindow, image, variant))
    : legacyFabricClient
      ? await prepareIcecoreFabricClient(settings.version, loaderVersion, join(instanceRoot(settings.version, settings.loader, settings.instanceId), 'mods'), skinLibrary)
      : undefined;
  // Modern Fabric and NeoForge only need the bridge; for modern Forge it also serves the loader manifest that carries the client.
  const icecoreBridge = modernClient && clientConfigPath
    ? await prepareIcecoreModernClient(settings.loader, settings.version, loaderVersion, join(instanceRoot(settings.version, settings.loader, settings.instanceId), 'mods'), clientConfigPath, skinLibrary)
    : undefined;
  const icecoreComponentUrl = icecoreClient?.url ?? icecoreBridge?.url;
  const instanceDirectory = instanceRoot(settings.version, settings.loader, settings.instanceId);
  const boost = await preparePerformanceBoost(settings.version, settings.loader, join(instanceDirectory, 'mods'), onProgress);
  if (settings.version === '1.8.9') await enableLegacyVbo(instanceDirectory);
  // Only looks: the game must start even when this fails.
  await showIcecoreLoading(instanceDirectory, settings.version, settings.loader).catch((error: unknown) => console.warn('Loading screen:', error));
  const memoryMb = settings.memory * 1024;
  const gcLog = gcLogPath(instanceDirectory);
  // Each session starts a new log, so the advice afterwards is about this session only.
  await mkdir(dirname(gcLog), { recursive: true });
  await rm(gcLog, { force: true }).catch(() => undefined);
  const icecoreJvmArgs = [
    ...performanceJvmArgs(memoryMb, settings.version, settings.launchArgs ?? ''),
    ...gcLogArgs(settings.version, gcLog),
    // The player's own arguments come after ours, so Java uses theirs when both set the same thing.
    ...splitLaunchArgs(settings.launchArgs ?? ''),
    ...(icecoreClient?.jvmArgs ?? []),
    ...(icecoreBridge?.jvmArgs ?? []),
  ];
  if (boost.fabricMods.length) {
    // Fabric Loader reads one list, so the performance mods join the built-in client in it.
    const index = icecoreJvmArgs.findIndex((argument) => argument.startsWith('-Dfabric.addMods='));
    const list = boost.fabricMods.join(delimiter);
    if (index >= 0) icecoreJvmArgs[index] += delimiter + list;
    else icecoreJvmArgs.push(`-Dfabric.addMods=${list}`);
  }
  if (clientConfigPath && !icecoreJvmArgs.some((argument) => argument.startsWith('-Dicecore.config='))) icecoreJvmArgs.push(`-Dicecore.config=${clientConfigPath}`);
  // The ICECORE client writes the session's frame rate here; it becomes the instance's FPS history.
  await startFpsSession(instanceDirectory);
  icecoreJvmArgs.push(`-Dicecore.fpsFile=${fpsSessionFile(instanceDirectory)}`);
  const closeIcecore = () => {
    icecoreClient?.close();
    icecoreBridge?.close();
  };
  const profileSlug = sanitizeProfileName(settings.instanceId ?? instanceProfileId(settings.version, settings.loader));
  await ensureDirectoryJunction(root, gameRoot(settings));
  await ensureDirectoryJunction(join(root, profileSlug), instanceRoot(settings.version, settings.loader, settings.instanceId));
  const launcher = new EmlLauncher({
    ...(icecoreComponentUrl ? { url: icecoreComponentUrl } : {}),
    root: 'icecore',
    account: credential.account,
    storage: 'shared',
    cleaning: { enabled: false },
    profile: {
      slug: profileSlug,
      ...(!icecoreComponentUrl ? { minecraft: {
        version: settings.version,
        loader: {
          loader: settings.loader,
          version: loaderVersion,
          ...(settings.loader === 'fabric' && legacyFabricVersions.has(settings.version)
            ? { manifestUrl: `${legacyFabricMetaUrl}/v2/versions/loader/${encodeURIComponent(settings.version)}/${encodeURIComponent(loaderVersion)}/profile/json` }
            : {}),
        },
      } } : {}),
    },
    java: settings.javaPath
      ? { install: 'manual', absolutePath: settings.javaPath, args: icecoreJvmArgs }
      : { install: 'auto', args: icecoreJvmArgs },
    // The whole heap from the start: a heap that grows and shrinks while playing causes hitches. eml-lib only takes a
    // maximum above the minimum, hence the small gap.
    memory: { min: memoryMb - 16, max: memoryMb },
    window: {},
  });
  let launchPhaseReached = false;
  let startedAt = 0;
  let lastPlaytimeCheckpoint: number | undefined;
  let playtimeTimer: ReturnType<typeof setInterval> | undefined;
  const checkpointPlaytime = async () => {
    if (lastPlaytimeCheckpoint === undefined) return;
    const now = Date.now();
    const elapsed = Math.max(0, now - lastPlaytimeCheckpoint);
    lastPlaytimeCheckpoint = now;
    await addInstancePlaytime(settings.version, settings.loader, elapsed, settings.instanceId);
    onPlaytime(settings.version, settings.loader, settings.instanceId ?? instanceProfileId(settings.version, settings.loader), getInstancePlaytime(settings.version, settings.loader, settings.instanceId));
  };
  const finishPlaytime = async () => {
    if (playtimeTimer) clearInterval(playtimeTimer);
    await checkpointPlaytime();
    lastPlaytimeCheckpoint = undefined;
  };
  let resolveStarted: () => void = () => undefined;
  let rejectStarted: (error: Error) => void = () => undefined;
  const started = new Promise<void>((resolve, reject) => {
    resolveStarted = resolve;
    rejectStarted = reject;
  });
  launcher.on('launch_compute_download', () => onProgress('Checking Minecraft files'));
  launcher.on('launch_download', ({ total }) => onProgress(`Downloading ${total.amount} files`));
  launcher.on('launch_install_loader', ({ loader }) => onProgress(`Installing ${loader.loader} ${loader.version}`));
  launcher.on('launch_check_java', () => onProgress('Checking Java'));
  launcher.on('java_info', ({ version, arch }) => onProgress(`Using Java ${version} (${arch})`));
  launcher.on('launch_launch', () => {
    launchPhaseReached = true;
    startedAt = Date.now();
    onGameStart(settings.version, settings.loader);
    lastPlaytimeCheckpoint = Date.now();
    playtimeTimer = setInterval(() => { void checkpointPlaytime().catch((error: unknown) => onError(`Could not save playtime: ${String(error)}`)); }, 15000);
    playtimeTimer.unref();
    onProgress('Starting Minecraft');
    resolveStarted();
  });
  launcher.on('launch_close', (code) => {
    minecraftLaunchInProgress = false;
    closeIcecore();
    if (code && boost.count && startedAt && Date.now() - startedAt < 180000) {
      void markBoostFailed(boost.signature).catch((error: unknown) => console.warn('Could not save the failed boost:', error));
    }
    void finishPlaytime().catch((error: unknown) => onError(`Could not save playtime: ${String(error)}`)).finally(() => onExit(code));
    // Worlds played in this session are copied, so a broken or griefed world can be put back later.
    const worldsCopied = backUpPlayedWorlds(instanceDirectory, launchedAt).catch((error: unknown) => {
      console.warn('World backups:', error);
      return [] as string[];
    });
    void rememberSharedOptions(instanceDirectory, settings.version).catch((error: unknown) => console.warn('Shared settings:', error));
    const fpsSaved = startedAt ? finishFpsSession(instanceDirectory, Date.now() - startedAt, isBuiltInClientFile).catch((error: unknown) => {
      console.warn('FPS history:', error);
      return undefined;
    }) : Promise.resolve(undefined);
    // After a normal session the player gets a short recap: time played, worlds saved, screenshots taken.
    // A test round of the broken mod search: the player is asked what happened, nothing else is concluded from it.
    if (bisecting && bisectHandler) bisectHandler({ version: settings.version, loader: settings.loader, instanceId: settings.instanceId ?? '', code: code ?? 0, playedMs: startedAt ? Date.now() - startedAt : 0 });
    if (!bisecting && !code && startedAt && recapHandler) {
      const handler = recapHandler;
      const playedMs = Date.now() - startedAt;
      void Promise.all([worldsCopied, readdir(join(instanceDirectory, 'screenshots'), { withFileTypes: true }).catch(() => []), fpsSaved])
        .then(async ([worlds, entries, fps]) => {
          const shots: Array<{ name: string; time: number }> = [];
          for (const entry of entries) {
            if (!entry.isFile() || !screenshotExtensions.has(extname(entry.name).toLowerCase())) continue;
            const time = (await stat(join(instanceDirectory, 'screenshots', entry.name)).catch(() => undefined))?.mtimeMs ?? 0;
            if (time >= launchedAt) shots.push({ name: entry.name, time });
          }
          if (playedMs < 60000 && !shots.length) return;
          handler({ version: settings.version, loader: settings.loader, ...(settings.instanceId ? { instanceId: settings.instanceId } : {}), playedMs, worlds, screenshots: shots.length, ...(fps ? { fps: fps.avg } : {}) });
        })
        .catch((error: unknown) => console.warn('Session recap:', error));
    }
    // A session that ended normally after a while proves these mods work together.
    if (!bisecting && !code && startedAt && Date.now() - startedAt > 120000) void rememberWorkingMods(instanceDirectory, isBuiltInClientFile).catch((error: unknown) => console.warn('Working mods:', error));
    // A normal close is code 0; anything else is looked into, so the player hears why and what to do.
    if (!bisecting && code && crashHandler) {
      const handler = crashHandler;
      void modsForCrash(settings.version, settings.loader, settings.instanceId, [...boost.fabricMods, ...(icecoreClient?.jvmArgs ?? []).flatMap((argument) => argument.startsWith('-Dfabric.addMods=') ? argument.slice('-Dfabric.addMods='.length).split(delimiter) : [])])
        .then((mods) => diagnoseCrash(instanceDirectory, launchedAt, mods, settings.memory))
        .then(async (diagnosis) => {
          if (!diagnosis) return;
          const since = await workingChanges(instanceDirectory, isBuiltInClientFile).catch(() => null);
          const changed = since && (since.added.length || since.switchedOff.length) ? { sinceWorking: { added: since.added.length, switchedOff: since.switchedOff.length, time: since.time } } : {};
          handler({ ...diagnosis, ...changed, version: settings.version, loader: settings.loader, ...(settings.instanceId ? { instanceId: settings.instanceId } : {}) });
        })
        .catch((error: unknown) => console.warn('Crash check:', error));
    }
    // Only after a real session: a crash at startup says nothing about memory.
    if (startedAt && Date.now() - startedAt > 300000) void memoryAdvice(gcLog, settings.memory).then((advice) => { if (advice) onAdvice(advice); }).catch(() => undefined);
    if (!launchPhaseReached) rejectStarted(new Error('Minecraft exited before launch began.'));
  });
  const server = nextServer;
  nextServer = undefined;
  // Same settings everywhere: the player's controls, sound and language come along into this instance.
  await applySharedOptions(instanceDirectory, settings.version).catch((error: unknown) => console.warn('Shared settings:', error));
  // Fullscreen that clips can record: borderless instead of taking the screen over.
  await clipsPrepareGame(instanceDirectory, settings.version, settings.loader).catch((error: unknown) => console.warn('Clips fullscreen:', error));
  const bisecting = await isBisecting(instanceDirectory).catch(() => false);
  const launchedAt = Date.now();
  extraGameArgs = server ? await joinServerArgs(settings.version, server) : [];
  void launcher.launch().catch((error: unknown) => {
    closeIcecore();
    const message = error instanceof Error ? error.message : String(error);
    if (!launchPhaseReached) rejectStarted(new Error(`Could not start Minecraft: ${message}`));
    else {
      minecraftLaunchInProgress = false;
      void finishPlaytime().catch((saveError: unknown) => onError(`Could not save playtime: ${String(saveError)}`));
      onError(`Could not start Minecraft: ${message}`);
    }
  });
  await started;
  return {};
}

/** The ICECORE client ships with the launcher and is never shown in, or removable from, an instance's mod list. */
function isBuiltInClientFile(name: string) {
  return name.startsWith(boostFilePrefix) || /^icecore-client-.*\.jar$/i.test(name);
}

// eml-lib has no option for extra game arguments, so they are added where it builds them.
let extraGameArgs: string[] = [];
// The method is private in its types, but a normal method at run time.
const argumentBuilder = ArgumentManager.prototype as unknown as { getMinecraftArgs(this: unknown): string[] };
const minecraftArgs = argumentBuilder.getMinecraftArgs;
argumentBuilder.getMinecraftArgs = function (this: unknown) {
  const list = minecraftArgs.call(this);
  return extraGameArgs.length ? [...list, ...extraGameArgs] : list;
};

// eml-lib starts Java in the shared root folder, so every instance wrote its log (and some mods their files) to the same
// place, and the Logs tab and crash help never saw them. The game now starts in its own instance folder; the log setup
// file, the only relative path in the arguments, is made absolute so it is still found.
type RunnableLauncher = { config: { root: string }; run(this: RunnableLauncher, java: string, args: string[]): Promise<unknown> };
const runner = EmlLauncher.prototype as unknown as RunnableLauncher;
const runJava = runner.run;
runner.run = function (this: RunnableLauncher, java: string, args: string[]) {
  const root = this.config.root;
  const gameDir = args[args.indexOf('--gameDir') + 1];
  if (!args.includes('--gameDir') || !gameDir || !isAbsolute(gameDir)) return runJava.call(this, java, args);
  const fixed = args.map((arg) => {
    const match = /^-Dlog4j\.configurationFile=(.+)$/.exec(arg);
    return match && !isAbsolute(match[1]) ? `-Dlog4j.configurationFile=${join(root, match[1])}` : arg;
  });
  // spawn runs synchronously inside run, so the root is back before anything else reads it.
  this.config.root = gameDir;
  try {
    return runJava.call(this, java, fixed);
  } finally {
    this.config.root = root;
  }
};
let nextServer: string | undefined;

export type CrashNotice = CrashDiagnosis & { version: string; loader: LauncherSettings['loader']; instanceId?: string; sinceWorking?: { added: number; switchedOff: number; time: number } };

/** Mods changed since the instance last ran well. */
export function modsSinceWorking(version: string, loader: LauncherSettings['loader'], profileId?: string) {
  return workingChanges(getInstanceFolder(version, loader, profileId), isBuiltInClientFile);
}

/** Back to the mods the instance last ran well with. */
export async function restoreLastWorkingMods(version: string, loader: LauncherSettings['loader'], profileId?: string) {
  if (isMinecraftRunning()) throw new Error('Close Minecraft first, then switch mods.');
  return restoreWorkingMods(getInstanceFolder(version, loader, profileId), isBuiltInClientFile);
}
let crashHandler: ((notice: CrashNotice) => void) | undefined;

export type SessionRecap = { version: string; loader: LauncherSettings['loader']; instanceId?: string; playedMs: number; worlds: string[]; screenshots: number; fps?: number };

const sharedFile = () => join(app.getPath('userData'), 'shared-options.json');

export async function getSharedOptions(): Promise<SharedOptions> {
  return cleanShared(JSON.parse(await readFile(sharedFile(), 'utf8').catch(() => '{}')));
}

async function storeSharedOptions(options: SharedOptions) {
  await writeFile(`${sharedFile()}.part`, JSON.stringify(options));
  await rename(`${sharedFile()}.part`, sharedFile());
}

export async function setSharedOptions(change: { enabled?: unknown; groups?: unknown }) {
  const current = await getSharedOptions();
  const next = cleanShared({ ...current, ...(typeof change.enabled === 'boolean' ? { enabled: change.enabled } : {}), ...(Array.isArray(change.groups) ? { groups: change.groups } : {}) });
  await storeSharedOptions(next);
  return next;
}

async function applySharedOptions(folder: string, version: string) {
  const options = await getSharedOptions();
  const values = options.eras[eraOf(version)];
  if (!options.enabled || !values) return;
  const chosen = Object.fromEntries(Object.entries(values).filter(([key]) => isSharedKey(key, options.groups)));
  if (Object.keys(chosen).length) await writeShared(folder, chosen);
}

async function rememberSharedOptions(folder: string, version: string) {
  const options = await getSharedOptions();
  if (!options.enabled) return;
  const values = await readShared(folder, options.groups);
  if (!Object.keys(values).length) return;
  const era = eraOf(version);
  options.eras[era] = { ...options.eras[era], ...values };
  options.updated = Date.now();
  await storeSharedOptions(options);
}

/** Takes the settings from one instance and puts them in every other instance of the same era now. */
export async function copySharedOptions(version: string, loader: LauncherSettings['loader'], profileId?: string) {
  if (isMinecraftRunning()) throw new Error('Close Minecraft first: it writes its settings when it closes.');
  const options = await getSharedOptions();
  const values = await readShared(getInstanceFolder(version, loader, profileId), options.groups);
  if (!Object.keys(values).length) throw new Error('This instance has no settings yet. Start it once, set things up, then copy.');
  const era = eraOf(version);
  options.eras[era] = { ...options.eras[era], ...values };
  options.enabled = true;
  options.updated = Date.now();
  await storeSharedOptions(options);
  let instances = 0;
  for (const profile of getInstanceProfiles()) {
    if (eraOf(profile.version) !== era) continue;
    try {
      if (await writeShared(instanceRoot(profile.version, profile.loader, profile.id), values)) instances++;
    } catch (error) {
      console.warn('Shared settings for', profile.name, error);
    }
  }
  return { instances, settings: Object.keys(values).length };
}

export type ServerModCheck = { modded: false } | { modded: true; loader: 'forge' | 'neoforge' | 'unknown'; listed: boolean; loaderMismatch: boolean; missing: string[] };

const loaderIds = new Set(['minecraft', 'forge', 'neoforge', 'fml', 'mcp', 'java', 'fabricloader']);

/** Before joining: the mods a modded server needs on the client that this instance does not have. */
export async function checkServerMods(address: string, version: string, loader: LauncherSettings['loader'], profileId?: string): Promise<ServerModCheck> {
  const status = await pingServer(cleanAddress(address), 5000);
  if (!status.online || !status.modded) return { modded: false };
  const server = status.modded;
  const mods = await listModsForVersion(version, loader, profileId);
  const directory = join(instanceRoot(version, loader, profileId), 'mods');
  const have = new Set<string>(boostModIds(version, loader));
  for (const mod of mods.filter((entry) => entry.enabled)) for (const id of lastModIdentities.get(join(directory, mod.name))?.ids ?? []) have.add(id.toLowerCase());
  const missing = server.mods.filter((mod) => !mod.serverOnly && !loaderIds.has(mod.id.toLowerCase()) && !have.has(mod.id.toLowerCase())).map((mod) => mod.id);
  return { modded: true, loader: server.loader, listed: server.listed, loaderMismatch: loader === 'fabric', missing: [...new Set(missing)] };
}

export type BisectRound = { version: string; loader: LauncherSettings['loader']; instanceId: string; code: number; playedMs: number };
let bisectHandler: ((round: BisectRound) => void) | undefined;
export function setBisectHandler(handler: (round: BisectRound) => void) {
  bisectHandler = handler;
}

/** Everything the search needs: the files, what each mod is and needs, and what is always there. */
async function bisectInputs(version: string, loader: LauncherSettings['loader'], profileId?: string) {
  if (isMinecraftRunning()) throw new Error('Close Minecraft first.');
  const mods = await listModsForVersion(version, loader, profileId);
  const folder = instanceRoot(version, loader, profileId);
  const identities = new Map<string, Identity>(mods.map((mod) => [modJarName(mod.name) ?? mod.name, lastModIdentities.get(join(folder, 'mods', mod.name)) ?? { ids: [], needs: [] }]));
  const always = new Set([...alwaysThere, ...boostModIds(version, loader)]);
  return { folder, files: mods.map((mod) => mod.name), identities, always };
}

export function bisectState(version: string, loader: LauncherSettings['loader'], profileId?: string) {
  return bisectStatus(getInstanceFolder(version, loader, profileId));
}

export async function bisectStart(version: string, loader: LauncherSettings['loader'], profileId?: string) {
  const input = await bisectInputs(version, loader, profileId);
  return startBisect(input.folder, input.files, input.identities, input.always, isBuiltInClientFile);
}

export async function bisectAnswer(version: string, loader: LauncherSettings['loader'], profileId: string | undefined, broken: boolean) {
  const input = await bisectInputs(version, loader, profileId);
  return answerBisect(input.folder, broken === true, input.files, input.identities, input.always);
}

export async function bisectStop(version: string, loader: LauncherSettings['loader'], profileId: string | undefined, switchOff: string[]) {
  const input = await bisectInputs(version, loader, profileId);
  await stopBisect(input.folder, input.files, Array.isArray(switchOff) ? switchOff.filter((name) => typeof name === 'string') : []);
}

/** A modpack from a Modrinth or CurseForge link, straight into a new instance. */
export function inspectModpackLink(text: string) {
  return inspectPackLink(text, requestedVersions, getCurseForgeApiKey());
}

export function installModpackLink(text: string, nameOverride?: string) {
  return installPackLink(text, requestedVersions, getCurseForgeApiKey(), (path, name) => importModpack(path, nameOverride?.trim() || name));
}

/** The numbers on the player card, counted over every instance. */
export async function playerStats(): Promise<PlayerStats> {
  const stats: PlayerStats = { playtimeMs: 0, instances: 0, mods: 0, mostMods: 0, worlds: 0, screenshots: 0, bestFps: 0, sharedSettings: false, memberSince: Date.now() };
  const born = async (path: string) => {
    const info = await stat(path).catch(() => undefined);
    const time = info ? info.birthtimeMs || info.mtimeMs : 0;
    if (time > 0) stats.memberSince = Math.min(stats.memberSince, time);
  };
  await born(app.getPath('userData'));
  for (const profile of getInstanceProfiles()) {
    stats.instances++;
    const playtimeMs = getInstancePlaytime(profile.version, profile.loader, profile.id) ?? 0;
    stats.playtimeMs += playtimeMs;
    if (playtimeMs > (stats.favorite?.playtimeMs ?? 0)) stats.favorite = { name: profile.name, playtimeMs };
    let folder: string;
    try {
      folder = instanceRoot(profile.version, profile.loader, profile.id);
    } catch {
      continue;
    }
    const mods = (await readdir(join(folder, 'mods')).catch(() => [] as string[])).filter((name) => name.toLowerCase().endsWith('.jar') && !isBuiltInClientFile(name)).length;
    stats.mods += mods;
    stats.mostMods = Math.max(stats.mostMods, mods);
    await born(folder);
    stats.worlds += (await readdir(join(folder, 'saves'), { withFileTypes: true }).catch(() => [])).filter((entry) => entry.isDirectory()).length;
    const history = await readFpsHistory(folder).catch(() => undefined);
    for (const session of history?.sessions ?? []) stats.bestFps = Math.max(stats.bestFps, session.avg);
  }
  stats.screenshots = (await listGameScreenshots().catch(() => [])).length;
  stats.sharedSettings = (await getSharedOptions()).enabled;
  return stats;
}

export async function playerProfile() {
  const stats = await playerStats();
  return { stats, ...await evaluateAchievements(stats) };
}

export async function achievementHappened(event: string) {
  await recordEvent(event);
  return (await evaluateAchievements(await playerStats())).fresh;
}

export function fpsHistory(version: string, loader: LauncherSettings['loader'], profileId?: string) {
  return readFpsHistory(getInstanceFolder(version, loader, profileId));
}
let recapHandler: ((recap: SessionRecap) => void) | undefined;
export function setRecapHandler(handler: (recap: SessionRecap) => void) {
  recapHandler = handler;
}

/** Why shaders may not start in this instance, with fixes. */
export function shaderDoctor(version: string, loader: LauncherSettings['loader'], profileId?: string) {
  return shaderReport(getInstanceFolder(version, loader, profileId), version, loader, boostModIds(version, loader));
}

export async function fixShaders(version: string, loader: LauncherSettings['loader'], profileId: string | undefined, fix: ShaderFix) {
  if (isMinecraftRunning()) throw new Error('Close Minecraft first: the game writes these settings when it closes.');
  const folder = getInstanceFolder(version, loader, profileId);
  if (fix?.kind === 'fancy') await useFancyGraphics(folder);
  else if (fix?.kind === 'enable' && typeof fix.pack === 'string') await enableShaderPack(folder, fix.pack);
  else throw new Error('Unknown fix.');
}

/** Mods that are switched on and need this one: removing it would stop them. Mods another file also provides are not counted. */
export async function modsNeeding(name: string, version: string, loader: LauncherSettings['loader'], profileId?: string) {
  if (typeof name !== 'string' || basename(name) !== name) return [];
  const mods = await listModsForVersion(version, loader, profileId);
  const directory = join(instanceRoot(version, loader, profileId), 'mods');
  const own = lastModIdentities.get(join(directory, name))?.ids ?? [];
  if (!own.length) return [];
  const others = mods.filter((mod) => mod.enabled && mod.name !== name);
  const stillThere = new Set([...boostModIds(version, loader), ...others.flatMap((mod) => lastModIdentities.get(join(directory, mod.name))?.ids ?? [])]);
  const lost = own.filter((id) => !stillThere.has(id));
  if (!lost.length) return [];
  return others.filter((mod) => (lastModIdentities.get(join(directory, mod.name))?.needs ?? []).some((id) => lost.includes(id))).map((mod) => mod.projectTitle || mod.title || mod.name);
}

/** The game root and every instance folder: where the space cleaner looks. */
export async function spaceRoots() {
  const roots = new Set<string>([gameRoot(), join(app.getPath('appData'), '.icecore')]);
  for (const folder of await screenshotFolders()) roots.add(dirname(folder.directory));
  return [...roots];
}

export async function screenshotAsWallpaper(id: string) {
  await setWallpaper(await screenshotPath(id), app.getPath('userData'));
}

/** Who is told when the game crashed and what the launcher found out about it. */
export function setCrashHandler(handler: (notice: CrashNotice) => void) {
  crashHandler = handler;
}

/** Every mod the game loaded: the player's, and the ones the launcher added (marked built in). */
async function modsForCrash(version: string, loader: LauncherSettings['loader'], profileId: string | undefined, extraPaths: string[]): Promise<InstalledMod[]> {
  const directory = join(instanceRoot(version, loader, profileId), 'mods');
  const mods: InstalledMod[] = (await listModsForVersion(version, loader, profileId)).map((mod) => ({
    file: mod.name, title: mod.projectTitle || mod.title || mod.name, path: join(directory, mod.name),
    ids: lastModIdentities.get(join(directory, mod.name))?.ids ?? [], enabled: mod.enabled, builtIn: false,
  }));
  const builtIn = [...extraPaths, ...(await readdir(directory).catch(() => [] as string[])).filter((name) => isBuiltInClientFile(name)).map((name) => join(directory, name))];
  for (const path of builtIn) {
    const info = await stat(path).catch(() => undefined);
    if (!info?.isFile()) continue;
    const look = await getModLook(path, info.size, info.mtimeMs);
    mods.push({ file: basename(path), title: look.title ?? basename(path), path, ids: (loader === 'fabric' ? look.fabric : look.forge)?.ids ?? [], enabled: true, builtIn: true });
  }
  return mods;
}

/** The next start joins this server right away. */
export function joinServerOnNextStart(address: string | undefined) {
  nextServer = address;
}

/** The jar name of a mod file, on or off; undefined for other files. */
function modJarName(name: string) {
  const lower = name.toLowerCase();
  if (lower.endsWith('.jar')) return name;
  if (lower.endsWith('.jar.disabled')) return name.slice(0, -'.disabled'.length);
  return undefined;
}

/** What each listed jar brings and needs, by path, from the last listing. */
const lastModIdentities = new Map<string, { ids: string[]; needs: string[] }>();

/**
 * Doubles (the same mod in two files) and mods that need another mod which is not there.
 * Only mods that are on count; the ones the launcher adds by itself count as there.
 */
export async function checkMods(version: string, loader = getSettings().loader, profileId = getSettings().instanceId): Promise<ModProblem[]> {
  const mods = await listModsForVersion(version, loader, profileId);
  const directory = join(instanceRoot(version, loader, profileId), 'mods');
  const on = mods.filter((mod) => mod.enabled);
  const problems: ModProblem[] = [];
  const byId = new Map<string, string[]>();
  for (const mod of on) if (mod.modId) byId.set(mod.modId, [...byId.get(mod.modId) ?? [], mod.name]);
  for (const [id, files] of byId) if (files.length > 1) problems.push({ kind: 'duplicate', id, files });
  const there = new Set(boostModIds(version, loader));
  // Fabric API is also known by its old id.
  for (const mod of on) for (const id of lastModIdentities.get(join(directory, mod.name))?.ids ?? []) there.add(id);
  if (there.has('fabric-api')) there.add('fabric');
  const missing = new Map<string, string[]>();
  for (const mod of on) {
    for (const id of lastModIdentities.get(join(directory, mod.name))?.needs ?? []) {
      if (!there.has(id)) missing.set(id, [...missing.get(id) ?? [], mod.name]);
    }
  }
  for (const [id, files] of missing) problems.push({ kind: 'missing', id, files });
  return problems;
}

/** Switches a mod on or off by renaming it, so nothing is deleted. */
export async function setModEnabled(name: string, enabled: boolean, version: string, loader: LauncherSettings['loader'], profileId?: string) {
  const jar = typeof name === 'string' && basename(name) === name ? modJarName(name) : undefined;
  if (!jar || isBuiltInClientFile(jar)) throw new Error('Invalid mod file name.');
  if (!requestedVersions.includes(version) || !['fabric', 'forge', 'neoforge'].includes(loader)) throw new Error('Invalid instance.');
  if (isMinecraftRunning()) throw new Error('Close Minecraft first, then switch mods.');
  const directory = join(instanceRoot(version, loader, profileId), 'mods');
  const from = join(directory, name);
  const to = join(directory, enabled ? jar : `${jar}.disabled`);
  if (from !== to) {
    if (await stat(to).then(() => true, () => false)) throw new Error('A file with that name is already in the mods folder.');
    await rename(from, to);
  }
  return listModsForVersion(version, loader, profileId);
}

async function listModsForVersion(version: string, loader = getSettings().loader, profileId?: string): Promise<ModFile[]> {
  const root = instanceRoot(version, loader, profileId);
  const directory = join(root, 'mods');
  let metadata: Record<string, ModrinthInstalledMetadata> = {};
  try {
    metadata = JSON.parse(await readFile(join(root, 'modrinth-projects.json'), 'utf8'));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') metadata = {};
  }
  try {
    const entries = await readdir(directory, { withFileTypes: true });
    return eachLimited(entries
      .filter((entry) => entry.isFile() && modJarName(entry.name) && !isBuiltInClientFile(entry.name)), 4,
      async (entry) => {
        const path = join(directory, entry.name);
        const info = await stat(path);
        const look = await getModLook(path, info.size, info.mtimeMs);
        // Modrinth details are kept under the name the jar had when it was on.
        const jar = modJarName(entry.name)!;
        const identity = (loader === 'fabric' ? look.fabric : look.forge) ?? { ids: [], needs: [] };
        lastModIdentities.set(path, identity);
        return {
          name: entry.name,
          size: info.size,
          title: look.title,
          ...metadata[jar],
          iconDataUrl: metadata[jar]?.iconUrl ? undefined : look.iconDataUrl,
          enabled: entry.name === jar,
          ...(identity.ids[0] ? { modId: identity.ids[0] } : {}),
          ...(look.modVersion ? { modVersion: look.modVersion } : {}),
        };
      });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
}

export async function listMods(version = getSettings().version, loader = getSettings().loader, profileId = getSettings().instanceId): Promise<ModFile[]> {
  return listModsForVersion(version, loader, profileId);
}

async function instanceHasData(version: string, loader: LauncherSettings['loader'], profileId?: string) {
  const root = instanceRoot(version, loader, profileId);
  let entries;
  try {
    entries = await readdir(root, { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
    throw error;
  }
  for (const entry of entries) {
    if (entry.isFile() || entry.isSymbolicLink()) return true;
    if (!entry.isDirectory()) continue;
    const children = await readdir(join(root, entry.name), { withFileTypes: true });
    if (children.length) return true;
  }
  return false;
}

export async function listInstances(): Promise<LauncherInstance[]> {
  const settings = getSettings();
  const profiles = getInstanceProfiles();
  // Without internet the instances are still shown.
  const versions = await getVersionChoices().catch(() => []);
  return Promise.all(profiles.map(async (profile) => {
    let discordAvatarUrl = profile.discordAvatarUrl;
    if (profile.avatarDataUrl && !discordAvatarUrl && settings.discordImageHostUrl && getDiscordImageUploadToken()) {
      try {
        discordAvatarUrl = await uploadDiscordInstanceImage(profile.avatarDataUrl);
        if (discordAvatarUrl) await setInstanceDiscordAvatarUrl(profile.id, discordAvatarUrl);
      } catch {
        discordAvatarUrl = undefined;
      }
    }
    const version = versions.find((entry) => entry.id === profile.version);
    const loaderAvailable = profile.loader === 'fabric'
      ? Boolean(version?.fabricAvailable)
      : profile.loader === 'neoforge'
        ? /^(?:1\.(?:2[0-9]|[3-9]\d)\.\d+|(?:2[6-9]|[3-9]\d)\.\d+)$/.test(profile.version)
        : true;
    return {
      ...profile,
      discordAvatarUrl,
      minecraftAvailable: Boolean(version?.minecraftAvailable),
      fabricAvailable: Boolean(version?.fabricAvailable),
      loaderName: version?.loaderName ?? 'Fabric',
      loaderAvailable,
      canChangeLoader: !(await instanceHasData(profile.version, profile.loader, profile.id)),
      selected: profile.id === (settings.instanceId ?? instanceProfileId(settings.version, settings.loader)),
      mods: await listModsForVersion(profile.version, profile.loader, profile.id),
      playtimeMs: getInstancePlaytime(profile.version, profile.loader, profile.id),
      lastPlayed: getInstanceLastPlayed(profile.version, profile.loader, profile.id),
    };
  }));
}

export async function createInstance(version: string, loader: LauncherSettings['loader'], name: string) {
  if (!requestedVersions.includes(version) || !['fabric', 'forge', 'neoforge'].includes(loader)) throw new Error('Choose a supported Minecraft version and mod loader.');
  const previousSettings = getSettings();
  const profile = await createInstanceProfile(version, loader, name);
  let root = '';
  let rootCreated = false;
  try {
    await setInstanceFolder(profile.id, await freeFolder(name, takenFolders()));
    root = instanceRoot(version, loader, profile.id);
    await mkdir(dirname(root), { recursive: true });
    await mkdir(root);
    rootCreated = true;
    await updateSettings({ version, loader, instanceId: profile.id });
    return await listInstances();
  } catch (error) {
    if (rootCreated) await rm(root, { recursive: true, force: true }).catch(() => undefined);
    await removeInstanceProfile(profile.id).catch(() => undefined);
    await updateSettings({
      version: previousSettings.version,
      loader: previousSettings.loader,
      instanceId: previousSettings.instanceId ?? instanceProfileId(previousSettings.version, previousSettings.loader),
    }).catch(() => undefined);
    throw error;
  }
}

export async function inspectModpack(sourcePath: string, source: PackSource = 'file'): Promise<ModpackPreview> {
  return inspectModpackArchive(sourcePath, requestedVersions, source);
}

/** Makes an .icepack of an instance, for a file or for an install code. */
export async function makeIcepack(version: string, loader: LauncherSettings['loader'], profileId: string | undefined, source: PackSource, findElsewhere?: FindElsewhere): Promise<IcepackResult & { name: string }> {
  if (!requestedVersions.includes(version) || !['fabric', 'forge', 'neoforge'].includes(loader)) throw new Error('Invalid instance.');
  const id = profileId ?? instanceProfileId(version, loader);
  const name = getInstanceProfiles().find((profile) => profile.id === id)?.name ?? `Minecraft ${version}`;
  return { ...await buildIcepack(instanceRoot(version, loader, profileId), name, version, loader, source, findElsewhere), name };
}

export async function importModpack(sourcePath: string, nameOverride?: string, source: PackSource = 'file') {
  const prepared = await prepareModpack(sourcePath, requestedVersions, getCurseForgeApiKey(), source);
  const { preview } = prepared;
  const name = typeof nameOverride === 'string' && nameOverride.trim() ? nameOverride.trim() : preview.name;
  if (!name || name.length > 40 || /[\u0000-\u001f]/.test(name)) {
    await rm(prepared.stagingDirectory, { recursive: true, force: true });
    throw new Error('Instance names must contain 1 to 40 printable characters.');
  }
  const previousSettings = getSettings();
  let root: string | undefined;
  let profileId: string | undefined;
  let profileCreated = false;
  try {
    const profile = await createInstanceProfile(preview.version, preview.loader, name);
    profileId = profile.id;
    profileCreated = true;
    await setInstanceFolder(profile.id, await freeFolder(name, takenFolders()));
    root = instanceRoot(preview.version, preview.loader, profile.id);
    await mkdir(dirname(root), { recursive: true });
    await mkdir(root);
    if ((await lstat(root)).isSymbolicLink()) throw new Error('The instance folder cannot be a symbolic link.');
    for (const entry of await readdir(prepared.stagingDirectory, { withFileTypes: true })) {
      await cp(join(prepared.stagingDirectory, entry.name), join(root, entry.name), { recursive: true, force: false, errorOnExist: true });
    }
    await updateSettings({ version: preview.version, loader: preview.loader, instanceId: profile.id });
    return await listInstances();
  } catch (error) {
    if (profileCreated && profileId) await removeInstanceProfile(profileId).catch(() => undefined);
    if (root) await rm(root, { recursive: true, force: true }).catch(() => undefined);
    await updateSettings({
      version: previousSettings.version,
      loader: previousSettings.loader,
      instanceId: previousSettings.instanceId ?? instanceProfileId(previousSettings.version, previousSettings.loader),
    }).catch(() => undefined);
    throw error;
  } finally {
    await rm(prepared.stagingDirectory, { recursive: true, force: true }).catch(() => undefined);
  }
}

export async function editInstanceProfile(id: string, update: InstanceProfileUpdate) {
  const profile = getInstanceProfiles().find((entry) => entry.id === id);
  if (!profile) throw new Error('That instance profile is no longer available.');
  const avatarChanged = update.avatarDataUrl !== undefined && update.avatarDataUrl !== profile.avatarDataUrl;
  const oldDiscordAvatarUrl = profile.discordAvatarUrl;
  let newDiscordAvatarUrl = oldDiscordAvatarUrl;
  if (avatarChanged) {
    newDiscordAvatarUrl = typeof update.avatarDataUrl === 'string'
      ? await uploadDiscordInstanceImage(update.avatarDataUrl)
      : undefined;
  }
  if (update.loader !== undefined && update.loader !== profile.loader) {
    if (!['fabric', 'forge', 'neoforge'].includes(update.loader)) throw new Error('Invalid mod loader.');
    if (await instanceHasData(profile.version, profile.loader, profile.id)) throw new Error('This instance contains files, so its mod loader cannot be changed.');
  }
  await updateInstanceProfile(id, update);
  if (avatarChanged) {
    await setInstanceDiscordAvatarUrl(profile.id, newDiscordAvatarUrl);
    if (oldDiscordAvatarUrl && oldDiscordAvatarUrl !== newDiscordAvatarUrl) await deleteDiscordInstanceImage(oldDiscordAvatarUrl);
  }
  if (update.loader !== undefined && update.loader !== profile.loader) {
    const settings = getSettings();
    if ((settings.instanceId ?? instanceProfileId(settings.version, settings.loader)) === profile.id) {
      await updateSettings({ loader: update.loader, instanceId: profile.id });
    }
  }
  return listInstances();
}

export async function deleteInstance(id: string) {
  const profiles = getInstanceProfiles();
  const profile = profiles.find((entry) => entry.id === id);
  if (!profile) throw new Error('That instance profile is no longer available.');
  await deleteDiscordInstanceImage(profile.discordAvatarUrl);
  await rm(instanceRoot(profile.version, profile.loader, profile.id), { recursive: true, force: true });
  if (profile.folder) await removeOldLink(oldInstanceRoot(profile.version, profile.id)).catch((error: unknown) => console.warn('Instance link:', error));
  await removeInstanceProfile(id);
  const settings = getSettings();
  if ((settings.instanceId ?? instanceProfileId(settings.version, settings.loader)) === profile.id) {
    const next = profiles.find((entry) => entry.id !== id);
    if (next) await updateSettings({ version: next.version, loader: next.loader, instanceId: next.id });
    else await updateSettings({ version: settings.version, loader: settings.loader });
  }
  return listInstances();
}

export async function addMods(sourcePaths: string[], version = getSettings().version, loader = getSettings().loader, profileId = getSettings().instanceId) {
  if (!requestedVersions.includes(version) || !['fabric', 'forge', 'neoforge'].includes(loader)) throw new Error('Invalid instance.');
  const directory = join(instanceRoot(version, loader, profileId), 'mods');
  await mkdir(directory, { recursive: true });
  const added: ModFile[] = [];
  for (const source of sourcePaths) {
    if (!isAbsolute(source) || extname(source).toLowerCase() !== '.jar') {
      throw new Error('Choose Java mod files with the .jar extension.');
    }
    const info = await stat(source);
    if (!info.isFile() || info.size < 4 || info.size > 512 * 1024 * 1024) {
      throw new Error(`${basename(source)} is empty or larger than the 512 MB limit.`);
    }
    const file = await open(source, 'r');
    const signature = Buffer.alloc(4);
    try {
      await file.read(signature, 0, signature.length, 0);
    } finally {
      await file.close();
    }
    if (signature[0] !== 0x50 || signature[1] !== 0x4b) {
      throw new Error(`${basename(source)} is not a valid Java archive.`);
    }
    const destination = join(directory, basename(source));
    await copyFile(source, destination, constants.COPYFILE_EXCL).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'EEXIST') throw new Error(`${basename(source)} is already installed for this version.`);
      throw error;
    });
    added.push({ name: basename(source), size: info.size, enabled: true });
  }
  return added;
}

export async function importInstanceFiles(sourcePaths: string[], version: string, loader: LauncherSettings['loader'], section: 'mods' | 'shaders' | 'resourcepacks' | 'datapacks', world?: string, profileId?: string) {
  if (!Array.isArray(sourcePaths) || sourcePaths.length === 0 || sourcePaths.length > 100) throw new Error('Choose up to 100 files.');
  if (!requestedVersions.includes(version) || !['fabric', 'forge', 'neoforge'].includes(loader)) throw new Error('Invalid instance.');
  if (section === 'mods') return addMods(sourcePaths, version, loader, profileId);
  if (!['shaders', 'resourcepacks', 'datapacks'].includes(section)) throw new Error('Choose a pack section.');
  const root = instanceRoot(version, loader, profileId);
  let directory = join(root, section === 'shaders' ? 'shaderpacks' : 'resourcepacks');
  if (section === 'datapacks') {
    if (typeof world !== 'string' || !world || basename(world) !== world || world === '.' || world === '..' || /[\\/:*?"<>|]/.test(world)) throw new Error('Choose a world for this data pack.');
    const saves = join(root, 'saves');
    const worlds = await readdir(saves, { withFileTypes: true });
    if (!worlds.some((entry) => entry.isDirectory() && entry.name === world)) throw new Error('That world is no longer available.');
    directory = join(saves, world, 'datapacks');
  }
  await mkdir(directory, { recursive: true });
  for (const source of sourcePaths) {
    if (typeof source !== 'string' || !isAbsolute(source) || extname(source).toLowerCase() !== '.zip') throw new Error('Choose ZIP pack files.');
    const info = await stat(source);
    if (!info.isFile() || info.size < 4 || info.size > 512 * 1024 * 1024) throw new Error(`${basename(source)} is empty or larger than the 512 MB limit.`);
    const file = await open(source, 'r');
    const signature = Buffer.alloc(4);
    try { await file.read(signature, 0, signature.length, 0); } finally { await file.close(); }
    if (signature[0] !== 0x50 || signature[1] !== 0x4b) throw new Error(`${basename(source)} is not a valid ZIP archive.`);
    await copyFile(source, join(directory, basename(source)), constants.COPYFILE_EXCL).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'EEXIST') throw new Error(`${basename(source)} is already installed for this instance.`);
      throw error;
    });
  }
}

export async function removeMod(name: string, version = getSettings().version, loader = getSettings().loader, profileId = getSettings().instanceId) {
  if (!name || basename(name) !== name || !modJarName(name)) {
    throw new Error('Invalid mod file name.');
  }
  if (isBuiltInClientFile(name)) throw new Error('The ICECORE client is built into the launcher and can\'t be removed.');
  if (!requestedVersions.includes(version) || !['fabric', 'forge', 'neoforge'].includes(loader)) throw new Error('Invalid instance.');
  const root = instanceRoot(version, loader, profileId);
  const directory = join(root, 'mods');
  await rm(join(directory, name));
  try {
    await updateModMetadata(root, (metadata) => { delete metadata[modJarName(name)!]; });
  } catch {
    // Manually installed mods have no Modrinth metadata.
  }
  return listModsForVersion(version, loader, profileId);
}

export async function searchModrinthMods(query: string, category: MarketplaceCategory, version: string, loader: MarketplaceLoader, page = 1): Promise<MarketplacePage> {
  if (typeof query !== 'string' || query.length > 200) throw new Error('Invalid search query.');
  validateMarketplaceCategory(category);
  if (!requestedVersions.includes(version) || !['fabric', 'forge', 'neoforge', 'quilt'].includes(loader)) throw new Error('Invalid instance.');
  if (!Number.isSafeInteger(page) || page < 1 || page > 100000) throw new Error('Invalid marketplace page.');
  const facets = [[`project_type:${category}`]];
  if (category === 'mod') facets.push([`categories:${loader}`]);
  if (category !== 'shader') facets.push([`versions:${version}`]);
  const parameters = new URLSearchParams({
    query: query.trim(),
    facets: JSON.stringify(facets),
    limit: '30',
    offset: String((page - 1) * 30),
    index: 'downloads',
  });
  const response = await fetch(`https://api.modrinth.com/v2/search?${parameters}`, {
    headers: { 'User-Agent': `ICECORE/${app.getVersion()}` },
  });
  if (!response.ok) throw new Error(`Modrinth search failed (${response.status}).`);
  const result = await response.json() as { total_hits?: number; hits?: Array<{
    project_id: string;
    slug: string;
    title: string;
    description: string;
    icon_url?: string;
    downloads: number;
    project_type: string;
    categories: string[];
  }> };
  const items = (result.hits ?? []).filter((project) => {
    if (category === 'datapack') return project.project_type === 'mod' && Array.isArray(project.categories) && project.categories.includes('datapack');
    if (project.project_type !== category) return false;
    return category !== 'mod' || (Array.isArray(project.categories) && project.categories.includes(loader));
  }).map((project) => ({
    projectId: project.project_id,
    slug: project.slug,
    title: project.title,
    description: project.description,
    iconUrl: project.icon_url,
    downloads: project.downloads,
  }));
  return { items, total: Math.max(0, result.total_hits ?? 0), page, pageSize: 30 };
}

export async function searchCurseForgeMods(query: string, category: 'mod' | 'modpack', gameVersion: string, loader: MarketplaceLoader, page = 1): Promise<MarketplacePage> {
  if (typeof query !== 'string' || query.length > 200) throw new Error('Invalid search query.');
  if (!['mod', 'modpack'].includes(category)) throw new Error('Invalid CurseForge category.');
  if (!requestedVersions.includes(gameVersion) || !['fabric', 'forge', 'neoforge', 'quilt'].includes(loader)) throw new Error('Invalid marketplace filter.');
  if (!Number.isSafeInteger(page) || page < 1 || page > 100000) throw new Error('Invalid marketplace page.');
  const apiKey = getCurseForgeApiKey();
  if (!apiKey) throw new Error('Add a CurseForge API key to search this provider.');
  const pageSize = 20;
  const loaderTypes: Record<MarketplaceLoader, number> = { forge: 1, quilt: 5, fabric: 4, neoforge: 6 };
  const parameters = new URLSearchParams({
    gameId: '432',
    classId: category === 'modpack' ? '4471' : '6',
    searchFilter: query.trim(),
    gameVersion,
    pageSize: String(pageSize),
    index: String((page - 1) * pageSize),
    sortField: '2',
    sortOrder: 'desc',
  });
  if (category === 'mod') parameters.set('modLoaderType', String(loaderTypes[loader]));
  const response = await fetch(`https://api.curseforge.com/v1/mods/search?${parameters}`, {
    headers: { 'x-api-key': apiKey, 'User-Agent': `ICECORE/${app.getVersion()}` },
    signal: AbortSignal.timeout(12000),
    redirect: 'error',
  });
  if (!response.ok) throw new Error(response.status === 401 || response.status === 403 ? 'CurseForge rejected the API key. Check it and try again.' : `CurseForge search failed (${response.status}).`);
  const result = await response.json() as { data?: Array<{
    id: number;
    name: string;
    slug?: string;
    summary?: string;
    downloadCount?: number;
    logo?: { url?: string };
  }>; pagination?: { totalCount?: number } };
  const items = (result.data ?? []).filter((project) => Number.isSafeInteger(project.id) && project.id > 0 && typeof project.name === 'string')
    .map((project) => {
      let iconUrl: string | undefined;
      try {
        const icon = project.logo?.url ? new URL(project.logo.url) : undefined;
        if (icon?.protocol === 'https:' && icon.hostname === 'media.forgecdn.net') iconUrl = icon.href;
      } catch {
        iconUrl = undefined;
      }
      return {
        projectId: String(project.id),
        slug: typeof project.slug === 'string' && /^[a-z0-9-]+$/i.test(project.slug) ? project.slug : String(project.id),
        title: project.name.slice(0, 160),
        description: typeof project.summary === 'string' ? project.summary.slice(0, 500) : '',
        iconUrl,
        downloads: Number.isFinite(project.downloadCount) ? Math.max(0, project.downloadCount ?? 0) : 0,
      };
    });
  return { items, total: Math.max(0, result.pagination?.totalCount ?? 0), page, pageSize };
}

/** A Modrinth project id or slug; slugs may hold dots, plus signs and a few other marks, so it is always URL-encoded. */
const MODRINTH_PROJECT = /^[\w!@$().+,'-]{1,64}$/;

export async function getModrinthVersions(projectId: string, gameVersion: string, loader: LauncherSettings['loader']): Promise<ModrinthVersion[]> {
  if (typeof projectId !== 'string' || !MODRINTH_PROJECT.test(projectId)) throw new Error('Invalid Modrinth project ID.');
  if (!requestedVersions.includes(gameVersion) || !['fabric', 'forge', 'neoforge'].includes(loader)) throw new Error('Invalid instance.');
  const parameters = new URLSearchParams({ loaders: JSON.stringify([loader]), game_versions: JSON.stringify([gameVersion]) });
  const response = await fetch(`https://api.modrinth.com/v2/project/${encodeURIComponent(projectId)}/version?${parameters}`, {
    headers: { 'User-Agent': `ICECORE/${app.getVersion()}` },
  });
  if (!response.ok) throw new Error(`Modrinth versions request failed (${response.status}).`);
  const versions: unknown = await response.json();
  if (!Array.isArray(versions)) throw new Error('Modrinth returned an invalid version list.');
  return versions.filter((version) => version && typeof version.id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(version.id)
    && Array.isArray(version.game_versions) && version.game_versions.includes(gameVersion)
    && Array.isArray(version.loaders) && version.loaders.includes(loader)
    && Array.isArray(version.files) && version.files.some((file: { filename?: unknown }) => typeof file?.filename === 'string' && file.filename.toLowerCase().endsWith('.jar')))
    .map((version) => ({
      id: version.id,
      name: typeof version.name === 'string' ? version.name : '',
      versionNumber: typeof version.version_number === 'string' ? version.version_number : version.id,
      versionType: typeof version.version_type === 'string' ? version.version_type : '',
      datePublished: typeof version.date_published === 'string' ? version.date_published : '',
    }));
}

export async function addModrinthMod(projectId: string, category: MarketplaceCategory, gameVersion: string, loader: LauncherSettings['loader'], world?: string, releaseId?: string, replaceFileName?: string, profileId?: string, dependencyContext?: ModrinthInstallContext, isDependency = false) {
  if (typeof projectId !== 'string' || !MODRINTH_PROJECT.test(projectId)) throw new Error('Invalid Modrinth project ID.');
  if (releaseId === null) releaseId = undefined;
  if (releaseId !== undefined && (typeof releaseId !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(releaseId))) throw new Error('Invalid Modrinth version ID.');
  validateMarketplaceCategory(category);
  if (category === 'modpack') throw new Error('Modpacks open in their provider; they cannot be installed as individual files.');
  if (!requestedVersions.includes(gameVersion) || !['fabric', 'forge', 'neoforge'].includes(loader)) throw new Error('Invalid instance.');
  const installContext = dependencyContext ?? { visited: new Set<string>(), installedDependencies: 0 };
  if (installContext.visited.has(projectId)) return { requiredDependencies: 0, installedDependencies: installContext.installedDependencies };
  if (installContext.visited.size >= 64) throw new Error('This mod has too many required dependencies to install safely.');
  installContext.visited.add(projectId);
  if (isDependency && (await listModsForVersion(gameVersion, loader, profileId)).some((mod) => mod.projectId === projectId)) {
    return { requiredDependencies: 0, installedDependencies: installContext.installedDependencies };
  }
  const root = instanceRoot(gameVersion, loader, profileId);
  let replacementMetadata: ModrinthInstalledMetadata | undefined;
  if (replaceFileName !== undefined) {
    if (category !== 'mod' || basename(replaceFileName) !== replaceFileName || !replaceFileName.toLowerCase().endsWith('.jar')) throw new Error('Invalid installed mod.');
    const metadata = await readInstalledMetadata(root);
    replacementMetadata = metadata[replaceFileName];
    if (replacementMetadata?.projectId !== projectId && !replacementMetadata?.projectTitle) throw new Error('This mod is not tracked as a Modrinth installation.');
  }
  let directory: string;
  if (category === 'datapack') {
    if (typeof world !== 'string' || !world || basename(world) !== world || world === '.' || world === '..') throw new Error('Choose a world for this data pack.');
    const saves = join(root, 'saves');
    const worlds = await readdir(saves, { withFileTypes: true });
    if (!worlds.some((entry) => entry.isDirectory() && entry.name === world)) throw new Error('That world is no longer available.');
    directory = join(saves, world, 'datapacks');
  } else {
    directory = join(root, category === 'mod' ? 'mods' : category === 'shader' ? 'shaderpacks' : 'resourcepacks');
  }
  const compatibleLoaders = category === 'mod' ? [loader] : category === 'shader' ? ['iris', 'optifine'] : [category === 'datapack' ? 'datapack' : 'minecraft'];
  const parameters = new URLSearchParams({ loaders: JSON.stringify(compatibleLoaders) });
  if (category !== 'shader') parameters.set('game_versions', JSON.stringify([gameVersion]));
  const versionsResponse = await fetch(`https://api.modrinth.com/v2/project/${encodeURIComponent(projectId)}/version?${parameters}`, {
    headers: { 'User-Agent': `ICECORE/${app.getVersion()}` },
  });
  if (!versionsResponse.ok) throw new Error(`Modrinth versions request failed (${versionsResponse.status}).`);
  const projectResponse = await fetch(`https://api.modrinth.com/v2/project/${encodeURIComponent(projectId)}`, {
    headers: { 'User-Agent': `ICECORE/${app.getVersion()}` },
  });
  if (!projectResponse.ok) throw new Error(`Modrinth project lookup failed (${projectResponse.status}).`);
  const project = await projectResponse.json() as { title: string; icon_url?: string; project_type?: string };
  if (project.project_type !== (category === 'datapack' ? 'mod' : category)) throw new Error('The project does not match the selected category.');
  if (replaceFileName !== undefined && replacementMetadata?.projectId !== projectId
    && replacementMetadata?.projectTitle?.toLocaleLowerCase() !== project.title.toLocaleLowerCase()) {
    throw new Error('The selected project does not match this installed mod.');
  }
  const versions = await versionsResponse.json() as Array<{ id: string; game_versions?: string[]; loaders?: string[]; dependencies?: Array<{ dependency_type?: string; project_id?: string | null; version_id?: string | null }>; files: Array<{
    url: string;
    filename: string;
    size: number;
    primary?: boolean;
    hashes: { sha1?: string };
  }> }>;
  const pinned = releaseId === undefined ? versions : versions.filter((version) => version.id === releaseId
    && Array.isArray(version.game_versions) && version.game_versions.includes(gameVersion)
    && Array.isArray(version.loaders) && version.loaders.includes(loader));
  const eligibleVersions = isDependency && pinned.length === 0 ? versions : pinned;
  if (releaseId !== undefined && eligibleVersions.length === 0) throw new Error('That version is not compatible with this instance.');
  const file = eligibleVersions.flatMap((version) => version.files)
    .filter((candidate) => candidate.filename.toLowerCase().endsWith(category === 'mod' ? '.jar' : '.zip'))
    .sort((left, right) => Number(Boolean(right.primary)) - Number(Boolean(left.primary)))[0];
  if (!file) throw new Error(`No compatible release is available for Minecraft ${gameVersion}.`);
  const release = versions.find((version) => version.files.includes(file));
  const requiredDependencies = category === 'mod' ? (release?.dependencies ?? []).filter((dependency) => dependency.dependency_type === 'required') : [];
  for (const dependency of requiredDependencies) {
    let dependencyProjectId = dependency.project_id;
    if (!dependencyProjectId && dependency.version_id && /^[a-zA-Z0-9_-]{1,64}$/.test(dependency.version_id)) {
      const dependencyResponse = await fetch(`https://api.modrinth.com/v2/version/${dependency.version_id}`, {
        headers: { 'User-Agent': `ICECORE/${app.getVersion()}` },
        redirect: 'error',
      });
      if (!dependencyResponse.ok) throw new Error(`Could not resolve a required dependency (${dependencyResponse.status}).`);
      const dependencyVersion = await dependencyResponse.json() as { project_id?: unknown };
      if (typeof dependencyVersion.project_id === 'string') dependencyProjectId = dependencyVersion.project_id;
    }
    if (!dependencyProjectId || !MODRINTH_PROJECT.test(dependencyProjectId)) {
      throw new Error('Modrinth returned an invalid required dependency.');
    }
    const pin = typeof dependency.version_id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(dependency.version_id) ? dependency.version_id : undefined;
    await addModrinthMod(dependencyProjectId, 'mod', gameVersion, loader, undefined, pin, undefined, profileId, installContext, true);
  }
  if (!Number.isFinite(file.size) || file.size < 4 || file.size > 512 * 1024 * 1024) throw new Error('This download exceeds the size limit or has an invalid size.');
  if (basename(file.filename) !== file.filename || /[\\/:*?"<>|]/.test(file.filename)) throw new Error('Modrinth returned an invalid file name.');
  if (!file.hashes?.sha1 || !/^[a-f0-9]{40}$/i.test(file.hashes.sha1)) throw new Error('Modrinth did not provide a valid file checksum.');
  const fileUrl = new URL(file.url);
  if (fileUrl.protocol !== 'https:' || fileUrl.hostname !== 'cdn.modrinth.com') {
    throw new Error('Modrinth returned an unexpected download host.');
  }
  const fileResponse = await fetch(fileUrl, { headers: { 'User-Agent': `ICECORE/${app.getVersion()}` }, redirect: 'error' });
  if (!fileResponse.ok) throw new Error(`Mod download failed (${fileResponse.status}).`);
  if (!fileResponse.body) throw new Error('The download did not contain a file.');
  const reader = fileResponse.body.getReader();
  const chunks: Buffer[] = [];
  let downloaded = 0;
  for (;;) {
    const result = await reader.read();
    if (result.done) break;
    downloaded += result.value.byteLength;
    if (downloaded > file.size) {
      await reader.cancel();
      throw new Error('The download exceeds its expected size.');
    }
    chunks.push(Buffer.from(result.value));
  }
  const data = Buffer.concat(chunks, downloaded);
  if (data.length !== file.size) throw new Error('The download size does not match Modrinth metadata.');
  if (data.length < 4 || data.length > 512 * 1024 * 1024 || data[0] !== 0x50 || data[1] !== 0x4b) {
    throw new Error('The downloaded file is not a valid Java archive.');
  }
  if (createHash('sha1').update(data).digest('hex') !== file.hashes.sha1.toLowerCase()) {
    throw new Error('The downloaded mod failed its SHA-1 integrity check.');
  }
  await mkdir(directory, { recursive: true });
  if ((await lstat(directory)).isSymbolicLink()) throw new Error('The destination folder cannot be a symbolic link.');
  const destination = join(directory, basename(file.filename));
  const metadataKey = category === 'mod' ? file.filename : category === 'shader' ? `shaderpacks/${file.filename}` : category === 'resourcepack' ? `resourcepacks/${file.filename}` : `saves/${world}/datapacks/${file.filename}`;
  let iconUrl: string | undefined;
  try {
    const icon = project.icon_url ? new URL(project.icon_url) : undefined;
    if (icon?.protocol === 'https:' && icon.hostname === 'cdn.modrinth.com') iconUrl = icon.href;
  } catch {
    iconUrl = undefined;
  }
  const installedMetadata: ModrinthInstalledMetadata = { projectId, versionId: release?.id, projectTitle: project.title, iconUrl };
  if (replaceFileName === undefined) {
    await writeFile(destination, data, { flag: 'wx' }).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'EEXIST') throw new Error(`${file.filename} is already installed.`);
      throw error;
    });
    await updateModMetadata(root, (metadata) => { metadata[metadataKey] = installedMetadata; });
  } else {
    const oldPath = join(directory, replaceFileName);
    const oldInfo = await lstat(oldPath).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') throw new Error('The installed mod no longer exists.');
      throw error;
    });
    if (!oldInfo.isFile() || oldInfo.isSymbolicLink()) throw new Error('The installed mod is not a regular file.');
    if (destination !== oldPath) {
      await lstat(destination).then(() => { throw new Error(`${file.filename} is already installed.`); }).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== 'ENOENT') throw error;
      });
    }
    const stagingPath = join(directory, `.icecore-${randomUUID()}.tmp`);
    const backupPath = join(directory, `.icecore-${randomUUID()}.bak`);
    await writeFile(stagingPath, data, { flag: 'wx' });
    let oldMoved = false;
    let newMoved = false;
    try {
      await rename(oldPath, backupPath);
      oldMoved = true;
      await rename(stagingPath, destination);
      newMoved = true;
      await updateModMetadata(root, (metadata) => {
        delete metadata[replaceFileName];
        metadata[metadataKey] = installedMetadata;
      });
      await rm(backupPath, { force: true });
    } catch (error) {
      if (newMoved) await rm(destination, { force: true }).catch(() => undefined);
      if (oldMoved) await rename(backupPath, oldPath).catch(() => undefined);
      throw error;
    } finally {
      await rm(stagingPath, { force: true }).catch(() => undefined);
      modLookCache.delete(oldPath);
      modLookCache.delete(destination);
    }
  }
  if (isDependency) installContext.installedDependencies++;
  return { requiredDependencies: requiredDependencies.length, installedDependencies: installContext.installedDependencies };
}

/** The folder of an instance, after checking what the window asked for. */
export function getInstanceFolder(version: string, loader: LauncherSettings['loader'], profileId?: string) {
  if (!requestedVersions.includes(version) || !['fabric', 'forge', 'neoforge'].includes(loader)) throw new Error('Invalid instance.');
  return instanceRoot(version, loader, profileId);
}

export async function getInstanceDetails(version: string, section: InstanceSection, loader = getSettings().loader, profileId = getSettings().instanceId): Promise<InstanceDetails> {
  if (!requestedVersions.includes(version)) throw new Error('That Minecraft version is not in this launcher profile.');
  if (!['fabric', 'forge', 'neoforge'].includes(loader)) throw new Error('Invalid mod loader.');
  const root = instanceRoot(version, loader, profileId);
  if (section === 'mods') {
    return { version, section, mods: await listModsForVersion(version, loader, profileId), entries: [] };
  }
  // These tabs load their own data.
  if (section === 'fps' || section === 'map') return { version, section, mods: [], entries: [] };
  const metadata = section === 'shaders' || section === 'resourcepacks' || section === 'datapacks' ? await readInstalledMetadata(root) : {};
  if (section === 'datapacks') {
    const entries: InstanceFileEntry[] = [];
    try {
      const worlds = await readdir(join(root, 'saves'), { withFileTypes: true });
      for (const world of worlds.filter((entry) => entry.isDirectory()).slice(0, 100)) {
        try {
          const packs = await readdir(join(root, 'saves', world.name, 'datapacks'), { withFileTypes: true });
          for (const pack of packs.filter((entry) => entry.isFile() || entry.isDirectory()).slice(0, 100 - entries.length)) {
            const path = join(root, 'saves', world.name, 'datapacks', pack.name);
            const info = await stat(path);
            const project = metadata[`saves/${world.name}/datapacks/${pack.name}`];
            entries.push({ name: `${world.name} / ${pack.name}`, fileName: pack.name, world: world.name, kind: pack.isDirectory() ? 'FOLDER' : 'FILE', size: info.isFile() ? info.size : 0, ...project, iconDataUrl: project?.iconUrl ? undefined : await getPackIcon(path, pack.isDirectory()) });
          }
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
        }
        if (entries.length >= 100) break;
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
    return { version, section, mods: [], entries };
  }
  const directoryName: Record<Exclude<InstanceSection, 'mods' | 'datapacks' | 'files' | 'fps' | 'map'>, string> = {
    shaders: 'shaderpacks',
    resourcepacks: 'resourcepacks',
    logs: 'logs',
    worlds: 'saves',
  };
  const directory = section === 'files' ? root : join(root, directoryName[section]);
  let entries: InstanceFileEntry[] = [];
  try {
    const children = await readdir(directory, { withFileTypes: true });
    entries = await Promise.all(children.slice(0, 100).map(async (entry) => {
      const path = join(directory, entry.name);
      const info = await stat(path);
      const pack = section === 'shaders' || section === 'resourcepacks';
      const project = pack ? metadata[`${directoryName[section]}/${entry.name}`] : undefined;
      return { name: entry.name, fileName: pack ? entry.name : undefined, kind: entry.isDirectory() ? 'FOLDER' as const : 'FILE' as const, size: info.isFile() ? info.size : 0, ...project, iconDataUrl: pack && !project?.iconUrl ? await getPackIcon(path, entry.isDirectory()) : undefined };
    }));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  let logText: string | undefined;
  if (section === 'logs') {
    try {
      const content = await readFile(join(directory, 'latest.log'), 'utf8');
      logText = content.split(/\r?\n/).slice(-160).join('\n');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }
  return { version, section, mods: [], entries, logText };
}

export async function removeInstancePack(version: string, loader: LauncherSettings['loader'], section: 'shaders' | 'resourcepacks' | 'datapacks', fileName: string, world?: string, profileId?: string) {
  if (!requestedVersions.includes(version) || !['fabric', 'forge', 'neoforge'].includes(loader)) throw new Error('Invalid instance.');
  if (!['shaders', 'resourcepacks', 'datapacks'].includes(section)) throw new Error('Invalid pack category.');
  const validName = (name: unknown): name is string => typeof name === 'string' && name !== '' && name !== '.' && name !== '..' && basename(name) === name && !/[\\/:*?"<>|]/.test(name);
  if (!validName(fileName)) throw new Error('Invalid pack name.');
  const root = instanceRoot(version, loader, profileId);
  let directory: string;
  let metadataKey: string;
  if (section === 'datapacks') {
    if (!validName(world)) throw new Error('Invalid world.');
    const worlds = await readdir(join(root, 'saves'), { withFileTypes: true });
    if (!worlds.some((entry) => entry.isDirectory() && entry.name === world)) throw new Error('That world is no longer available.');
    directory = join(root, 'saves', world, 'datapacks');
    metadataKey = `saves/${world}/datapacks/${fileName}`;
  } else {
    const folder = section === 'shaders' ? 'shaderpacks' : 'resourcepacks';
    directory = join(root, folder);
    metadataKey = `${folder}/${fileName}`;
  }
  if ((await lstat(directory)).isSymbolicLink()) throw new Error('The pack folder cannot be a symbolic link.');
  const path = join(directory, fileName);
  const info = await lstat(path);
  if (info.isSymbolicLink() || (!info.isFile() && !info.isDirectory())) throw new Error('This pack cannot be removed.');
  await rm(path, { recursive: info.isDirectory() });
  try {
    await updateModMetadata(root, (metadata) => { delete metadata[metadataKey]; });
  } catch {
    return;
  }
}
/** What hosting a world needs from here: the folders and the loader build the client uses. */
export const hostingHelpers = { gameRoot: () => gameRoot(), emlRoot: emlRootPath, instanceRoot, loaderVersion: getEmlLoaderVersion, legacyFabric: (version: string) => legacyFabricVersions.has(version), fabricMeta: (version: string) => (legacyFabricVersions.has(version) ? legacyFabricMetaUrl : fabricMetaUrl) };
