import { createHash } from 'node:crypto';
import { lstat, readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { crc32, deflateRawSync } from 'node:zlib';
import { app } from 'electron';
import { isSettingsFile, type PackSource } from './modpack-import';

type Loader = 'fabric' | 'forge' | 'neoforge';

/** What an .icepack holds: mods from Modrinth as links, everything else as files inside it. */
export interface IcepackResult {
  data: Buffer;
  /** Mods and packs found on Modrinth or CurseForge; they are downloaded when the pack is installed. */
  linked: number;
  /** Files put inside the pack. */
  included: number;
  /** Files left out: with an install code, mods on neither Modrinth nor CurseForge (or whose author blocks other apps) cannot travel. */
  skipped: string[];
}

type PackFile = { path: string; downloads: string[]; hashes: { sha1: string; sha512: string }; fileSize: number; env: { client: 'required'; server: 'required' } };
type ModrinthVersion = { files?: Array<{ url?: string; size?: number; hashes?: { sha1?: string; sha512?: string } }> };

const MAX_CODE_PACK = 8 * 1024 * 1024;
const MAX_FILE_PACK = 512 * 1024 * 1024;
const MAX_FILES = 3000;
/** Folders whose files may be found on Modrinth. */
const DOWNLOADABLE = [['mods', '.jar'], ['resourcepacks', '.zip'], ['shaderpacks', '.zip']] as const;
/** Things of the launcher itself, never part of a pack. */
const isLauncherFile = (name: string) => name.startsWith('icecore-boost-') || /^icecore-client-.*\.jar$/i.test(name);

/** A small ZIP writer: each file compressed on its own, with the list of files at the end. */
function zip(files: Array<{ name: string; data: Buffer }>) {
  const parts: Buffer[] = [];
  const directory: Buffer[] = [];
  let offset = 0;
  for (const { name, data } of files) {
    const packed = deflateRawSync(data, { level: 9 });
    const stored = packed.length >= data.length;
    const body = stored ? data : packed;
    const nameBytes = Buffer.from(name, 'utf8');
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // file names are UTF-8
    local.writeUInt16LE(stored ? 0 : 8, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(stored ? 0 : 8, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt32LE(offset, 42);
    parts.push(local, nameBytes, body);
    directory.push(central, nameBytes);
    offset += 30 + nameBytes.length + body.length;
  }
  const list = Buffer.concat(directory);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(list.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, list, end]);
}

/** Every file below a folder, as paths with "/". Links are skipped, so nothing outside the instance is read. */
async function walk(root: string, folder: string, found: string[]) {
  const entries = await readdir(join(root, folder), { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    const path = `${folder}/${entry.name}`;
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) await walk(root, path, found);
    else if (entry.isFile()) found.push(path);
    if (found.length > MAX_FILES) throw new Error('The instance has too many files for a pack.');
  }
}

/** CurseForge's fingerprint of a file: MurmurHash2 (seed 1) of its bytes without spaces, tabs and line breaks.
 * Worked out in place, without copying the file: Buffer.filter builds a JS array of every byte first, and a big mod
 * ran the launcher out of memory that way. */
export function curseForgeFingerprint(data: Uint8Array) {
  const blank = (byte: number) => byte === 9 || byte === 10 || byte === 13 || byte === 32;
  const m = 0x5bd1e995;
  let length = 0;
  for (let index = 0; index < data.length; index++) if (!blank(data[index])) length++;
  let hash = (1 ^ length) >>> 0;
  // Four kept bytes at a time, as they come.
  let k = 0, held = 0;
  for (let index = 0; index < data.length; index++) {
    const byte = data[index];
    if (blank(byte)) continue;
    k |= byte << (held * 8);
    if (++held < 4) continue;
    k = Math.imul(k, m);
    k ^= k >>> 24;
    k = Math.imul(k, m);
    hash = Math.imul(hash, m) ^ k;
    k = 0;
    held = 0;
  }
  // The last one to three bytes, the same way MurmurHash2 does its tail.
  if (held) { hash ^= k; hash = Math.imul(hash, m); }
  hash ^= hash >>> 13;
  hash = Math.imul(hash, m);
  hash ^= hash >>> 15;
  return hash >>> 0;
}
/** Finds mods elsewhere (CurseForge) by fingerprint: their download link, size and SHA-1. */
export type FindElsewhere = (fingerprints: number[]) => Promise<Array<{ fingerprint: number; size: number; sha1: string; url: string | null }>>;

/** Asks Modrinth which of these files it hosts, by their SHA-512. Without internet nothing is found. */
async function findOnModrinth(hashes: string[]) {
  const found = new Map<string, { url: string; size: number; sha1: string }>();
  for (let start = 0; start < hashes.length; start += 200) {
    const response = await fetch('https://api.modrinth.com/v2/version_files', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': `ICECORE/${app.getVersion()}` },
      body: JSON.stringify({ hashes: hashes.slice(start, start + 200), algorithm: 'sha512' }),
      redirect: 'error',
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw new Error(`Modrinth could not be asked about the mods (${response.status}).`);
    const versions = await response.json() as Record<string, ModrinthVersion>;
    for (const [hash, version] of Object.entries(versions)) {
      const file = version.files?.find((entry) => entry.hashes?.sha512 === hash);
      const url = file?.url && URL.canParse(file.url) ? new URL(file.url) : undefined;
      if (!file || url?.protocol !== 'https:' || url.hostname !== 'cdn.modrinth.com' || !file.hashes?.sha1 || !Number.isSafeInteger(file.size)) continue;
      found.set(hash, { url: url.href, size: file.size!, sha1: file.hashes.sha1 });
    }
  }
  return found;
}

/**
 * Builds an .icepack of an instance. For a file, mods that are not on Modrinth and all settings go inside it. For an
 * install code only Modrinth mods (as links) and text settings may go, so a code can never carry a program.
 */
export async function buildIcepack(root: string, name: string, version: string, loader: Loader, source: PackSource, findElsewhere?: FindElsewhere): Promise<IcepackResult> {
  if ((await lstat(root)).isSymbolicLink()) throw new Error('The instance folder cannot be a link.');
  const downloadable: Array<{ path: string; data: Buffer; sha512: string }> = [];
  for (const [folder, type] of DOWNLOADABLE) {
    const entries = await readdir(join(root, folder), { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.toLowerCase().endsWith(type) || isLauncherFile(entry.name)) continue;
      const data = await readFile(join(root, folder, entry.name));
      downloadable.push({ path: `${folder}/${entry.name}`, data, sha512: createHash('sha512').update(data).digest('hex') });
    }
  }
  const onModrinth = downloadable.length ? await findOnModrinth([...new Set(downloadable.map((file) => file.sha512))]) : new Map();
  // For a code, mods Modrinth does not have are looked for on CurseForge: the code then holds CurseForge's own link.
  const onCurseForge = new Map<string, { url: string; size: number; sha1: string }>();
  const missing = downloadable.filter((file) => !onModrinth.has(file.sha512));
  if (source === 'code' && findElsewhere && missing.length) {
    const prints = new Map<number, (typeof missing)[number]>();
    for (const file of missing) {
      prints.set(curseForgeFingerprint(file.data), file);
      // A breath between files, so the window keeps answering while a big instance is worked through.
      await new Promise((resolve) => setImmediate(resolve));
    }
    const found = await findElsewhere([...prints.keys()]).catch(() => []);
    for (const match of found) {
      const file = prints.get(match.fingerprint);
      if (!file || !match.url || match.size !== file.data.length) continue;
      // Only exactly this file: the same SHA-1 as the one in the instance.
      if (createHash('sha1').update(file.data).digest('hex') !== match.sha1) continue;
      onCurseForge.set(file.sha512, { url: match.url, size: match.size, sha1: match.sha1 });
    }
  }
  const index: PackFile[] = [];
  const inside: Array<{ name: string; data: Buffer }> = [];
  const skipped: string[] = [];
  for (const file of downloadable) {
    const found = onModrinth.get(file.sha512) ?? onCurseForge.get(file.sha512);
    if (found && found.size === file.data.length) {
      index.push({ path: file.path, downloads: [found.url], hashes: { sha1: found.sha1, sha512: file.sha512 }, fileSize: file.data.length, env: { client: 'required', server: 'required' } });
    } else if (source === 'file') inside.push({ name: `overrides/${file.path}`, data: file.data });
    else skipped.push(file.path);
  }
  const settings: string[] = [];
  for (const folder of ['config', 'defaultconfigs']) await walk(root, folder, settings);
  if (await lstat(join(root, 'options.txt')).then((info) => info.isFile(), () => false)) settings.push('options.txt');
  for (const path of settings) {
    // A code only takes text settings; other files in config stay on this computer.
    if (source === 'code' && !isSettingsFile(path)) continue;
    inside.push({ name: `overrides/${path}`, data: await readFile(join(root, ...path.split('/'))) });
  }
  const manifest = {
    formatVersion: 1,
    game: 'minecraft',
    versionId: '1',
    name,
    summary: `Made with ICECORE ${app.getVersion()}`,
    files: index,
    dependencies: { minecraft: version, [loader === 'fabric' ? 'fabric-loader' : loader]: '*' },
  };
  const data = zip([{ name: 'icepack.json', data: Buffer.from(JSON.stringify(manifest, null, 2)) }, ...inside]);
  const limit = source === 'code' ? MAX_CODE_PACK : MAX_FILE_PACK;
  if (data.length > limit) throw new Error(source === 'code' ? 'The settings of this instance are over 8 MB, which is too much for an install code. Save it as a file instead.' : 'The pack would be over 512 MB.');
  return { data, linked: index.length, included: inside.length, skipped };
}
