// A modpack from one link: paste a Modrinth or CurseForge modpack page (or just its name) and the launcher downloads the
// newest version that fits this launcher, then imports it like a file. No browser, no downloading by hand.
import { app } from 'electron';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export type PackLink = { provider: 'modrinth' | 'curseforge'; slug: string; title: string; description: string; iconUrl?: string; packVersion: string; minecraft: string; loader: string; fileUrl: string; fileName: string; size: number };

const MAX_PACK = 300 * 1024 * 1024;
const headers = () => ({ 'User-Agent': `ICECORE/${app.getVersion()}` });

/** Turns what was pasted into a provider and slug. */
export function parsePackLink(text: unknown): { provider: 'modrinth' | 'curseforge'; slug: string; version?: string } {
  const value = typeof text === 'string' ? text.trim() : '';
  const modrinth = /^(?:https?:\/\/)?(?:www\.)?modrinth\.com\/modpack\/([a-zA-Z0-9_-]{1,64})(?:\/version\/([a-zA-Z0-9._+-]{1,64}))?/i.exec(value);
  if (modrinth) return { provider: 'modrinth', slug: modrinth[1], ...(modrinth[2] ? { version: modrinth[2] } : {}) };
  const curse = /^(?:https?:\/\/)?(?:www\.)?curseforge\.com\/minecraft\/modpacks\/([a-z0-9-]{1,80})/i.exec(value);
  if (curse) return { provider: 'curseforge', slug: curse[1] };
  if (/^[a-zA-Z0-9_-]{2,64}$/.test(value)) return { provider: 'modrinth', slug: value };
  throw new Error('Paste a Modrinth or CurseForge modpack link, for example modrinth.com/modpack/fabulously-optimized.');
}

const loaders = ['fabric', 'forge', 'neoforge'];

async function modrinthPack(slug: string, wantedVersion: string | undefined, versions: string[]): Promise<PackLink> {
  const projectResponse = await fetch(`https://api.modrinth.com/v2/project/${encodeURIComponent(slug)}`, { headers: headers() });
  if (projectResponse.status === 404) throw new Error('That modpack was not found on Modrinth.');
  if (!projectResponse.ok) throw new Error(`Modrinth did not answer (HTTP ${projectResponse.status}).`);
  const project = await projectResponse.json() as { slug: string; title: string; description: string; icon_url?: string | null; project_type: string };
  if (project.project_type !== 'modpack') throw new Error(`${project.title} is a ${project.project_type}, not a modpack.`);
  const listResponse = await fetch(`https://api.modrinth.com/v2/project/${encodeURIComponent(slug)}/version`, { headers: headers() });
  if (!listResponse.ok) throw new Error(`Modrinth did not answer (HTTP ${listResponse.status}).`);
  const list = await listResponse.json() as Array<{ id: string; version_number: string; game_versions: string[]; loaders: string[]; files: Array<{ url: string; filename: string; size: number; primary: boolean }> }>;
  // The newest version for a Minecraft this launcher has and a loader it runs; or exactly the one linked.
  const fits = list.filter((version) => version.game_versions.some((game) => versions.includes(game)) && version.loaders.some((loader) => loaders.includes(loader)));
  const chosen = wantedVersion ? list.find((version) => version.id === wantedVersion || version.version_number === wantedVersion) : fits[0];
  if (!chosen) throw new Error(wantedVersion ? 'That version of the pack was not found.' : `${project.title} has no version for the Minecraft versions and loaders this launcher supports.`);
  const file = chosen.files.find((entry) => entry.primary && entry.filename.endsWith('.mrpack')) ?? chosen.files.find((entry) => entry.filename.endsWith('.mrpack'));
  if (!file) throw new Error('That version has no Modrinth pack file.');
  return {
    provider: 'modrinth',
    slug: project.slug,
    title: project.title,
    description: project.description,
    ...(project.icon_url ? { iconUrl: project.icon_url } : {}),
    packVersion: chosen.version_number,
    minecraft: chosen.game_versions.find((game) => versions.includes(game)) ?? chosen.game_versions[0] ?? '',
    loader: chosen.loaders.find((loader) => loaders.includes(loader)) ?? chosen.loaders[0] ?? '',
    fileUrl: file.url,
    fileName: file.filename,
    size: file.size,
  };
}

async function curseForgePack(slug: string, apiKey: string, versions: string[]): Promise<PackLink> {
  if (!apiKey) throw new Error('CurseForge packs need a CurseForge API key in Settings. Modrinth links work without one.');
  const cfHeaders = { ...headers(), 'x-api-key': apiKey };
  const search = await fetch(`https://api.curseforge.com/v1/mods/search?gameId=432&classId=4471&slug=${encodeURIComponent(slug)}`, { headers: cfHeaders });
  if (!search.ok) throw new Error(`CurseForge did not answer (HTTP ${search.status}).`);
  const project = ((await search.json()) as { data: Array<{ id: number; name: string; summary: string; slug: string; logo?: { url?: string } }> }).data[0];
  if (!project) throw new Error('That modpack was not found on CurseForge.');
  const filesResponse = await fetch(`https://api.curseforge.com/v1/mods/${project.id}/files?pageSize=50`, { headers: cfHeaders });
  if (!filesResponse.ok) throw new Error(`CurseForge did not answer (HTTP ${filesResponse.status}).`);
  const files = ((await filesResponse.json()) as { data: Array<{ id: number; displayName: string; fileName: string; fileLength: number; downloadUrl: string | null; gameVersions: string[]; releaseType: number }> }).data;
  const lower = (list: string[]) => list.map((entry) => entry.toLowerCase());
  const chosen = files.find((file) => file.downloadUrl && file.gameVersions.some((game) => versions.includes(game)) && lower(file.gameVersions).some((entry) => loaders.includes(entry)));
  if (!chosen?.downloadUrl) throw new Error(`${project.name} has no downloadable version for the Minecraft versions this launcher supports. Some authors block downloads outside the CurseForge app.`);
  return {
    provider: 'curseforge',
    slug: project.slug,
    title: project.name,
    description: project.summary,
    ...(project.logo?.url ? { iconUrl: project.logo.url } : {}),
    packVersion: chosen.displayName,
    minecraft: chosen.gameVersions.find((game) => versions.includes(game)) ?? '',
    loader: lower(chosen.gameVersions).find((entry) => loaders.includes(entry)) ?? '',
    fileUrl: chosen.downloadUrl,
    fileName: chosen.fileName,
    size: chosen.fileLength,
  };
}

export async function inspectPackLink(text: unknown, versions: string[], curseForgeApiKey: string) {
  const link = parsePackLink(text);
  return link.provider === 'modrinth' ? modrinthPack(link.slug, link.version, versions) : curseForgePack(link.slug, curseForgeApiKey, versions);
}

const allowedHosts = /^(cdn\.modrinth\.com|edge\.forgecdn\.net|mediafilez\.forgecdn\.net)$/;

/** Downloads the pack file and hands its path to `importer`; the download is removed afterwards. */
export async function installPackLink<T>(text: unknown, versions: string[], curseForgeApiKey: string, importer: (path: string, name: string) => Promise<T>) {
  const pack = await inspectPackLink(text, versions, curseForgeApiKey);
  const url = new URL(pack.fileUrl);
  if (url.protocol !== 'https:' || !allowedHosts.test(url.hostname)) throw new Error('The pack file is not on Modrinth or CurseForge.');
  if (pack.size > MAX_PACK) throw new Error('The pack file is too big.');
  const response = await fetch(url, { headers: headers() });
  if (!response.ok) throw new Error(`The pack could not be downloaded (HTTP ${response.status}).`);
  const data = Buffer.from(await response.arrayBuffer());
  if (data.length > MAX_PACK) throw new Error('The pack file is too big.');
  const directory = await mkdtemp(join(tmpdir(), 'icecore-link-'));
  try {
    const file = join(directory, pack.provider === 'modrinth' ? 'pack.mrpack' : 'pack.zip');
    await writeFile(file, data);
    return await importer(file, pack.title.slice(0, 40));
  } finally {
    await rm(directory, { recursive: true, force: true }).catch(() => undefined);
  }
}
