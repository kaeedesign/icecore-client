// Two safety nets that work by themselves:
// - World time machine: after a session, every world that was played is copied, and the last few copies can be restored.
// - Last working mods: after a session that ended well, the launcher remembers which mods were on, so after a crash it can
//   go back to exactly that set in one click.
import { cp, mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';

const KEEP_PER_WORLD = 5;
/** Bigger worlds are not copied after every session; that would fill the disk and take long. */
const MAX_WORLD_BYTES = 3 * 1024 * 1024 * 1024;

const backupRoot = (folder: string) => join(folder, 'icecore-backups', 'worlds');
const validName = (name: unknown): name is string => typeof name === 'string' && name !== '' && name !== '.' && name !== '..' && basename(name) === name && !/[\\/:*?"<>|]/.test(name);

async function folderSize(path: string, limit: number): Promise<number> {
  let total = 0;
  const walk = async (folder: string) => {
    for (const entry of await readdir(folder, { withFileTypes: true }).catch(() => [])) {
      if (total > limit) return;
      const inner = join(folder, entry.name);
      if (entry.isDirectory()) await walk(inner);
      else if (entry.isFile()) total += (await stat(inner).catch(() => undefined))?.size ?? 0;
    }
  };
  await walk(path);
  return total;
}

/** The newest change inside a world: level.dat is written on every save, region files while playing. */
async function lastChange(world: string) {
  let newest = 0;
  for (const name of ['level.dat', 'region', 'playerdata', 'DIM-1', 'DIM1']) {
    const info = await stat(join(world, name)).catch(() => undefined);
    if (info && info.mtimeMs > newest) newest = info.mtimeMs;
  }
  return newest;
}

const stamp = (time: number) => new Date(time).toISOString().replace(/[:T]/g, '-').replace(/\..*$/, '');

async function copyWorld(folder: string, world: string, label = '') {
  const source = join(folder, 'saves', world);
  const size = await folderSize(source, MAX_WORLD_BYTES);
  if (size > MAX_WORLD_BYTES) return false;
  const target = join(backupRoot(folder), world, `${stamp(Date.now())}${label}`);
  await mkdir(join(backupRoot(folder), world), { recursive: true });
  // The lock belongs to a running game, not to the world.
  await cp(source, `${target}.part`, { recursive: true, filter: (path) => basename(path) !== 'session.lock' });
  await rename(`${target}.part`, target);
  const kept = (await readdir(join(backupRoot(folder), world))).filter((name) => !name.endsWith('.part')).sort().reverse();
  for (const old of kept.slice(KEEP_PER_WORLD)) await rm(join(backupRoot(folder), world, old), { recursive: true, force: true });
  return true;
}

/** Copies every world that changed since the game started. Returns the names of the worlds copied. */
export async function backUpPlayedWorlds(folder: string, since: number) {
  const copied: string[] = [];
  for (const entry of await readdir(join(folder, 'saves'), { withFileTypes: true }).catch(() => [])) {
    if (!entry.isDirectory() || !validName(entry.name)) continue;
    if (await lastChange(join(folder, 'saves', entry.name)) < since) continue;
    try {
      if (await copyWorld(folder, entry.name)) copied.push(entry.name);
    } catch (error) {
      console.warn('World backup failed:', entry.name, error);
    }
  }
  return copied;
}

export type WorldBackup = { id: string; time: number; size: number; beforeRestore: boolean };
export type WorldWithBackups = { world: string; backups: WorldBackup[] };

const timeOf = (id: string) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})-(\d{2})-(\d{2})-(\d{2})/.exec(id);
  return match ? Date.UTC(+match[1], +match[2] - 1, +match[3], +match[4], +match[5], +match[6]) : 0;
};

export async function listWorldBackups(folder: string): Promise<WorldWithBackups[]> {
  const worlds = new Set<string>();
  for (const entry of await readdir(join(folder, 'saves'), { withFileTypes: true }).catch(() => [])) if (entry.isDirectory()) worlds.add(entry.name);
  for (const entry of await readdir(backupRoot(folder), { withFileTypes: true }).catch(() => [])) if (entry.isDirectory()) worlds.add(entry.name);
  const result: WorldWithBackups[] = [];
  for (const world of [...worlds].sort((left, right) => left.localeCompare(right))) {
    const ids = (await readdir(join(backupRoot(folder), world)).catch(() => [] as string[])).filter((name) => !name.endsWith('.part')).sort().reverse();
    const backups = await Promise.all(ids.map(async (id) => ({ id, time: timeOf(id), size: await folderSize(join(backupRoot(folder), world, id), Infinity), beforeRestore: id.endsWith('-before-restore') })));
    result.push({ world, backups });
  }
  return result;
}

export async function backUpWorldNow(folder: string, world: unknown) {
  if (!validName(world)) throw new Error('Invalid world.');
  if (!await copyWorld(folder, world)) throw new Error('This world is bigger than 3 GB, so it is not copied by the launcher.');
}

/** Puts a copy back. The world as it is now is copied first, so a restore can itself be undone. */
export async function restoreWorldBackup(folder: string, world: unknown, id: unknown) {
  if (!validName(world) || !validName(id)) throw new Error('Invalid backup.');
  const source = join(backupRoot(folder), world, id);
  if (!(await stat(source).catch(() => undefined))?.isDirectory()) throw new Error('That backup no longer exists.');
  const current = join(folder, 'saves', world);
  if (await stat(current).catch(() => undefined)) {
    await copyWorld(folder, world, '-before-restore');
    await rm(current, { recursive: true, force: true });
  }
  await mkdir(join(folder, 'saves'), { recursive: true });
  await cp(source, current, { recursive: true });
}

// ---- Last working mods

const workingFile = (folder: string) => join(folder, 'icecore-last-working.json');
type Working = { time: number; mods: string[] };

const enabledJars = async (folder: string, builtIn: (name: string) => boolean) =>
  (await readdir(join(folder, 'mods')).catch(() => [] as string[])).filter((name) => name.toLowerCase().endsWith('.jar') && !builtIn(name)).sort();

export async function rememberWorkingMods(folder: string, builtIn: (name: string) => boolean) {
  const saved: Working = { time: Date.now(), mods: await enabledJars(folder, builtIn) };
  await writeFile(workingFile(folder), JSON.stringify(saved));
}

export type WorkingChanges = { time: number; added: string[]; switchedOff: string[]; gone: string[] };

/** What differs from the last set that worked: mods added or switched on since, and mods switched off or deleted since. */
export async function workingChanges(folder: string, builtIn: (name: string) => boolean): Promise<WorkingChanges | null> {
  let saved: Working;
  try {
    saved = JSON.parse(await readFile(workingFile(folder), 'utf8')) as Working;
    if (!Array.isArray(saved.mods)) return null;
  } catch {
    return null;
  }
  const on = new Set(await enabledJars(folder, builtIn));
  const present = new Set(await readdir(join(folder, 'mods')).catch(() => [] as string[]));
  const was = new Set(saved.mods);
  return {
    time: saved.time,
    added: [...on].filter((name) => !was.has(name)),
    switchedOff: saved.mods.filter((name) => !on.has(name) && present.has(`${name}.disabled`)),
    gone: saved.mods.filter((name) => !on.has(name) && !present.has(`${name}.disabled`)),
  };
}

/** Back to the last set that worked: new mods are switched off (not deleted), mods that were on are switched on again. */
export async function restoreWorkingMods(folder: string, builtIn: (name: string) => boolean) {
  const changes = await workingChanges(folder, builtIn);
  if (!changes) throw new Error('The launcher has not seen this instance work yet.');
  const mods = join(folder, 'mods');
  for (const name of changes.added) await rename(join(mods, name), join(mods, `${name}.disabled`));
  for (const name of changes.switchedOff) await rename(join(mods, `${name}.disabled`), join(mods, name));
  return changes;
}
