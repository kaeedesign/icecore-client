import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, isAbsolute, join } from 'node:path';
import { tmpdir } from 'node:os';
import { open as openZip, readAllEntries, readEntry } from '@xmcl/unzip';
import type { LauncherSettings } from './state';

type Loader = LauncherSettings['loader'];
type ZipEntry = Awaited<ReturnType<typeof readAllEntries>>[number];
type PackFormat = 'ICECORE' | 'Modrinth' | 'CurseForge' | 'Prism/MultiMC';

export interface ModpackPreview {
  format: PackFormat;
  name: string;
  version: string;
  loader: Loader;
}

interface PlannedFile {
  path: string;
  localEntry?: string;
  urls?: string[];
  size?: number;
  sha1?: string;
  sha512?: string;
  curseForgeFile?: { projectId: number; fileId: number };
}

interface PackPlan {
  preview: ModpackPreview;
  files: PlannedFile[];
}

export interface PreparedModpack {
  preview: ModpackPreview;
  stagingDirectory: string;
}

const maxArchiveBytes = 512 * 1024 * 1024;

/**
 * Packs from an install code are made by somebody else, so they may only bring mods from Modrinth (by link and
 * checksum) and plain settings files. The Community server checks the same rules.
 */
export type PackSource = 'file' | 'code';
const codeDownloadPath = /^(mods|resourcepacks|shaderpacks)\/[^/]+\.(jar|zip)$/i;
const settingsFolders = ['config/', 'defaultconfigs/'];
const settingsText = /\.(json|json5|toml|cfg|conf|txt|properties|yml|yaml|snbt|ini|csv|nbt)$/i;
export const isSettingsFile = (path: string) => path === 'options.txt' || (settingsFolders.some((folder) => path.startsWith(folder)) && settingsText.test(path));
const maxFileBytes = 512 * 1024 * 1024;
const maxTotalBytes = 2 * 1024 * 1024 * 1024;
const maxEntries = 10_000;
const maxFiles = 2_000;
const allowedDownloadHosts = new Set([
  'cdn.modrinth.com',
  'github.com',
  'raw.githubusercontent.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
  'gitlab.com',
  'storage.googleapis.com',
  'edge.forgecdn.net',
  'mediafilez.forgecdn.net',
  'media.forgecdn.net',
]);

function safePackPath(value: unknown) {
  if (typeof value !== 'string' || value.length > 512 || value.includes('\0')) throw new Error('The modpack contains an invalid file path.');
  const normalized = value.replace(/\\/g, '/');
  if (!normalized || normalized.startsWith('/') || /^[a-z]:/i.test(normalized)) throw new Error('The modpack contains an absolute file path.');
  const parts = normalized.split('/').filter(Boolean);
  if (!parts.length || parts.some((part) => part === '.' || part === '..' || part.includes(':') || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part))) {
    throw new Error('The modpack contains an unsafe file path.');
  }
  return parts.join('/');
}

function isSymbolicLink(entry: ZipEntry) {
  const attributes = (entry as ZipEntry & { externalFileAttributes?: number }).externalFileAttributes ?? 0;
  return (((attributes >>> 16) & 0o170000) === 0o120000);
}

async function openPackArchive(sourcePath: string) {
  if (typeof sourcePath !== 'string' || !isAbsolute(sourcePath) || !['.icepack', '.mrpack', '.zip'].includes(extname(sourcePath).toLowerCase())) {
    throw new Error('Choose an .icepack, a Modrinth .mrpack or a launcher-export .zip file.');
  }
  const info = await (await import('node:fs/promises')).stat(sourcePath);
  if (!info.isFile() || info.size < 4 || info.size > maxArchiveBytes) throw new Error('Modpack archive must be between 4 bytes and 512 MB.');
  const zip = await openZip(sourcePath, { lazyEntries: true, autoClose: false });
  try {
    const entries = await readAllEntries(zip);
    if (!entries.length || entries.length > maxEntries) throw new Error('The modpack has too many archive entries.');
    let totalSize = 0;
    for (const entry of entries) {
      if (isSymbolicLink(entry)) throw new Error('The modpack contains a symbolic link.');
      if (entry.uncompressedSize > maxFileBytes) throw new Error('A modpack file exceeds the 512 MB limit.');
      totalSize += entry.uncompressedSize;
      if (totalSize > maxTotalBytes) throw new Error('The modpack expands beyond the 2 GB limit.');
    }
    return { zip, entries };
  } catch (error) {
    zip.close();
    throw error;
  }
}

async function readJsonEntry(zip: Awaited<ReturnType<typeof openZip>>, entry: ZipEntry, label: string) {
  if (entry.uncompressedSize > 2 * 1024 * 1024) throw new Error(`${label} is too large.`);
  try {
    return JSON.parse((await readEntry(zip, entry)).toString('utf8')) as Record<string, unknown>;
  } catch {
    throw new Error(`${label} is invalid JSON.`);
  }
}

function validVersion(value: unknown, requestedVersions: string[]) {
  if (typeof value !== 'string' || !requestedVersions.includes(value)) throw new Error(`This modpack targets an unsupported Minecraft version (${String(value ?? 'unknown')}).`);
  return value;
}

function validPackName(value: unknown) {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!name || name.length > 80 || /[\u0000-\u001f]/.test(name)) throw new Error('The modpack has an invalid name.');
  return name;
}

function modrinthLoader(dependencies: unknown): Loader {
  if (!dependencies || typeof dependencies !== 'object') throw new Error('The Modrinth pack has no loader information.');
  const values = dependencies as Record<string, unknown>;
  if (typeof values['fabric-loader'] === 'string') return 'fabric';
  if (typeof values.forge === 'string') return 'forge';
  if (typeof values.neoforge === 'string') return 'neoforge';
  if (typeof values['quilt-loader'] === 'string') throw new Error('Quilt modpacks are not supported by this launcher yet.');
  throw new Error('The Modrinth pack does not specify a supported mod loader.');
}

function curateCurseForgeLoader(value: unknown): Loader {
  if (typeof value !== 'string') throw new Error('The CurseForge pack has no loader information.');
  if (value.startsWith('fabric-')) return 'fabric';
  if (value.startsWith('forge-')) return 'forge';
  if (value.startsWith('neoforge-')) return 'neoforge';
  if (value.startsWith('quilt-')) throw new Error('Quilt modpacks are not supported by this launcher yet.');
  throw new Error(`Unsupported CurseForge loader: ${value}.`);
}

function prismComponents(pack: Record<string, unknown>) {
  if (!Array.isArray(pack.components)) throw new Error('The Prism/MultiMC archive has no component list.');
  let version: unknown;
  let loader: Loader | undefined;
  for (const component of pack.components) {
    if (!component || typeof component !== 'object') continue;
    const { uid, version: componentVersion } = component as { uid?: unknown; version?: unknown };
    if (uid === 'net.minecraft') version = componentVersion;
    else if (uid === 'net.fabricmc.fabric-loader') loader = 'fabric';
    else if (uid === 'net.minecraftforge') loader = 'forge';
    else if (uid === 'net.neoforged') loader = 'neoforge';
    else if (uid === 'org.quiltmc.quilt-loader') throw new Error('Quilt modpacks are not supported by this launcher yet.');
  }
  if (typeof version !== 'string' || !loader) throw new Error('The Prism/MultiMC archive must include Minecraft and a supported mod loader.');
  return { version, loader };
}

function addLocalOverrides(entries: ZipEntry[], files: Map<string, PlannedFile>, prefix: string) {
  for (const entry of entries) {
    if (entry.fileName.endsWith('/')) continue;
    if (!entry.fileName.startsWith(prefix)) continue;
    const relativePath = safePackPath(entry.fileName.slice(prefix.length));
    files.set(relativePath, { path: relativePath, localEntry: entry.fileName, size: entry.uncompressedSize });
  }
}

async function parsePack(zip: Awaited<ReturnType<typeof openZip>>, entries: ZipEntry[], requestedVersions: string[], source: PackSource = 'file'): Promise<PackPlan> {
  const files = new Map<string, PlannedFile>();
  const byName = new Map(entries.map((entry) => [entry.fileName, entry]));
  // An .icepack is laid out like a Modrinth pack, with its own index name.
  const icepackEntry = byName.get('icepack.json');
  const modrinthEntry = icepackEntry ?? byName.get('modrinth.index.json');
  if (source === 'code') {
    if (!icepackEntry) throw new Error('This install code does not hold an .icepack.');
    for (const entry of entries) {
      if (entry.fileName.endsWith('/') || entry.fileName === 'icepack.json') continue;
      const path = safePackPath(entry.fileName);
      if (!path.startsWith('overrides/') || !isSettingsFile(path.slice('overrides/'.length))) throw new Error(`${path} cannot come with an install code.`);
    }
  }
  if (modrinthEntry) {
    const index = await readJsonEntry(zip, modrinthEntry, icepackEntry ? 'Pack index' : 'Modrinth pack index');
    if (index.formatVersion !== 1 || index.game !== 'minecraft') throw new Error('Unsupported Modrinth modpack format.');
    const dependencies = index.dependencies as Record<string, unknown> | undefined;
    const preview: ModpackPreview = {
      format: icepackEntry ? 'ICECORE' : 'Modrinth',
      name: validPackName(index.name),
      version: validVersion(dependencies?.minecraft, requestedVersions),
      loader: modrinthLoader(dependencies),
    };
    if (!Array.isArray(index.files) || index.files.length > maxFiles) throw new Error('The Modrinth pack has too many files.');
    let downloadBytes = 0;
    for (const rawFile of index.files) {
      if (!rawFile || typeof rawFile !== 'object') throw new Error('The Modrinth pack contains an invalid file record.');
      const file = rawFile as { path?: unknown; downloads?: unknown; fileSize?: unknown; hashes?: unknown; env?: { client?: unknown } };
      if (file.env?.client === 'unsupported') continue;
      if (file.env?.client !== undefined && !['required', 'optional'].includes(String(file.env.client))) throw new Error('The Modrinth pack contains an invalid client environment.');
      const relativePath = safePackPath(file.path);
      const size = Number(file.fileSize);
      if (!Number.isSafeInteger(size) || size < 1 || size > maxFileBytes) throw new Error(`Invalid file size for ${relativePath}.`);
      downloadBytes += size;
      if (downloadBytes > maxTotalBytes) throw new Error('Modrinth pack downloads exceed the 2 GB limit.');
      const hashes = file.hashes && typeof file.hashes === 'object' ? file.hashes as Record<string, unknown> : {};
      const sha1 = typeof hashes.sha1 === 'string' && /^[a-f0-9]{40}$/i.test(hashes.sha1) ? hashes.sha1.toLowerCase() : undefined;
      const sha512 = typeof hashes.sha512 === 'string' && /^[a-f0-9]{128}$/i.test(hashes.sha512) ? hashes.sha512.toLowerCase() : undefined;
      if (!sha1 && !sha512) throw new Error(`No valid checksum was provided for ${relativePath}.`);
      if (!Array.isArray(file.downloads) || !file.downloads.length || file.downloads.length > 8 || file.downloads.some((url) => typeof url !== 'string')) {
        throw new Error(`No valid download URL was provided for ${relativePath}.`);
      }
      if (source === 'code') {
        if (!codeDownloadPath.test(relativePath) || !sha512) throw new Error(`${relativePath} cannot come with an install code.`);
        // A code only links to Modrinth and CurseForge, and every file is checked against its SHA-512.
        for (const link of file.downloads as string[]) if (!['cdn.modrinth.com', 'edge.forgecdn.net', 'mediafilez.forgecdn.net', 'media.forgecdn.net'].includes(new URL(link).hostname)) throw new Error(`${relativePath} must come from Modrinth or CurseForge.`);
      }
      files.set(relativePath, { path: relativePath, urls: file.downloads as string[], size, sha1, sha512 });
    }
    addLocalOverrides(entries, files, 'overrides/');
    addLocalOverrides(entries, files, 'client-overrides/');
    files.delete('');
    return { preview, files: [...files.values()] };
  }

  const curseForgeEntry = byName.get('manifest.json');
  if (curseForgeEntry) {
    const manifest = await readJsonEntry(zip, curseForgeEntry, 'CurseForge manifest');
    if (!manifest.minecraft || typeof manifest.minecraft !== 'object' || !Array.isArray(manifest.files)) throw new Error('This ZIP is not a CurseForge Minecraft modpack export.');
    const minecraft = manifest.minecraft as { version?: unknown; modLoaders?: unknown };
    if (!Array.isArray(minecraft.modLoaders)) throw new Error('The CurseForge manifest has no mod loader information.');
    const selectedLoader = (minecraft.modLoaders as Array<{ id?: unknown; primary?: unknown }>).find((loader) => loader?.primary === true)
      ?? (minecraft.modLoaders as Array<{ id?: unknown }>)[0];
    const preview: ModpackPreview = {
      format: 'CurseForge',
      name: validPackName(manifest.name),
      version: validVersion(minecraft.version, requestedVersions),
      loader: curateCurseForgeLoader(selectedLoader?.id),
    };
    if (manifest.files.length > maxFiles) throw new Error('The CurseForge pack has too many files.');
    for (const rawFile of manifest.files) {
      if (!rawFile || typeof rawFile !== 'object') throw new Error('The CurseForge pack contains an invalid file record.');
      const file = rawFile as { projectID?: unknown; fileID?: unknown; required?: unknown };
      if (file.required === false) continue;
      const projectId = Number(file.projectID);
      const fileId = Number(file.fileID);
      if (!Number.isSafeInteger(projectId) || projectId < 1 || !Number.isSafeInteger(fileId) || fileId < 1) throw new Error('The CurseForge manifest contains an invalid project or file ID.');
      files.set(`curseforge/${projectId}/${fileId}`, { path: `curseforge/${projectId}/${fileId}`, curseForgeFile: { projectId, fileId } });
    }
    const overrides = typeof manifest.overrides === 'string' ? safePackPath(manifest.overrides) : 'overrides';
    addLocalOverrides(entries, files, `${overrides}/`);
    files.delete('');
    return { preview, files: [...files.values()] };
  }

  const prismEntry = byName.get('mmc-pack.json');
  if (prismEntry) {
    const pack = await readJsonEntry(zip, prismEntry, 'Prism/MultiMC pack metadata');
    const components = prismComponents(pack);
    const instanceCfg = byName.get('instance.cfg');
    let name = typeof pack.name === 'string' ? pack.name : '';
    if (instanceCfg && instanceCfg.uncompressedSize <= 32 * 1024) {
      const text = (await readEntry(zip, instanceCfg)).toString('utf8');
      const cfgName = /^name=(.+)$/m.exec(text)?.[1]?.trim();
      if (cfgName) name = cfgName;
    }
    const preview: ModpackPreview = {
      format: 'Prism/MultiMC',
      name: validPackName(name),
      version: validVersion(components.version, requestedVersions),
      loader: components.loader,
    };
    addLocalOverrides(entries, files, '.minecraft/');
    if (!files.size) addLocalOverrides(entries, files, 'minecraft/');
    if (!files.size) throw new Error('This Prism/MultiMC archive contains no .minecraft files to import.');
    return { preview, files: [...files.values()] };
  }

  throw new Error('Unsupported pack format. Choose a Modrinth .mrpack, CurseForge export ZIP, or Prism/MultiMC instance ZIP.');
}

function checkedDownloadUrl(value: string) {
  const url = new URL(value);
  const allowed = allowedDownloadHosts.has(url.hostname) || url.hostname.endsWith('.githubusercontent.com');
  if (url.protocol !== 'https:' || !allowed || url.username || url.password) throw new Error('The modpack contains a download URL from an unsupported host.');
  return url;
}

async function downloadFile(urlValues: string[], expectedSize: number, sha1?: string, sha512?: string) {
  let lastError: unknown;
  for (const rawUrl of urlValues) {
    try {
      let url = checkedDownloadUrl(rawUrl);
      let response: Response | undefined;
      for (let redirectCount = 0; redirectCount <= 3; redirectCount++) {
        response = await fetch(url, { headers: { 'User-Agent': 'ICECORE/1.0' }, redirect: 'manual', signal: AbortSignal.timeout(30000) });
        if (response.status < 300 || response.status >= 400) break;
        const location = response.headers.get('Location');
        await response.body?.cancel();
        if (!location || redirectCount === 3) throw new Error('Too many or invalid modpack download redirects.');
        url = checkedDownloadUrl(new URL(location, url).href);
      }
      if (!response?.ok || !response.body) throw new Error(`Modpack download failed (${response?.status ?? 'unknown'}).`);
      const reader = response.body.getReader();
      const chunks: Buffer[] = [];
      let total = 0;
      for (;;) {
        const result = await reader.read();
        if (result.done) break;
        total += result.value.byteLength;
        if (total > expectedSize || total > maxFileBytes) {
          await reader.cancel();
          throw new Error('A modpack download exceeded its declared size.');
        }
        chunks.push(Buffer.from(result.value));
      }
      const data = Buffer.concat(chunks, total);
      if (data.length !== expectedSize) throw new Error('A modpack download did not match its declared size.');
      if (sha1 && createHash('sha1').update(data).digest('hex') !== sha1) throw new Error('A modpack file failed SHA-1 verification.');
      if (sha512 && createHash('sha512').update(data).digest('hex') !== sha512) throw new Error('A modpack file failed SHA-512 verification.');
      return data;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Could not download a modpack file.');
}

async function curseForgeDownload(projectId: number, fileId: number, apiKey: string) {
  const response = await fetch(`https://api.curseforge.com/v1/mods/${projectId}/files/${fileId}`, {
    headers: { 'x-api-key': apiKey, 'User-Agent': 'ICECORE/1.0' },
    signal: AbortSignal.timeout(15000),
    redirect: 'error',
  });
  if (!response.ok) throw new Error(response.status === 401 || response.status === 403 ? 'CurseForge rejected the API key. Check it in Settings.' : `Could not resolve a CurseForge mod file (${response.status}).`);
  const result = await response.json() as { data?: { downloadUrl?: string; fileName?: string; fileLength?: number; hashes?: Array<{ algo?: number; value?: string }> } };
  const file = result.data;
  if (!file || typeof file.downloadUrl !== 'string' || typeof file.fileName !== 'string' || !Number.isSafeInteger(file.fileLength) || !file.fileLength) {
    throw new Error('CurseForge did not return a downloadable file for this pack.');
  }
  const fileName = basename(file.fileName);
  if (fileName !== file.fileName || !fileName.toLowerCase().endsWith('.jar')) throw new Error('CurseForge returned an invalid mod file name.');
  const sha1 = file.hashes?.find((hash) => hash.algo === 1)?.value;
  if (typeof sha1 !== 'string' || !/^[a-f0-9]{40}$/i.test(sha1)) throw new Error('CurseForge did not provide a valid mod checksum.');
  return { path: `mods/${fileName}`, data: await downloadFile([file.downloadUrl], file.fileLength, sha1.toLowerCase()) };
}

export async function inspectModpack(sourcePath: string, requestedVersions: string[], source: PackSource = 'file'): Promise<ModpackPreview> {
  const { zip, entries } = await openPackArchive(sourcePath);
  try {
    return (await parsePack(zip, entries, requestedVersions, source)).preview;
  } finally {
    zip.close();
  }
}

export async function prepareModpack(sourcePath: string, requestedVersions: string[], curseForgeApiKey: string, source: PackSource = 'file'): Promise<PreparedModpack> {
  const { zip, entries } = await openPackArchive(sourcePath);
  let stagingDirectory: string | undefined;
  try {
    const plan = await parsePack(zip, entries, requestedVersions, source);
    if (plan.files.length > maxFiles) throw new Error('The modpack has too many files to import.');
    if (plan.preview.format === 'CurseForge' && !curseForgeApiKey) throw new Error('Configure a CurseForge API key in Settings to import CurseForge packs.');
    stagingDirectory = await mkdtemp(join(tmpdir(), 'icecore-modpack-'));
    const resolvedFiles = new Map<string, { localEntry?: string; plan?: PlannedFile }>();
    for (const file of plan.files) resolvedFiles.set(file.path, { localEntry: file.localEntry, plan: file });
    let totalSize = 0;
    for (const { localEntry, plan: file } of resolvedFiles.values()) {
      let destinationPath: string;
      let data: Buffer;
      if (localEntry) {
        const entry = entries.find((item) => item.fileName === localEntry);
        if (!entry) throw new Error('A modpack override file is missing from the archive.');
        destinationPath = safePackPath(file?.path);
        if (entry.uncompressedSize > maxFileBytes) throw new Error('A modpack override exceeds the 512 MB limit.');
        data = await readEntry(zip, entry);
      } else if (file?.curseForgeFile) {
        const downloaded = await curseForgeDownload(file.curseForgeFile.projectId, file.curseForgeFile.fileId, curseForgeApiKey);
        destinationPath = safePackPath(downloaded.path);
        data = downloaded.data;
      } else if (file?.urls && file.size) {
        destinationPath = safePackPath(file.path);
        data = await downloadFile(file.urls, file.size, file.sha1, file.sha512);
      } else {
        throw new Error('The modpack contains an unresolved file.');
      }
      totalSize += data.length;
      if (totalSize > maxTotalBytes) throw new Error('The modpack expands beyond the 2 GB import limit.');
      const destination = join(stagingDirectory, ...destinationPath.split('/'));
      await mkdir(dirname(destination), { recursive: true });
      await writeFile(destination, data, { flag: 'wx' });
    }
    return { preview: plan.preview, stagingDirectory };
  } catch (error) {
    if (stagingDirectory) await rm(stagingDirectory, { recursive: true, force: true }).catch(() => undefined);
    throw error;
  } finally {
    zip.close();
  }
}