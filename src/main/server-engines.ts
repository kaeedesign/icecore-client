// Server software for "Host your world": besides the instance's own loader (mods), Vanilla, plugin servers
// (Paper, Purpur, Folia, Spigot) and hybrids that run mods and plugins together (Arclight, Mohist, Youer).
import { existsSync } from 'node:fs';
import { copyFile, lstat, mkdir, readdir, rename, rm, stat, symlink } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { MojangAPI } from './mojang-api';

export type Engine = 'mods' | 'vanilla' | 'paper' | 'purpur' | 'folia' | 'spigot' | 'arclight' | 'mohist' | 'youer';
type Loader = 'fabric' | 'forge' | 'neoforge';
export type EngineChoice = { id: Engine; label: string; plugins: boolean; mods: boolean; available: boolean; about: string; why?: string };

const UA = { 'User-Agent': 'ICECORE-Launcher' };
const INFO: Record<Engine, { label: string; plugins: boolean; mods: boolean; about: string }> = {
  mods: { label: 'Same as the instance', plugins: false, mods: true, about: 'Fabric, Forge or NeoForge with the instance\'s mods.' },
  vanilla: { label: 'Vanilla', plugins: false, mods: false, about: 'The plain server from Mojang. No mods or plugins.' },
  paper: { label: 'Paper', plugins: true, mods: false, about: 'Fast and the most popular plugin server.' },
  purpur: { label: 'Purpur', plugins: true, mods: false, about: 'Paper with many extra settings.' },
  folia: { label: 'Folia', plugins: true, mods: false, about: 'Paper on many CPU cores, for big servers. Only Folia plugins work.' },
  spigot: { label: 'Spigot', plugins: true, mods: false, about: 'The classic plugin server. Built on your computer the first time (5 to 15 minutes).' },
  arclight: { label: 'Arclight', plugins: true, mods: true, about: 'Mods and plugins together, for your instance\'s loader.' },
  mohist: { label: 'Mohist', plugins: true, mods: true, about: 'Forge mods and plugins together.' },
  youer: { label: 'Youer', plugins: true, mods: true, about: 'NeoForge mods and plugins together.' },
};
export const engineInfo = (engine: Engine) => INFO[engine];
export const isEngine = (value: unknown): value is Engine => typeof value === 'string' && value in INFO;

async function json<T>(url: string): Promise<T> {
  const response = await fetch(url, { headers: UA, signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`${response.status} from ${new URL(url).host}`);
  return response.json() as Promise<T>;
}

// Lists change rarely; one look per launcher run is enough (GitHub also limits how often it may be asked).
const cache = new Map<string, Promise<unknown>>();
function once<T>(key: string, load: () => Promise<T>): Promise<T> {
  if (!cache.has(key)) cache.set(key, load().catch((error) => { cache.delete(key); throw error; }));
  return cache.get(key) as Promise<T>;
}

const paperVersions = (project: 'paper' | 'folia') => once(`fill:${project}`, async () =>
  Object.values((await json<{ versions: Record<string, string[]> }>(`https://fill.papermc.io/v3/projects/${project}`)).versions).flat());
const purpurVersions = () => once('purpur', async () => (await json<{ versions: string[] }>('https://api.purpurmc.org/v2/purpur')).versions);
const mohistVersions = (project: 'mohist' | 'youer') => once(`mohist:${project}`, async () =>
  (await json<Array<{ name: string }>>(`https://api.mohistmc.com/project/${project}/versions`)).map((item) => item.name));
type Release = { assets: Array<{ name: string; browser_download_url: string }> };
const arclightAssets = () => once('arclight', async () =>
  (await json<Release[]>('https://api.github.com/repos/IzzelAliz/Arclight/releases?per_page=40')).flatMap((release) => release.assets));
const arclightAsset = async (version: string, loader: Loader) =>
  (await arclightAssets()).find((asset) => asset.name.startsWith(`arclight-${loader}-${version}-`) && asset.name.endsWith('.jar'));
const spigotKnows = (version: string) => once(`spigot:${version}`, async () =>
  (await fetch(`https://hub.spigotmc.org/versions/${version}.json`, { headers: UA, signal: AbortSignal.timeout(15000) })).ok);

/** Which software can run this version, so the list only offers what will start. */
export async function engineChoices(version: string, loader: Loader): Promise<EngineChoice[]> {
  const check = async (engine: Engine): Promise<{ available: boolean; why?: string }> => {
    try {
      switch (engine) {
        case 'mods': case 'vanilla': return { available: true };
        case 'paper': case 'folia': return (await paperVersions(engine)).includes(version) ? { available: true } : { available: false, why: `No ${INFO[engine].label} for ${version} yet.` };
        case 'purpur': return (await purpurVersions()).includes(version) ? { available: true } : { available: false, why: `No Purpur for ${version} yet.` };
        case 'spigot': return (await spigotKnows(version)) ? { available: true } : { available: false, why: `No Spigot for ${version} yet.` };
        case 'arclight': return (await arclightAsset(version, loader)) ? { available: true } : { available: false, why: `No Arclight for ${loader} ${version}.` };
        case 'mohist': return loader !== 'forge' ? { available: false, why: 'Needs a Forge instance.' } : (await mohistVersions('mohist')).includes(version) ? { available: true } : { available: false, why: `No Mohist for ${version}.` };
        case 'youer': return loader !== 'neoforge' ? { available: false, why: 'Needs a NeoForge instance.' } : (await mohistVersions('youer')).includes(version) ? { available: true } : { available: false, why: `No Youer for ${version}.` };
      }
    } catch {
      return { available: false, why: 'Could not check right now (offline?).' };
    }
  };
  const ids = Object.keys(INFO) as Engine[];
  const checks = await Promise.all(ids.map(check));
  return ids.map((id, index) => ({ id, ...INFO[id], ...checks[index] }));
}

type Tools = {
  note(text: string): void;
  download(url: string, file: string): Promise<void>;
  run(java: string, args: string[], cwd: string): Promise<void>;
  cacheRoot: string;
};

/** Downloads (once) the server jar for this software and returns how to start it. 'mods' is handled by the caller. */
export async function prepareEngine(engine: Exclude<Engine, 'mods'>, folder: string, java: string, version: string, loader: Loader, tools: Tools): Promise<string[]> {
  const label = INFO[engine].label;
  const fetchJar = async (name: string, url: string) => {
    const jar = join(folder, name);
    if (!existsSync(jar)) {
      tools.note(`Downloading ${label} for Minecraft ${version}…`);
      await tools.download(url, jar);
      // Older builds of the same software are not needed any more.
      for (const old of await readdir(folder)) if (old !== name && old.startsWith(`${engine}-`) && old.endsWith('.jar')) await rm(join(folder, old), { force: true });
    }
    // Paper asks for 30 seconds before it updates a world's folders; the world is the player's own, so no wait.
    return [...(['paper', 'purpur', 'folia'].includes(engine) ? ['-Dpaper.disableMigrationDelay=true'] : []), '-jar', jar, 'nogui'];
  };
  switch (engine) {
    case 'vanilla': {
      const meta = await MojangAPI.getVersionMetadata(version) as { downloads?: { server?: { url: string } } };
      const url = meta?.downloads?.server?.url;
      if (!url) throw new Error(`Mojang has no server for ${version}.`);
      return fetchJar(`vanilla-${version}.jar`, url);
    }
    case 'paper': case 'folia': {
      const build = await json<{ id: number; downloads: Record<string, { name: string; url: string }> }>(`https://fill.papermc.io/v3/projects/${engine}/versions/${version}/builds/latest`);
      const file = build.downloads['server:default'];
      if (!file) throw new Error(`${label} has no download for ${version}.`);
      return fetchJar(`${engine}-${version}-${build.id}.jar`, file.url);
    }
    case 'purpur': {
      const build = await json<{ build: string }>(`https://api.purpurmc.org/v2/purpur/${version}/latest`);
      return fetchJar(`purpur-${version}-${build.build}.jar`, `https://api.purpurmc.org/v2/purpur/${version}/${build.build}/download`);
    }
    case 'mohist': case 'youer': {
      const build = await json<{ id: number }>(`https://api.mohistmc.com/project/${engine}/${version}/builds/latest`);
      return fetchJar(`${engine}-${version}-${build.id}.jar`, `https://api.mohistmc.com/project/${engine}/${version}/builds/${build.id}/download`);
    }
    case 'arclight': {
      const asset = await arclightAsset(version, loader);
      if (!asset) throw new Error(`No Arclight for ${loader} ${version}.`);
      return fetchJar(asset.name, asset.browser_download_url);
    }
    case 'spigot': {
      const jar = join(folder, `spigot-${version}.jar`);
      if (!existsSync(jar)) {
        const work = join(tools.cacheRoot, 'buildtools');
        await mkdir(work, { recursive: true });
        const buildTools = join(work, 'BuildTools.jar');
        // A fresh BuildTools each week; Spigot changes it often.
        const age = await stat(buildTools).then((info) => Date.now() - info.mtimeMs).catch(() => Infinity);
        if (age > 7 * 86400000) {
          await rm(buildTools, { force: true });
          await tools.download('https://hub.spigotmc.org/jenkins/job/BuildTools/lastSuccessfulBuild/artifact/target/BuildTools.jar', buildTools);
        }
        tools.note(`Building Spigot ${version}. Spigot cannot be downloaded ready-made, so this takes 5 to 15 minutes the first time…`);
        await tools.run(java, ['-jar', buildTools, '--rev', version, '--compile', 'spigot', '--output-dir', folder, '--disable-certificate-check'], work);
        const built = (await readdir(folder)).find((name) => name === `spigot-${version}.jar`);
        if (!built) throw new Error('Spigot did not build. The console above shows why.');
      }
      return ['-jar', jar, 'nogui'];
    }
  }
}

// ---- Plugin servers can keep the Nether and the End in their own folders (world_nether, world_the_end) and move
// them out of the world on the first start. Those folders are linked to the dimensions inside the player's world
// instead, so nothing leaves it and singleplayer sees every change.
//  - Worlds before 26 keep them in world/DIM-1 and world/DIM1.
//  - From 26 on they are in world/dimensions/minecraft/the_nether and the_end, and the seed is in
//    data/minecraft/world_gen_settings.dat. Paper (and Purpur, Folia) then keep everything in the world itself and
//    would import and delete world_nether, so for them those folders are put aside instead.

const SIDES: Array<{ side: string; old: string; id: string }> = [
  { side: 'world_nether', old: 'DIM-1', id: 'the_nether' },
  { side: 'world_the_end', old: 'DIM1', id: 'the_end' },
];
const linkKind = process.platform === 'win32' ? 'junction' : 'dir';
const isLink = async (path: string) => Boolean((await lstat(path).catch(() => undefined))?.isSymbolicLink());

async function placeLink(link: string, target: string) {
  const info = await lstat(link).catch(() => undefined);
  if (info?.isSymbolicLink()) await rm(link);
  // A real folder here is from an earlier run without links: kept under another name, never deleted.
  else if (info) await rename(link, `${link}-old-${Date.now()}`);
  await mkdir(resolve(link, '..'), { recursive: true });
  await mkdir(target, { recursive: true });
  await symlink(resolve(target), link, linkKind);
}

export async function linkDimensions(folder: string, world: string, engine: Engine) {
  await unlinkDimensions(folder);
  const modern = existsSync(join(world, 'dimensions', 'minecraft'));
  if (modern && ['paper', 'purpur', 'folia'].includes(engine)) {
    for (const { side } of SIDES) {
      if (existsSync(join(folder, side))) await rename(join(folder, side), join(folder, `${side}-put-aside-${Date.now()}`));
    }
    return;
  }
  for (const { side, old, id } of SIDES) {
    const sideFolder = join(folder, side);
    if (modern) {
      await placeLink(join(sideFolder, 'dimensions', 'minecraft', id), join(world, 'dimensions', 'minecraft', id));
      const settings = join('data', 'minecraft', 'world_gen_settings.dat');
      if (!existsSync(join(sideFolder, settings)) && existsSync(join(world, settings))) {
        await mkdir(join(sideFolder, 'data', 'minecraft'), { recursive: true });
        await copyFile(join(world, settings), join(sideFolder, settings));
      }
    } else {
      await placeLink(join(sideFolder, old), join(world, old));
    }
    // Same seed and settings as the main world, as the server would copy when it moves the folder itself.
    if (!existsSync(join(sideFolder, 'level.dat'))) await copyFile(join(world, 'level.dat'), join(sideFolder, 'level.dat')).catch(() => undefined);
  }
}

export async function unlinkDimensions(folder: string) {
  for (const { side, old, id } of SIDES) {
    for (const link of [join(folder, side, old), join(folder, side, 'dimensions', 'minecraft', id)]) {
      if (await isLink(link)) await rm(link).catch(() => undefined);
    }
  }
}

// ---- Plugins: jars in the server's plugins folder. Turned off = renamed to .jar.disabled.

export type PluginFile = { file: string; name: string; enabled: boolean; size: number };
const pluginsOf = (folder: string) => join(folder, 'plugins');
const safeName = (file: string) => {
  if (!/^[^\\/:*?"<>|]{1,160}\.jar(\.disabled)?$/i.test(file) || file.includes('..')) throw new Error('Invalid plugin file.');
  return file;
};

export async function listPlugins(folder: string): Promise<PluginFile[]> {
  const dir = pluginsOf(folder);
  const names = (await readdir(dir).catch(() => [] as string[])).filter((name) => /\.jar(\.disabled)?$/i.test(name));
  const list = await Promise.all(names.map(async (file) => ({
    file, name: file.replace(/\.disabled$/i, '').replace(/\.jar$/i, ''), enabled: !/\.disabled$/i.test(file), size: (await stat(join(dir, file)).catch(() => ({ size: 0 }))).size,
  })));
  return list.sort((a, b) => a.name.localeCompare(b.name));
}

export async function addPluginFiles(folder: string, files: string[]) {
  await mkdir(pluginsOf(folder), { recursive: true });
  let added = 0;
  for (const file of files) {
    if (!/\.jar$/i.test(file)) continue;
    await copyFile(file, join(pluginsOf(folder), file.split(/[\\/]/).pop()!));
    added++;
  }
  return added;
}

export async function removePlugin(folder: string, file: string) {
  await rm(join(pluginsOf(folder), safeName(file)), { force: true });
}

export async function togglePlugin(folder: string, file: string, enabled: boolean) {
  const from = join(pluginsOf(folder), safeName(file));
  const base = file.replace(/\.disabled$/i, '');
  const to = join(pluginsOf(folder), enabled ? base : `${base}.disabled`);
  if (from !== to) await rename(from, to);
}

/** Plugin loaders on Modrinth that each server software can run. */
const PLUGIN_LOADERS: Partial<Record<Engine, string[]>> = {
  paper: ['paper', 'spigot', 'bukkit'],
  purpur: ['purpur', 'paper', 'spigot', 'bukkit'],
  folia: ['folia'],
  spigot: ['spigot', 'bukkit'],
  arclight: ['paper', 'spigot', 'bukkit'],
  mohist: ['paper', 'spigot', 'bukkit'],
  youer: ['paper', 'spigot', 'bukkit'],
};

export type PluginHit = { id: string; title: string; description: string; icon: string | null; downloads: number; author: string };

export async function searchPlugins(query: string, version: string, engine: Engine): Promise<PluginHit[]> {
  const loaders = PLUGIN_LOADERS[engine];
  if (!loaders) return [];
  const facets = JSON.stringify([['project_type:plugin'], loaders.map((loader) => `categories:${loader}`), [`versions:${version}`]]);
  const data = await json<{ hits: Array<{ project_id: string; title: string; description: string; icon_url: string | null; downloads: number; author: string }> }>(
    `https://api.modrinth.com/v2/search?limit=24&index=${query.trim() ? 'relevance' : 'downloads'}&query=${encodeURIComponent(query.trim().slice(0, 80))}&facets=${encodeURIComponent(facets)}`);
  return data.hits.map((hit) => ({ id: hit.project_id, title: hit.title, description: hit.description, icon: hit.icon_url, downloads: hit.downloads, author: hit.author }));
}

export async function installPlugin(folder: string, projectId: string, version: string, engine: Engine, download: (url: string, file: string) => Promise<void>) {
  if (!/^[A-Za-z0-9]{6,12}$/.test(projectId)) throw new Error('Invalid plugin.');
  const loaders = PLUGIN_LOADERS[engine];
  if (!loaders) throw new Error('This server software does not run plugins.');
  const versions = await json<Array<{ files: Array<{ url: string; filename: string; primary: boolean }> }>>(
    `https://api.modrinth.com/v2/project/${projectId}/version?loaders=${encodeURIComponent(JSON.stringify(loaders))}&game_versions=${encodeURIComponent(JSON.stringify([version]))}`);
  const file = versions[0]?.files.find((item) => item.primary) ?? versions[0]?.files[0];
  if (!file || !/\.jar$/i.test(file.filename)) throw new Error(`This plugin has no file for ${INFO[engine].label} ${version}.`);
  await mkdir(pluginsOf(folder), { recursive: true });
  const target = join(pluginsOf(folder), safeName(file.filename));
  await rm(target, { force: true });
  await download(file.url, target);
  return file.filename;
}
