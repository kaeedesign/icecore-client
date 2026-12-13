import { createHash } from 'node:crypto';
import { copyFile, mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { totalmem } from 'node:os';
import { app } from 'electron';
import { open as openZip, readAllEntries, readEntry } from '@xmcl/unzip';
import catalog from './performance-mods.json';

type Loader = 'fabric' | 'forge' | 'neoforge';
type PerformanceMod = { project: string; file: string; url: string; sha512: string; size: number; needs?: string[] };
type UserMods = { files: string[]; ids: Set<string>; rejects: Set<string> };

export type PerformanceBoost = { fabricMods: string[]; signature: string; count: number };

/** Copies in an instance's mods folder start with this; the launcher manages them and hides them from the mod list. */
export const boostFilePrefix = 'icecore-boost-';

// Mod ids each project uses, and mods it can't run next to whatever their version.
const modIds: Record<string, string[]> = {
  sodium: ['sodium'],
  embeddium: ['embeddium', 'rubidium', 'magnesium'],
  lithium: ['lithium'],
  'ferrite-core': ['ferritecore'],
  immediatelyfast: ['immediatelyfast'],
  entityculling: ['entityculling'],
  badoptimizations: ['badoptimizations'],
  modernfix: ['modernfix'],
  scalablelux: ['scalablelux', 'starlight'],
};
const conflicts: Record<string, string[]> = {
  sodium: ['embeddium', 'rubidium', 'optifabric', 'optifine', 'canvas', 'vulkanmod', 'sodium-blendingregistry', 'ocrenderfix_sodium'],
  embeddium: ['sodium', 'rubidium', 'magnesium', 'optifine', 'canvas', 'vulkanmod', 'xenon'],
  lithium: ['optifabric', 'canary', 'radium'],
  'ferrite-core': ['hydrogen'],
  immediatelyfast: ['vulkanmod', 'optifabric', 'optifine'],
  entityculling: ['tlskincape'],
  badoptimizations: ['optifabric', 'optifine'],
  modernfix: ['dashloader'],
  scalablelux: ['phosphor', 'starlight'],
};

const libraryDirectory = () => join(app.getPath('userData'), 'performance-mods');
const failurePath = () => join(libraryDirectory(), 'failed-sets.json');

/** Reads the ids of the mods a player installed, and which ids those mods refuse to run with. */
async function readUserMods(directory: string): Promise<UserMods> {
  const result: UserMods = { files: [], ids: new Set(), rejects: new Set() };
  const entries = await readdir(directory, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    if (!entry.isFile() || extname(entry.name).toLowerCase() !== '.jar' || entry.name.startsWith(boostFilePrefix)) continue;
    result.files.push(entry.name);
    if (/optifine/i.test(entry.name)) result.ids.add('optifine');
    let zip: Awaited<ReturnType<typeof openZip>> | undefined;
    try {
      zip = await openZip(join(directory, entry.name), { lazyEntries: true, autoClose: false });
      for (const item of await readAllEntries(zip)) {
        if (item.uncompressedSize > 512 * 1024) continue;
        if (item.fileName === 'fabric.mod.json') {
          const metadata = JSON.parse((await readEntry(zip, item)).toString('utf8')) as { id?: string; provides?: string[]; breaks?: Record<string, unknown> };
          if (metadata.id) result.ids.add(metadata.id);
          for (const id of metadata.provides ?? []) result.ids.add(id);
          for (const id of Object.keys(metadata.breaks ?? {})) result.rejects.add(id);
        } else if (item.fileName === 'META-INF/mods.toml' || item.fileName === 'META-INF/neoforge.mods.toml') {
          for (const section of (await readEntry(zip, item)).toString('utf8').split(/^\s*(?=\[\[)/m)) {
            const id = /^\s*modId\s*=\s*["']([^"']+)["']/mi.exec(section)?.[1];
            if (!id) continue;
            if (section.startsWith('[[mods]]')) result.ids.add(id);
            else if (/^\s*type\s*=\s*["']incompatible["']/mi.test(section)) result.rejects.add(id);
          }
        } else if (item.fileName === 'mcmod.info') {
          for (const match of (await readEntry(zip, item)).toString('utf8').matchAll(/"modid"\s*:\s*"([^"]+)"/gi)) result.ids.add(match[1].toLowerCase());
        }
      }
    } catch {
      // An unreadable jar is the game's problem to report; it only means we know nothing about it.
    } finally {
      zip?.close();
    }
  }
  return result;
}

async function ensureDownloaded(mod: PerformanceMod) {
  const path = join(libraryDirectory(), mod.file);
  const valid = (data: Buffer) => data.length === mod.size && createHash('sha512').update(data).digest('hex') === mod.sha512;
  const existing = await readFile(path).catch(() => undefined);
  if (existing && valid(existing)) return path;
  const url = new URL(mod.url);
  if (url.protocol !== 'https:' || url.hostname !== 'cdn.modrinth.com') throw new Error('Unexpected download host.');
  const response = await fetch(url, { headers: { 'User-Agent': `ICECORE/${app.getVersion()}` }, redirect: 'error', signal: AbortSignal.timeout(60000) });
  if (!response.ok) throw new Error(`Download failed (${response.status}).`);
  const data = Buffer.from(await response.arrayBuffer());
  if (!valid(data)) throw new Error('The download failed its integrity check.');
  await writeFile(`${path}.part`, data);
  await rename(`${path}.part`, path);
  return path;
}

async function readFailures(): Promise<string[]> {
  try {
    const value = JSON.parse(await readFile(failurePath(), 'utf8')) as unknown;
    return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : [];
  } catch {
    return [];
  }
}

/** Remembers that the game crashed at startup with this exact set of mods, so the next start leaves the boost out. */
export async function markBoostFailed(signature: string) {
  await mkdir(libraryDirectory(), { recursive: true });
  const failures = (await readFailures()).filter((entry) => entry !== signature);
  await writeFile(failurePath(), JSON.stringify([...failures, signature].slice(-50)));
}

/**
 * Adds the speed-up mods that suit this instance. A mod the player installed always wins, and anything that could
 * clash with it is left out. Fabric loads them from the launcher's own folder; NeoForge and Forge only read mods from
 * the instance, so they get copies there that are refreshed on every start.
 */
/** Every mod id the launcher may add to this version, so a mod that needs one of them is not reported as missing something. */
export function boostModIds(version: string, loader: Loader) {
  return new Set(((catalog as Record<string, PerformanceMod[]>)[`${version}/${loader}`] ?? []).flatMap((mod) => modIds[mod.project] ?? [mod.project]));
}

export async function preparePerformanceBoost(version: string, loader: Loader, modsDirectory: string, onProgress: (message: string) => void): Promise<PerformanceBoost> {
  const boost: PerformanceBoost = { fabricMods: [], signature: '', count: 0 };
  const user = await readUserMods(modsDirectory);
  const chosen = ((catalog as Record<string, PerformanceMod[]>)[`${version}/${loader}`] ?? []).filter((mod) => {
    const ids = modIds[mod.project] ?? [mod.project];
    if (ids.some((id) => user.ids.has(id) || user.rejects.has(id))) return false;
    if ((conflicts[mod.project] ?? []).some((id) => user.ids.has(id))) return false;
    return (mod.needs ?? []).every((id) => user.ids.has(id));
  });
  boost.signature = createHash('sha1').update(JSON.stringify([version, loader, chosen.map((mod) => mod.file), user.files.sort()])).digest('hex');
  const skip = (await readFailures()).includes(boost.signature);
  if (skip) onProgress('Starting without the performance mods because the game crashed with them last time');
  const ready: Array<{ mod: PerformanceMod; path: string }> = [];
  if (!skip && chosen.length) {
    onProgress('Preparing performance mods');
    await mkdir(libraryDirectory(), { recursive: true });
    for (const result of await Promise.allSettled(chosen.map(async (mod) => ({ mod, path: await ensureDownloaded(mod) })))) {
      // Without internet the game must still start, only with fewer speed-ups.
      if (result.status === 'fulfilled') ready.push(result.value);
      else console.warn('Performance mod skipped:', result.reason);
    }
  }
  boost.count = ready.length;
  if (loader === 'fabric') {
    boost.fabricMods = ready.map(({ path }) => path);
    return boost;
  }
  const wanted = new Map(ready.map(({ mod, path }) => [`${boostFilePrefix}${mod.file}`, path]));
  const present = await readdir(modsDirectory).catch(() => [] as string[]);
  for (const name of present) {
    if (name.startsWith(boostFilePrefix) && !wanted.has(name)) await rm(join(modsDirectory, name), { force: true });
  }
  if (wanted.size) await mkdir(modsDirectory, { recursive: true });
  for (const [name, path] of wanted) await copyFile(path, join(modsDirectory, name));
  return boost;
}

/**
 * Java settings that keep garbage collection pauses short. Unknown options are ignored by older Java versions.
 * G1 picks the size of its young generation itself to meet the pause goal: a fixed large one (as servers use) made every
 * clean-up of a 300-mod pack take 60-85 ms, while this keeps them at 5-11 ms.
 */
/** Versions that start on Java 21 or newer: 1.20.5 and up, and the 26.x line. */
export function runsOnModernJava(version: string) {
  if (/^2\d\./.test(version)) return true;
  const [major, minor = 0, patch = 0] = version.split('.').map(Number);
  return major === 1 && (minor > 20 || (minor === 20 && patch >= 5));
}

export function performanceJvmArgs(memoryMb: number, version = '', ownArgs = '') {
  // The player picked a collector themselves: two collectors at once stop Java from starting.
  const ownCollector = /-XX:\+Use\w*GC\b/.test(ownArgs);
  if (runsOnModernJava(version) && !ownCollector) {
    // Generational ZGC cleans memory alongside the game, so a clean-up holds a frame for well under a millisecond
    // instead of the 50-450 ms G1 needs on a big modpack. Those pauses are what turns into stutters while turning
    // the camera, when new chunks are built and memory fills fastest.
    return [
      '-XX:+IgnoreUnrecognizedVMOptions',
      '-XX:+UnlockExperimentalVMOptions',
      '-XX:+UseZGC',
      '-XX:+ZGenerational',
      '-XX:+PerfDisableSharedMem',
      '-XX:+UseCompactObjectHeaders',
    ];
  }
  if (ownCollector) return ['-XX:+IgnoreUnrecognizedVMOptions', '-XX:+PerfDisableSharedMem'];
  return [
    '-XX:+IgnoreUnrecognizedVMOptions',
    '-XX:+UnlockExperimentalVMOptions',
    '-XX:+UseG1GC',
    '-XX:MaxGCPauseMillis=30',
    '-XX:+ParallelRefProcEnabled',
    '-XX:G1ReservePercent=15',
    `-XX:G1HeapRegionSize=${memoryMb >= 8192 ? 16 : 8}M`,
    '-XX:+ExplicitGCInvokesConcurrent',
    '-XX:+PerfDisableSharedMem',
    '-XX:+UseCompactObjectHeaders',
  ];
}

/** Versions that run on Java 8, which does not know -Xlog. */
const javaEightVersions = new Set(['1.16.5', '1.12.2', '1.8.9', '1.7.10']);

/** Where the game writes its memory clean-ups, so the launcher can tell afterwards whether it had enough memory. */
export function gcLogPath(instanceDirectory: string) {
  return join(instanceDirectory, 'logs', 'icecore-gc.log');
}

/**
 * The clean-up log costs nothing while playing. Left out on Java 8, and for paths Java may fail to open: a log file
 * Java cannot open stops the game from starting.
 */
export function gcLogArgs(version: string, path: string) {
  if (javaEightVersions.has(version) || !/^[\x20-\x7e]+$/.test(path)) return [];
  return [`-Xlog:gc:file=${path.replaceAll('\\', '/')}:uptime`];
}

/**
 * Reads the clean-up log of the session that just ended. When the mods keep most of the memory full, Java has to clean
 * it all the time and every clean-up is a hitch; the answer is more memory, and this says how much.
 */
export async function memoryAdvice(path: string, memoryGb: number): Promise<string | undefined> {
  const text = await readFile(path, 'utf8').catch(() => '');
  const pauses: Array<{ after: number; heap: number; ms: number }> = [];
  for (const match of text.matchAll(/Pause Young[^\n]*?(\d+)M->(\d+)M\((\d+)M\) ([\d.]+)ms/g)) {
    pauses.push({ after: Number(match[2]), heap: Number(match[3]), ms: Number(match[4]) });
  }
  // The first part is the game loading, which fills and empties the memory in its own way.
  const playing = pauses.slice(Math.floor(pauses.length * 0.4));
  if (playing.length < 20) return undefined;
  const sorted = playing.map((pause) => pause.after).sort((left, right) => left - right);
  const heap = playing[playing.length - 1].heap;
  const kept = sorted[Math.floor(sorted.length * 0.9)];
  const hitches = playing.filter((pause) => pause.ms >= 50).length;
  if (kept < heap * 0.55 || hitches < 5) return undefined;
  const limit = Math.floor(totalmem() / 1024 ** 3 * 0.6);
  const wanted = Math.min(limit, Math.ceil(kept / 1024 * 1.7));
  if (wanted <= memoryGb) return undefined;
  return `Your mods keep ${(kept / 1024).toFixed(1)} of ${memoryGb} GB full, so Minecraft stopped ${hitches} times to free memory. Set Memory to ${wanted} GB in Settings to stop these hitches.`;
}

/** Forge and NeoForge show their own window and logo first; without it the ICECORE loading screen is what the player sees. */
export async function showIcecoreLoading(instanceDirectory: string, version: string, loader: Loader) {
  // 1.7.10 and 1.12.2 have no such window settings.
  if (loader === 'fabric' || version === '1.7.10' || version === '1.12.2') return;
  const config = join(instanceDirectory, 'config');
  await mkdir(config, { recursive: true });
  if (version === '1.8.9') {
    const textures = join(instanceDirectory, 'resources', 'assets', 'icecore', 'textures', 'gui');
    const assets = join(app.getAppPath(), 'out', 'renderer');
    await mkdir(textures, { recursive: true });
    // Read and write instead of copying: the launcher's files may be inside its archive.
    for (const name of ['icecore-splash-logo.png', 'icecore-splash.gif']) await writeFile(join(textures, name), await readFile(join(assets, name)));
    await writeFile(join(config, 'splash.properties'), [
      'enabled=true', 'rotate=false', 'showMemory=false', 'logoOffset=0',
      'background=0x07111D', 'font=0x9FB7C9', 'barBorder=0x16283A', 'bar=0x6CC8FF', 'barBackground=0x0C1A29',
      'logoTexture=icecore:textures/gui/icecore-splash-logo.png', 'forgeTexture=icecore:textures/gui/icecore-splash.gif',
      'resourcePackPath=resources', '',
    ].join('\n'));
    return;
  }
  const path = join(config, 'fml.toml');
  const current = await readFile(path, 'utf8').catch(() => '');
  // Earlier versions could leave a lone "\r" here, which NeoForge cannot read: every line ends normally again.
  const lines = current.split(/\r\n|\r|\n/);
  const line = 'earlyWindowControl = false';
  const index = lines.findIndex((text) => /^[ \t]*earlyWindowControl[ \t]*=/.test(text));
  // Keys of the file come before any [section].
  if (index >= 0) lines[index] = line;
  else lines.unshift(line);
  const updated = lines.join(current.includes('\r\n') ? '\r\n' : '\n');
  if (updated !== current) await writeFile(path, updated);
}

/** Turns on "Use VBOs" once in 1.8.9: chunks then stay in graphics memory. The picture is identical. */
export async function enableLegacyVbo(instanceDirectory: string) {
  const marker = join(instanceDirectory, 'config', 'icecore-vbo-enabled');
  if (await readFile(marker).then(() => true, () => false)) return;
  const path = join(instanceDirectory, 'options.txt');
  const options = await readFile(path, 'utf8').catch(() => '');
  const updated = /^useVbo:/m.test(options) ? options.replace(/^useVbo:.*$/m, 'useVbo:true') : `${options}${options && !options.endsWith('\n') ? '\n' : ''}useVbo:true\n`;
  await mkdir(join(instanceDirectory, 'config'), { recursive: true });
  await writeFile(path, updated);
  await writeFile(marker, '');
}
