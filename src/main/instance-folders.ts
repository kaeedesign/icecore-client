import { app } from 'electron';
import { lstat, mkdir, readlink, rename, rm, symlink } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';

/** Instances live in easy to find folders with their own name: ICECORE/profiles/<name>. */
export const profilesRoot = () => join(app.getPath('appData'), 'ICECORE', 'profiles');

const reserved = /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i;

export function isFolderName(name: unknown): name is string {
  return typeof name === 'string' && name.length > 0 && name.length <= 60 && name !== '.' && name !== '..'
    && !/[\\/:*?"<>|\u0000-\u001f]/.test(name) && !/^\s|[. ]$/.test(name) && !reserved.test(name);
}

export const profilePath = (folder: string) => {
  if (!isFolderName(folder)) throw new Error('Invalid instance folder.');
  return join(profilesRoot(), folder);
};

const info = (path: string) => lstat(path).catch((error: NodeJS.ErrnoException) => {
  if (error.code === 'ENOENT') return undefined;
  throw error;
});

/** A free folder name made from the name of the instance. */
export async function freeFolder(name: string, taken: string[]) {
  let base = name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '').slice(0, 45).replace(/[. ]+$/, '');
  if (!isFolderName(base)) base = `Instance ${base}`.trim();
  const used = new Set(taken.map((folder) => folder.toLowerCase()));
  for (let number = 1; ; number++) {
    const folder = number === 1 ? base : `${base} (${number})`;
    if (!used.has(folder.toLowerCase()) && !await info(join(profilesRoot(), folder))) return folder;
  }
}

/**
 * Moves an instance from its old place and returns its new folder. The old place keeps a link, so older launcher
 * versions and saved paths still work. Nothing is ever copied or deleted: it is moved completely, or not at all.
 */
export async function moveToProfiles(oldPath: string, name: string, taken: string[]): Promise<string> {
  await mkdir(profilesRoot(), { recursive: true });
  const old = await info(oldPath);
  if (old?.isSymbolicLink()) {
    // Moved before, but the launcher closed before it could remember that.
    const target = resolve(dirname(oldPath), await readlink(oldPath));
    const folder = relative(profilesRoot(), target);
    if (isFolderName(folder) && !taken.some((other) => other.toLowerCase() === folder.toLowerCase()) && (await info(target))?.isDirectory()) return folder;
    throw new Error('This instance is already linked to another place.');
  }
  const folder = await freeFolder(name, taken);
  const next = profilePath(folder);
  if (!old) {
    await mkdir(next);
    return folder;
  }
  if (!old.isDirectory()) throw new Error('This instance is not a folder.');
  await rename(oldPath, next);
  await symlink(next, oldPath, process.platform === 'win32' ? 'junction' : 'dir').catch((error: unknown) => console.warn('Instance link:', error));
  return folder;
}

/** Removes the link that was left at the old place. */
export async function removeOldLink(oldPath: string) {
  if ((await info(oldPath))?.isSymbolicLink()) await rm(oldPath);
}
