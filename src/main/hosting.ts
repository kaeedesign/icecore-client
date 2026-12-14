// "Host your world": runs a real Minecraft server for one of the player's worlds, with the same loader and mods as the
// instance, tuned for speed, and opens the port on the router. Friends join it directly (no relay in between).
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { copyFile, cp, lstat, mkdir, readFile, readdir, rename, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { open as openZip, readAllEntries, readEntry } from '@xmcl/unzip';
import { getModsDirectory, hostingHelpers } from './game';
import { MojangAPI } from './mojang-api';
import { compoundAt, readNbt, writeNbt } from './nbt';
import { closePort, isPrivateAddress, openPort } from './upnp';
import type { LauncherSettings } from './state';
import { engineInfo, isEngine, linkDimensions, prepareEngine, unlinkDimensions, type Engine } from './server-engines';

type Loader = LauncherSettings['loader'];
export type HostPlayer = { uuid?: string; name: string };
export type HostOptions = {
  version: string; loader: Loader; profileId?: string; world: string;
  port?: number; memoryMb?: number; viewDistance?: number; maxPlayers?: number; boost?: boolean; upnp?: boolean;
  host: HostPlayer; allowed: HostPlayer[]; eulaAccepted: boolean; motd?: string; engine?: Engine;
};
export type HostState = {
  status: 'stopped' | 'preparing' | 'starting' | 'running' | 'stopping' | 'crashed';
  step?: string; world?: string; version?: string; loader?: Loader; profileId?: string; port?: number;
  startedAt?: number; readyAt?: number; players: string[];
  router?: { ok: boolean; external?: string; local?: string; problem?: string; cgnat?: boolean };
  memoryMb?: number; error?: string; engine?: Engine;
};

const MAX_LOG = 3000;
let child: ChildProcessWithoutNullStreams | undefined;
let state: HostState = { status: 'stopped', players: [] };
let lastOptions: HostOptions | undefined;
let log: string[] = [];
let onLog: (lines: string[]) => void = () => undefined;
let onState: (next: HostState) => void = () => undefined;
let renew: ReturnType<typeof setInterval> | undefined;
let stopping: Promise<void> | undefined;
let pending: string[] = [];
let flushTimer: ReturnType<typeof setTimeout> | undefined;

export function setHostingHandlers(logHandler: typeof onLog, stateHandler: typeof onState) {
  onLog = logHandler;
  onState = stateHandler;
}
export const hostingState = () => state;
export const hostingLog = () => log;
const update = (change: Partial<HostState>) => { state = { ...state, ...change }; onState(state); };

/** Lines go to the console in batches, so a chatty modpack start does not flood the window. */
function write(line: string) {
  const clean = line.replace(/\x1b\[[0-9;]*m/g, '').replace(/\r$/, '');
  if (!clean) return;
  log.push(clean);
  if (log.length > MAX_LOG) log = log.slice(-MAX_LOG);
  pending.push(clean);
  flushTimer ??= setTimeout(() => { flushTimer = undefined; const lines = pending; pending = []; onLog(lines); }, 120);
  watchLine(clean);
}
const note = (text: string) => write(`[ICECORE] ${text}`);

function watchLine(line: string) {
  if (/\bDone \([\d.,]+s\)! For help, type "help"/.test(line)) {
    update({ status: 'running', readyAt: Date.now(), step: undefined });
    return;
  }
  const joined = /\]: (\w{1,16}) joined the game/.exec(line)?.[1];
  if (joined && !state.players.includes(joined)) update({ players: [...state.players, joined] });
  const left = /\]: (\w{1,16}) left the game/.exec(line)?.[1];
  if (left) update({ players: state.players.filter((name) => name !== left) });
  if (/FAILED TO BIND TO PORT/i.test(line)) update({ error: `Port ${state.port} is used by another program. Pick another port.` });
  if (/session\.lock|already locked|LockException/i.test(line)) update({ error: 'The world is open in Minecraft. Leave the world (or close the game), then start again.' });
}

// ---- Downloads and the server folder.

async function download(url: string, file: string) {
  if (existsSync(file)) return;
  const response = await fetch(url, { signal: AbortSignal.timeout(180000) });
  if (!response.ok) throw new Error(`Download failed (${response.status}): ${url}`);
  await mkdir(resolve(file, '..'), { recursive: true });
  await writeFile(`${file}.part`, Buffer.from(await response.arrayBuffer()));
  await rename(`${file}.part`, file);
}

/** The Java the client uses for this version (the launcher keeps those in runtime/jre-N). */
async function javaFor(version: string) {
  const meta = await MojangAPI.getVersionMetadata(version).catch(() => undefined) as { javaVersion?: { majorVersion?: number } } | undefined;
  const needed = meta?.javaVersion?.majorVersion ?? 21;
  const runtime = join(hostingHelpers.emlRoot(), 'runtime');
  const have = (await readdir(runtime).catch(() => [] as string[]))
    .map((name) => Number(/^jre-(\d+)$/.exec(name)?.[1]))
    .filter((major) => major >= needed && (needed > 8 || major === 8))
    .sort((a, b) => a - b);
  for (const major of have) {
    const java = join(runtime, `jre-${major}`, 'bin', process.platform === 'win32' ? 'java.exe' : 'java');
    if (existsSync(java)) return java;
  }
  throw new Error(`Java ${needed} is missing. Play Minecraft ${version} once, so the launcher downloads it, then host again.`);
}

const run = (java: string, args: string[], cwd: string): Promise<void> => new Promise<void>((done, fail) => {
  const process_ = spawn(java, args, { cwd, windowsHide: true });
  process_.stdout.on('data', (chunk: Buffer) => { for (const line of chunk.toString().split('\n')) write(line); });
  process_.stderr.on('data', (chunk: Buffer) => { for (const line of chunk.toString().split('\n')) write(line); });
  process_.on('error', fail);
  process_.on('exit', (code) => (code === 0 ? done() : fail(new Error(`The installer stopped with code ${code}.`))));
});

/** Installs (once) the server for the loader and returns how to start it. */
async function prepareServer(folder: string, java: string, version: string, loader: Loader): Promise<string[]> {
  const loaderVersion = await hostingHelpers.loaderVersion(version, loader);
  if (loader === 'fabric') {
    const meta = hostingHelpers.fabricMeta(version);
    const jar = join(folder, `fabric-server-${version}-${loaderVersion}.jar`);
    if (!existsSync(jar)) {
      const installers = await (await fetch(`${meta}/v2/versions/installer`, { signal: AbortSignal.timeout(15000) })).json() as Array<{ version: string; stable: boolean }>;
      const installer = (installers.find((item) => item.stable) ?? installers[0])?.version;
      if (!installer) throw new Error('Fabric has no server installer right now.');
      note(`Downloading the Fabric server ${loaderVersion} for Minecraft ${version}…`);
      await download(`${meta}/v2/versions/loader/${version}/${loaderVersion}/${installer}/server/jar`, jar);
    }
    return ['-jar', jar, 'nogui'];
  }
  const marker = join(folder, `.installed-${loader}-${loaderVersion}`);
  if (!existsSync(marker)) {
    const installer = join(folder, 'installer.jar');
    const url = loader === 'neoforge'
      ? (loaderVersion.startsWith('1.20.1-')
        ? `https://maven.neoforged.net/releases/net/neoforged/forge/${loaderVersion}/forge-${loaderVersion}-installer.jar`
        : `https://maven.neoforged.net/releases/net/neoforged/neoforge/${loaderVersion}/neoforge-${loaderVersion}-installer.jar`)
      : `https://maven.minecraftforge.net/net/minecraftforge/forge/${loaderVersion}/forge-${loaderVersion}-installer.jar`;
    note(`Installing the ${loader === 'neoforge' ? 'NeoForge' : 'Forge'} server ${loaderVersion}. This happens once and takes a minute…`);
    await rm(installer, { force: true });
    await download(url, installer);
    await run(java, ['-jar', installer, '--installServer'], folder);
    await rm(installer, { force: true });
    await rm(join(folder, 'installer.jar.log'), { force: true });
    await writeFile(marker, new Date().toISOString());
  }
  // Newer Forge and NeoForge start through an arguments file; older Forge through its own jar.
  const argsName = process.platform === 'win32' ? 'win_args.txt' : 'unix_args.txt';
  const argsFile = await findFile(join(folder, 'libraries'), argsName, loaderVersion.split('-').pop() ?? loaderVersion);
  if (argsFile) return [`@${argsFile}`, 'nogui'];
  const jar = (await readdir(folder)).find((name) => /^(forge|neoforge)-.*\.jar$/i.test(name) && !/installer/i.test(name));
  if (!jar) throw new Error('The server did not install correctly. Try again.');
  return ['-jar', jar, 'nogui'];
}

async function findFile(root: string, name: string, hint: string, depth = 0): Promise<string | undefined> {
  if (depth > 8) return undefined;
  for (const entry of await readdir(root, { withFileTypes: true }).catch(() => [])) {
    const path = join(root, entry.name);
    if (entry.isFile() && entry.name === name && path.includes(hint)) return path;
    if (entry.isDirectory()) {
      const found = await findFile(path, name, hint, depth + 1);
      if (found) return found;
    }
  }
  return undefined;
}

// ---- Mods: everything the server can run, nothing only made for the screen.

async function fabricEnvironment(file: string) {
  let zip: Awaited<ReturnType<typeof openZip>> | undefined;
  try {
    zip = await openZip(file, { lazyEntries: true, autoClose: false });
    const entry = (await readAllEntries(zip)).find((item) => item.fileName === 'fabric.mod.json');
    if (!entry) return undefined;
    const data = JSON.parse((await readEntry(zip, entry)).toString('utf8').replace(/^﻿/, '').replace(/\r?\n/g, ' ')) as { environment?: unknown; id?: unknown };
    return { environment: typeof data.environment === 'string' ? data.environment : '*', id: typeof data.id === 'string' ? data.id : '' };
  } catch {
    return undefined;
  } finally {
    zip?.close();
  }
}

/** Which of these files Modrinth knows as client-side only (shaders, minimaps, HUDs…). */
async function clientOnly(hashes: Map<string, string>) {
  const skip = new Set<string>();
  if (!hashes.size) return skip;
  try {
    const versions = await (await fetch('https://api.modrinth.com/v2/version_files', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': 'ICECORE-Launcher' },
      body: JSON.stringify({ hashes: [...hashes.keys()], algorithm: 'sha1' }), signal: AbortSignal.timeout(15000),
    })).json() as Record<string, { project_id: string }>;
    const ids = [...new Set(Object.values(versions).map((version) => version.project_id))];
    if (!ids.length) return skip;
    const projects = await (await fetch(`https://api.modrinth.com/v2/projects?ids=${encodeURIComponent(JSON.stringify(ids))}`, {
      headers: { 'User-Agent': 'ICECORE-Launcher' }, signal: AbortSignal.timeout(15000),
    })).json() as Array<{ id: string; server_side: string }>;
    const unsupported = new Set(projects.filter((project) => project.server_side === 'unsupported').map((project) => project.id));
    for (const [hash, version] of Object.entries(versions)) if (unsupported.has(version.project_id)) skip.add(hashes.get(hash)!);
  } catch {
    // Offline or Modrinth down: the server tries every mod and the console shows what fails.
  }
  return skip;
}

/** Mods that only make the server faster; players do not need them. */
const BOOST: Record<Loader, string[]> = { fabric: ['lithium', 'ferrite-core'], neoforge: ['ferrite-core', 'modernfix'], forge: ['ferrite-core', 'modernfix'] };

async function boostMods(folder: string, version: string, loader: Loader, haveIds: Set<string>) {
  const added: string[] = [];
  for (const slug of BOOST[loader]) {
    if (haveIds.has(slug.replace('-', '')) || haveIds.has(slug)) continue;
    try {
      const versions = await (await fetch(`https://api.modrinth.com/v2/project/${slug}/version?loaders=${encodeURIComponent(JSON.stringify([loader]))}&game_versions=${encodeURIComponent(JSON.stringify([version]))}`, {
        headers: { 'User-Agent': 'ICECORE-Launcher' }, signal: AbortSignal.timeout(15000),
      })).json() as Array<{ files: Array<{ url: string; filename: string; primary: boolean }> }>;
      const file = versions[0]?.files.find((item) => item.primary) ?? versions[0]?.files[0];
      if (!file) continue;
      const cache = join(hostingHelpers.gameRoot(), 'hosting', '.boost', file.filename);
      await download(file.url, cache);
      await copyFile(cache, join(folder, 'mods', `icecore-boost-${file.filename}`));
      added.push(slug);
    } catch {
      // A missing speed-up is not a reason to stop.
    }
  }
  return added;
}

async function syncMods(folder: string, options: HostOptions) {
  const target = join(folder, 'mods');
  await rm(target, { recursive: true, force: true });
  await mkdir(target, { recursive: true });
  const source = getModsDirectory(options.version, options.loader, options.profileId);
  const jars = (await readdir(source).catch(() => [] as string[])).filter((name) => name.toLowerCase().endsWith('.jar'));
  const hashes = new Map<string, string>();
  const ids = new Set<string>();
  const skipped: string[] = [];
  for (const name of jars) {
    const file = join(source, name);
    if (/^icecore/i.test(name)) { skipped.push(name); continue; }
    const fabric = options.loader === 'fabric' ? await fabricEnvironment(file) : undefined;
    if (fabric?.environment === 'client') { skipped.push(name); continue; }
    if (fabric?.id) ids.add(fabric.id);
    hashes.set(createHash('sha1').update(await readFile(file)).digest('hex'), name);
  }
  const onlyClient = await clientOnly(hashes);
  let copied = 0;
  for (const name of hashes.values()) {
    if (onlyClient.has(name)) { skipped.push(name); continue; }
    await copyFile(join(source, name), join(target, name));
    copied++;
  }
  // Mod settings travel too, so recipes and rules match what the player knows.
  const instance = hostingHelpers.instanceRoot(options.version, options.loader, options.profileId);
  for (const part of ['config', 'defaultconfigs', 'kubejs']) {
    if (existsSync(join(instance, part))) await cp(join(instance, part), join(folder, part), { recursive: true, force: true }).catch(() => undefined);
  }
  for (const name of jars) ids.add(name.toLowerCase().replace(/[-_ ].*$/, ''));
  const boosted = options.boost === false || (options.engine ?? 'mods') !== 'mods' ? [] : await boostMods(folder, options.version, options.loader, ids);
  note(`Mods: ${copied} on the server${skipped.length ? `, ${skipped.length} left out because they only work on the screen (${skipped.slice(0, 6).join(', ')}${skipped.length > 6 ? '…' : ''})` : ''}.`);
  if (boosted.length) note(`Speed-ups added for the server only: ${boosted.join(', ')}. Players do not need them.`);
}

// ---- The world, the host's own inventory and the settings.

const dashed = (uuid: string) => uuid.replace(/-/g, '').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');

/** Singleplayer keeps the host's inventory in level.dat; a server keeps it in playerdata. Moved over before starting. */
async function hostIntoServer(world: string, host: HostPlayer) {
  if (!host.uuid) return;
  const levelFile = join(world, 'level.dat');
  const playerFile = join(world, 'playerdata', `${dashed(host.uuid)}.dat`);
  try {
    const level = await stat(levelFile);
    const player = await stat(playerFile).catch(() => undefined);
    if (player && player.mtimeMs >= level.mtimeMs) return;
    const { root } = readNbt(await readFile(levelFile));
    const data = compoundAt(root, 'Data');
    const saved = data?.get('Player');
    if (saved?.type !== 10) return;
    await mkdir(join(world, 'playerdata'), { recursive: true });
    if (player) await copyFile(playerFile, `${playerFile}.icecore-old`);
    await writeFile(playerFile, writeNbt(saved.value));
    note('Your singleplayer inventory and position were moved to the server.');
  } catch (error) {
    note(`Your inventory could not be moved (${error instanceof Error ? error.message : error}). You start where the server puts new players.`);
  }
}

/** And back after stopping, so opening the world in singleplayer shows what the host did on the server. */
async function hostBackToWorld(world: string, host: HostPlayer) {
  if (!host.uuid) return;
  const levelFile = join(world, 'level.dat');
  const playerFile = join(world, 'playerdata', `${dashed(host.uuid)}.dat`);
  try {
    if (!existsSync(playerFile)) return;
    const level = readNbt(await readFile(levelFile));
    const data = compoundAt(level.root, 'Data');
    if (!data) return;
    data.set('Player', { type: 10, value: readNbt(await readFile(playerFile)).root });
    await copyFile(levelFile, join(world, 'level.dat.icecore-backup'));
    await writeFile(`${levelFile}.tmp`, writeNbt(level.root, level.name));
    await rename(`${levelFile}.tmp`, levelFile);
    note('Your inventory from the server is back in the singleplayer world.');
  } catch (error) {
    note(`Your server inventory stays in the server files (${error instanceof Error ? error.message : error}).`);
  }
}

async function levelGameMode(world: string) {
  try {
    const data = compoundAt(readNbt(await readFile(join(world, 'level.dat'))).root, 'Data');
    const mode = data?.get('GameType');
    const hardcore = data?.get('hardcore');
    const difficulty = data?.get('Difficulty');
    const modes = ['survival', 'creative', 'adventure', 'spectator'];
    const levels = ['peaceful', 'easy', 'normal', 'hard'];
    return {
      gamemode: mode?.type === 3 ? modes[mode.value] ?? 'survival' : 'survival',
      hardcore: hardcore?.type === 1 && hardcore.value === 1,
      difficulty: difficulty?.type === 1 ? levels[difficulty.value] ?? 'normal' : 'normal',
    };
  } catch {
    return { gamemode: 'survival', hardcore: false, difficulty: 'normal' };
  }
}

async function writeProperties(folder: string, world: string, options: HostOptions) {
  const file = join(folder, 'server.properties');
  const old = new Map<string, string>();
  for (const line of (await readFile(file, 'utf8').catch(() => '')).split(/\r?\n/)) {
    const at = line.indexOf('=');
    if (at > 0 && !line.startsWith('#')) old.set(line.slice(0, at), line.slice(at + 1));
  }
  const level = await levelGameMode(world);
  const view = Math.max(4, Math.min(32, options.viewDistance ?? 10));
  const set: Record<string, string> = {
    'server-port': String(options.port ?? 25565),
    'level-name': 'world',
    'online-mode': 'true',
    'white-list': 'true',
    'enforce-whitelist': 'true',
    motd: (options.motd ?? `${options.host.name}'s world`).replace(/[\r\n]/g, ' ').slice(0, 59),
    'max-players': String(Math.max(2, Math.min(50, options.maxPlayers ?? 10))),
    'view-distance': String(view),
    'simulation-distance': String(Math.min(view, 8)),
    gamemode: level.gamemode,
    difficulty: level.difficulty,
    hardcore: String(level.hardcore),
    'spawn-protection': '0',
    // Faster: chunks are written in the background, packets are only compressed when big, entities further away
    // are seen a bit later instead of sent every tick.
    'sync-chunk-writes': 'false',
    'network-compression-threshold': '512',
    'entity-broadcast-range-percentage': '90',
    'max-tick-time': '-1',
    'prevent-proxy-connections': 'false',
    'enable-status': 'true',
  };
  for (const [key, value] of Object.entries(set)) old.set(key, value);
  await writeFile(file, `# Written by ICECORE Client for "${options.world}"\n${[...old].map(([key, value]) => `${key}=${value}`).join('\n')}\n`);
}

export async function writeWhitelist(folder: string, players: HostPlayer[]) {
  const list = players.filter((player) => player.uuid).map((player) => ({ uuid: dashed(player.uuid!), name: player.name }));
  await writeFile(join(folder, 'whitelist.json'), JSON.stringify(list, null, 2));
}

/** Aikar's flags: the G1 settings most servers use, sized to the memory given. */
function jvmArgs(memoryMb: number) {
  const big = memoryMb >= 12288;
  return [
    `-Xms${memoryMb}M`, `-Xmx${memoryMb}M`, '-XX:+UseG1GC', '-XX:+ParallelRefProcEnabled', '-XX:MaxGCPauseMillis=200', '-XX:+UnlockExperimentalVMOptions',
    '-XX:+DisableExplicitGC', '-XX:+AlwaysPreTouch', `-XX:G1NewSizePercent=${big ? 40 : 30}`, `-XX:G1MaxNewSizePercent=${big ? 50 : 40}`,
    `-XX:G1HeapRegionSize=${big ? 16 : 8}M`, `-XX:G1ReservePercent=${big ? 15 : 20}`, '-XX:G1HeapWastePercent=5', '-XX:G1MixedGCCountTarget=4',
    `-XX:InitiatingHeapOccupancyPercent=${big ? 20 : 15}`, '-XX:G1MixedGCLiveThresholdPercent=90', '-XX:G1RSetUpdatingPauseTimePercent=5',
    '-XX:SurvivorRatio=32', '-XX:+PerfDisableSharedMem', '-XX:MaxTenuringThreshold=1', '-Dusing.aikars.flags=https://mcflags.emc.gs', '-Daikars.new.flags=true',
    '-Dfile.encoding=UTF-8',
  ];
}

const serverFolder = (options: { version: string; loader: Loader; profileId?: string }) => {
  const instance = hostingHelpers.instanceRoot(options.version, options.loader, options.profileId);
  const name = instance.split(/[\\/]/).filter(Boolean).pop() ?? `${options.version}-${options.loader}`;
  return join(hostingHelpers.gameRoot(), 'hosting', name);
};
export const worldFolder = (options: { version: string; loader: Loader; profileId?: string; world: string }) =>
  join(hostingHelpers.instanceRoot(options.version, options.loader, options.profileId), 'saves', options.world);

async function linkWorld(folder: string, world: string) {
  const link = join(folder, 'world');
  const info = await lstat(link).catch(() => undefined);
  if (info) {
    // Only a link is ever removed here: a real folder would be someone's world.
    if (!info.isSymbolicLink()) await rename(link, join(folder, `world-moved-${Date.now()}`));
    else await rm(link);
  }
  await symlink(world, link, process.platform === 'win32' ? 'junction' : 'dir');
}

// ---- Start, stop, restart, commands.

export async function startHosting(options: HostOptions) {
  if (child || ['preparing', 'starting', 'running', 'stopping'].includes(state.status)) throw new Error('A world is already hosted. Stop it first.');
  if (!options.eulaAccepted) throw new Error('Accept the Minecraft EULA to host a server.');
  if (!/^[^\\/:*?"<>|]{1,80}$/.test(options.world)) throw new Error('Invalid world.');
  const port = Math.round(options.port ?? 25565);
  if (port < 1024 || port > 65535) throw new Error('Pick a port between 1024 and 65535.');
  const world = worldFolder(options);
  if (!existsSync(join(world, 'level.dat'))) throw new Error('That world has no level.dat. Open it in singleplayer once.');
  lastOptions = { ...options, port };
  log = [];
  const memoryMb = Math.max(1024, Math.min(32768, Math.round(options.memoryMb ?? 4096)));
  const engine: Engine = isEngine(options.engine) ? options.engine : 'mods';
  lastOptions.engine = engine;
  update({ engine, status: 'preparing', step: 'Getting the server ready', world: options.world, version: options.version, loader: options.loader, profileId: options.profileId, port, startedAt: Date.now(), readyAt: undefined, players: [], router: undefined, memoryMb, error: undefined });
  try {
    const folder = serverFolder(options);
    await mkdir(folder, { recursive: true });
    const java = await javaFor(options.version);
    update({ step: 'Installing the server' });
    const launch = engine === 'mods'
      ? await prepareServer(folder, java, options.version, options.loader)
      : await prepareEngine(engine, folder, java, options.version, options.loader, { note, download, run, cacheRoot: join(hostingHelpers.gameRoot(), 'hosting', '.engines') });
    if (engineInfo(engine).mods) {
      update({ step: 'Copying mods' });
      await syncMods(folder, { ...options, engine });
    } else await rm(join(folder, 'mods'), { recursive: true, force: true });
    update({ step: 'Preparing the world' });
    await hostIntoServer(world, options.host);
    await linkWorld(folder, world);
    if (engineInfo(engine).plugins) await linkDimensions(folder, world, engine);
    else await unlinkDimensions(folder);
    await writeProperties(folder, world, { ...options, port });
    await writeFile(join(folder, 'eula.txt'), `# Accepted in ICECORE Client on ${new Date().toISOString()}\neula=true\n`);
    await writeWhitelist(folder, [options.host, ...options.allowed]);
    if (options.host.uuid) await writeFile(join(folder, 'ops.json'), JSON.stringify([{ uuid: dashed(options.host.uuid), name: options.host.name, level: 4, bypassesPlayerLimit: true }], null, 2));
    if (options.upnp !== false) {
      update({ step: 'Opening the port on the router' });
      await routerOpen(port);
    } else update({ router: { ok: false, problem: 'UPnP is off: forward the port in the router by hand.' } });
    update({ status: 'starting', step: 'Starting Minecraft server' });
    note(`Starting ${engine === 'mods' ? options.loader : engineInfo(engine).label} server for Minecraft ${options.version} with ${Math.round(memoryMb / 102.4) / 10} GB…`);
    const args = [...jvmArgs(memoryMb), ...launch];
    child = spawn(java, args, { cwd: folder, windowsHide: true });
    child.stdout.on('data', (chunk: Buffer) => { for (const line of chunk.toString('utf8').split('\n')) write(line); });
    child.stderr.on('data', (chunk: Buffer) => { for (const line of chunk.toString('utf8').split('\n')) write(line); });
    child.on('exit', (code) => void exited(code, world, options.host));
    child.on('error', (error) => { note(`Java could not start: ${error.message}`); });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    note(message);
    await closePort(port);
    update({ status: 'crashed', error: message, step: undefined });
    throw error;
  }
}

async function routerOpen(port: number) {
  try {
    const opened = await openPort(port, 'ICECORE hosted world');
    const cgnat = opened.external ? isPrivateAddress(opened.external) : false;
    update({ router: { ok: !cgnat, external: opened.external, local: opened.local, cgnat, problem: cgnat ? 'Your internet provider shares one public address between customers (CGNAT), so others cannot reach this computer directly. Ask the provider for a public IP.' : undefined } });
    note(cgnat ? `The router opened port ${port}, but its own address is private (${opened.external}): friends outside cannot reach it.` : `The router forwards port ${port} to this computer.`);
    clearInterval(renew);
    renew = setInterval(() => { void openPort(port, 'ICECORE hosted world').catch(() => undefined); }, 30 * 60 * 1000);
  } catch (error) {
    const problem = error instanceof Error ? error.message : String(error);
    update({ router: { ok: false, problem } });
    note(`${problem} Friends on the same Wi-Fi can still join.`);
  }
}

async function exited(code: number | null, world: string, host: HostPlayer) {
  child = undefined;
  clearInterval(renew);
  renew = undefined;
  const port = state.port;
  if (port) await closePort(port);
  const folder = lastOptions ? serverFolder(lastOptions) : undefined;
  const link = folder ? join(folder, 'world') : undefined;
  if (link && (await lstat(link).catch(() => undefined))?.isSymbolicLink()) await rm(link).catch(() => undefined);
  if (folder) await unlinkDimensions(folder).catch(() => undefined);
  await hostBackToWorld(world, host);
  const clean = state.status === 'stopping' || code === 0;
  note(clean ? 'The server stopped and the world is saved.' : `The server stopped unexpectedly (code ${code}). The console above shows why.`);
  update({ status: clean ? 'stopped' : 'crashed', players: [], step: undefined, error: clean ? undefined : state.error ?? `The server stopped with code ${code}.` });
}

export function stopHosting(): Promise<void> {
  if (stopping) return stopping;
  const current = child;
  if (!current) {
    update({ status: 'stopped', step: undefined });
    return Promise.resolve();
  }
  update({ status: 'stopping', step: 'Saving the world' });
  stopping = new Promise<void>((done) => {
    const kill = setTimeout(() => { note('The server did not stop in 60 seconds; closing it.'); current.kill(); }, 60000);
    const check = setInterval(() => {
      if (state.status === 'stopped' || state.status === 'crashed') { clearInterval(check); clearTimeout(kill); done(); }
    }, 200);
    current.stdin.write('stop\n');
  }).finally(() => { stopping = undefined; });
  return stopping;
}

export async function restartHosting() {
  const options = lastOptions;
  if (!options) throw new Error('Nothing was hosted yet.');
  await stopHosting();
  await startHosting(options);
}

export function hostingCommand(text: string) {
  const command = String(text).replace(/^\//, '').replace(/[\r\n]/g, ' ').trim().slice(0, 500);
  if (!command) return;
  if (!child || state.status !== 'running') throw new Error('The server is not running.');
  write(`> ${command}`);
  child.stdin.write(`${command}\n`);
}

/** New friends or code players while running: the list is written again and the server reads it. */
export async function allowPlayers(players: HostPlayer[]) {
  if (!lastOptions || !child) return;
  const known = new Set([lastOptions.host, ...lastOptions.allowed].map((player) => player.uuid?.replace(/-/g, '')));
  const fresh = players.filter((player) => player.uuid && !known.has(player.uuid.replace(/-/g, '')));
  if (!fresh.length) return;
  lastOptions.allowed.push(...fresh);
  await writeWhitelist(serverFolder(lastOptions), [lastOptions.host, ...lastOptions.allowed]);
  if (state.status === 'running') child.stdin.write('whitelist reload\n');
  note(`Can join now: ${fresh.map((player) => player.name).join(', ')}.`);
}

export function kickPlayer(name: string) {
  if (!/^\w{1,16}$/.test(name)) throw new Error('Invalid player.');
  hostingCommand(`kick ${name} The host removed you.`);
}

/** Closes the server when the launcher quits, so the world is saved. */
export async function shutdownHosting() {
  if (child) await stopHosting();
}

export const serverFolderFor = serverFolder;
export const hostingDownload = download;
