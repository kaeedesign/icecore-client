import { shell } from 'electron';
import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { cp, lstat, mkdir, open, readFile, readdir, realpath, rename, rm, stat, writeFile } from 'node:fs/promises';
import { basename, extname, isAbsolute, join, relative } from 'node:path';

/** The files of one instance, shown and edited in the launcher. Paths are relative to the instance, with "/". */
export interface InstanceFile {
  name: string;
  folder: boolean;
  /** Bytes, or how many things a folder holds. */
  size: number;
  created: number;
  modified: number;
}

export type InstanceFileContent =
  | { kind: 'text'; text: string; modified: number }
  | { kind: 'image'; url: string }
  | { kind: 'other'; reason: string };

const MAX_TEXT = 2 * 1024 * 1024;
const MAX_IMAGE = 16 * 1024 * 1024;
const MAX_ENTRIES = 3000;
const images = new Map([['.png', 'image/png'], ['.jpg', 'image/jpeg'], ['.jpeg', 'image/jpeg'], ['.gif', 'image/gif'], ['.webp', 'image/webp']]);
const reservedName = /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i;

function checkName(name: unknown): string {
  if (typeof name !== 'string' || !name.trim() || name.length > 200 || name === '.' || name === '..'
    // eslint-disable-next-line no-control-regex
    || /[\\/:*?"<>|\u0000-\u001f]/.test(name) || /[. ]$/.test(name) || reservedName.test(name)) throw new Error('This name cannot be used.');
  return name;
}

const isInside = (root: string, path: string) => {
  const way = relative(root, path);
  return way === '' || (!isAbsolute(way) && way !== '..' && !/^\.\.[\\/]/.test(way));
};

/** The real place of a path. Nothing outside of the instance can be reached, also not through links. */
async function locate(root: string, path: unknown) {
  if (typeof path !== 'string') throw new Error('Invalid path.');
  const parts = path.split('/').filter(Boolean);
  for (const part of parts) if (part === '.' || part === '..' || /[\\:\u0000]/.test(part)) throw new Error('Invalid path.');
  const target = join(root, ...parts);
  const [realRoot, realTarget] = await Promise.all([realpath(root), realpath(target)]).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') throw new Error('This file is no longer there.');
    throw error;
  });
  if (!isInside(realRoot, realTarget)) throw new Error('This is outside of the instance.');
  return target;
}

/** Something that may be changed: never the instance folder itself. */
async function locateEntry(root: string, path: unknown) {
  const target = await locate(root, path);
  if (relative(root, target) === '') throw new Error('The instance folder itself cannot be changed here.');
  if ((await lstat(target)).isSymbolicLink()) throw new Error('Links cannot be changed here.');
  return target;
}

async function mustBeFree(path: string) {
  const taken = await lstat(path).then(() => true, () => false);
  if (taken) throw new Error(`${basename(path)} already exists.`);
}

export async function listFiles(root: string, path: string): Promise<InstanceFile[]> {
  await mkdir(root, { recursive: true });
  const directory = await locate(root, path);
  const children = (await readdir(directory, { withFileTypes: true })).slice(0, MAX_ENTRIES);
  const files = await Promise.all(children.map(async (entry): Promise<InstanceFile | undefined> => {
    const child = join(directory, entry.name);
    try {
      const info = await stat(child);
      const size = info.isDirectory() ? (await readdir(child).catch(() => [])).length : info.size;
      return { name: entry.name, folder: info.isDirectory(), size, created: info.birthtimeMs, modified: info.mtimeMs };
    } catch {
      // Removed in this moment, or not readable.
      return undefined;
    }
  }));
  return files.filter((file) => file !== undefined);
}

export async function readFileContent(root: string, path: string): Promise<InstanceFileContent> {
  const target = await locate(root, path);
  const info = await stat(target);
  if (!info.isFile()) throw new Error('This is not a file.');
  const type = images.get(extname(target).toLowerCase());
  if (type) {
    if (info.size > MAX_IMAGE) return { kind: 'other', reason: 'This picture is too large to show here.' };
    return { kind: 'image', url: `data:${type};base64,${(await readFile(target)).toString('base64')}` };
  }
  if (info.size > MAX_TEXT) return { kind: 'other', reason: 'This file is too large to edit here (over 2 MB).' };
  const data = await readFile(target);
  if (data.includes(0)) return { kind: 'other', reason: 'This is not a text file, so it cannot be edited here.' };
  try {
    return { kind: 'text', text: new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(data), modified: info.mtimeMs };
  } catch {
    // Saving it as UTF-8 would damage it.
    return { kind: 'other', reason: 'This is not a text file, so it cannot be edited here.' };
  }
}

/** Saves a file. Says "changed" when somebody else, like the game, wrote it in the meantime. */
export async function writeFileContent(root: string, path: string, text: string, modified: number, force = false): Promise<{ changed: true } | { changed: false; modified: number }> {
  if (typeof text !== 'string' || Buffer.byteLength(text) > MAX_TEXT * 2) throw new Error('This file is too large.');
  const target = await locateEntry(root, path);
  const info = await stat(target);
  if (!info.isFile()) throw new Error('This is not a file.');
  if (!force && info.mtimeMs !== modified) return { changed: true };
  const staging = `${target}.${randomUUID().slice(0, 8)}.tmp`;
  try {
    await writeFile(staging, text, { flag: 'wx', mode: info.mode });
    await rename(staging, target);
  } finally {
    await rm(staging, { force: true }).catch(() => undefined);
  }
  return { changed: false, modified: (await stat(target)).mtimeMs };
}

export async function createEntry(root: string, path: string, name: string, folder: boolean) {
  const target = join(await locate(root, path), checkName(name));
  await mustBeFree(target);
  if (folder) await mkdir(target);
  else await (await open(target, 'wx')).close();
}

export async function renameEntry(root: string, path: string, name: string) {
  const target = await locateEntry(root, path);
  const next = join(target, '..', checkName(name));
  // Changing only the case of letters is the same file for Windows.
  if (next.toLowerCase() !== target.toLowerCase()) await mustBeFree(next);
  await rename(target, next);
}

/** Moves things to the recycle bin, so a mistake can be undone. */
export async function trashEntries(root: string, paths: string[]) {
  if (!Array.isArray(paths) || paths.length > MAX_ENTRIES) throw new Error('Invalid files.');
  const targets = [];
  for (const path of paths) targets.push(await locateEntry(root, path));
  for (const target of targets) await shell.trashItem(target);
}

export async function addFiles(root: string, path: string, sources: string[]) {
  if (!Array.isArray(sources) || !sources.length || sources.length > 500 || sources.some((source) => typeof source !== 'string' || !isAbsolute(source))) throw new Error('Invalid files.');
  const directory = await locate(root, path);
  const realDirectory = await realpath(directory);
  const jobs = [];
  for (const source of sources) {
    const target = join(directory, checkName(basename(source)));
    await mustBeFree(target);
    if (isInside(await realpath(source), realDirectory)) throw new Error('A folder cannot be copied into itself.');
    jobs.push({ source, target });
  }
  for (const { source, target } of jobs) await cp(source, target, { recursive: true, errorOnExist: true, force: false, mode: constants.COPYFILE_EXCL });
}

export async function showInFolder(root: string, path: string) {
  const target = await locate(root, path);
  const error = await shell.openPath(target);
  if (error) throw new Error(`Could not open the folder: ${error}`);
}
