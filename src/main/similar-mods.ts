// Mods you might like: the launcher learns what kind of mods an instance has (their Modrinth categories) and suggests
// popular mods of the same kinds that are not installed yet, each with the reason it was picked.
import { app } from 'electron';
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export type SimilarMod = { slug: string; title: string; description: string; iconUrl?: string; downloads: number; reason: string };

const headers = () => ({ 'User-Agent': `ICECORE/${app.getVersion()}`, 'Content-Type': 'application/json' });
// Categories that say little about taste.
const generic = new Set(['library', 'utility', 'fabric', 'forge', 'neoforge', 'quilt', 'game-mechanics', 'management', 'optimization']);
const labels: Record<string, string> = { technology: 'tech', adventure: 'adventure', magic: 'magic', decoration: 'building', worldgen: 'world generation', mobs: 'mobs', food: 'food', storage: 'storage', transportation: 'transport', equipment: 'gear', cursed: 'fun', social: 'social', minigame: 'minigames', economy: 'economy' };

type HashCache = Record<string, { size: number; time: number; sha1: string }>;

/** SHA-1 of every enabled jar; unchanged files come from the cache. */
async function jarHashes(folder: string) {
  const cacheFile = join(folder, 'icecore-cache', 'hashes.json');
  const cache = JSON.parse(await readFile(cacheFile, 'utf8').catch(() => '{}')) as HashCache;
  const next: HashCache = {};
  for (const name of await readdir(join(folder, 'mods')).catch(() => [] as string[])) {
    if (!name.toLowerCase().endsWith('.jar') || name.startsWith('icecore-')) continue;
    const path = join(folder, 'mods', name);
    const info = await stat(path).catch(() => undefined);
    if (!info?.isFile()) continue;
    const known = cache[name];
    next[name] = known && known.size === info.size && known.time === info.mtimeMs ? known : { size: info.size, time: info.mtimeMs, sha1: createHash('sha1').update(await readFile(path)).digest('hex') };
  }
  await mkdir(join(folder, 'icecore-cache'), { recursive: true });
  await writeFile(cacheFile, JSON.stringify(next));
  return next;
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, { method: 'POST', headers: headers(), body: JSON.stringify(body) });
  if (!response.ok) throw new Error(`Modrinth did not answer (HTTP ${response.status}).`);
  return response.json() as Promise<T>;
}

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { headers: headers() });
  if (!response.ok) throw new Error(`Modrinth did not answer (HTTP ${response.status}).`);
  return response.json() as Promise<T>;
}

export async function similarMods(folder: string, version: string, loader: string): Promise<SimilarMod[]> {
  const hashes = await jarHashes(folder);
  const list = Object.values(hashes).map((entry) => entry.sha1);
  if (!list.length) return [];
  // Which Modrinth project each jar is.
  const found = await postJson<Record<string, { project_id: string }>>('https://api.modrinth.com/v2/version_files', { hashes: list, algorithm: 'sha1' });
  const projectIds = [...new Set(Object.values(found).map((entry) => entry.project_id))];
  if (!projectIds.length) return [];
  const projects: Array<{ id: string; title: string; categories: string[] }> = [];
  for (let index = 0; index < projectIds.length; index += 100) {
    projects.push(...await getJson<Array<{ id: string; title: string; categories: string[] }>>(`https://api.modrinth.com/v2/projects?ids=${encodeURIComponent(JSON.stringify(projectIds.slice(index, index + 100)))}`));
  }
  const installed = new Set(projects.map((project) => project.id));
  // How often each kind of mod appears, and which installed mods stand for it.
  const weight = new Map<string, number>();
  const examples = new Map<string, string[]>();
  for (const project of projects) {
    for (const category of project.categories) {
      if (generic.has(category)) continue;
      weight.set(category, (weight.get(category) ?? 0) + 1);
      examples.set(category, [...examples.get(category) ?? [], project.title]);
    }
  }
  const top = [...weight.entries()].sort((left, right) => right[1] - left[1]).slice(0, 4).map(([category]) => category);
  if (!top.length) return [];
  const candidates = new Map<string, SimilarMod & { score: number }>();
  for (const category of top) {
    const facets = JSON.stringify([['project_type:mod'], [`versions:${version}`], [`categories:${loader}`], [`categories:${category}`]]);
    const result = await getJson<{ hits: Array<{ project_id: string; slug: string; title: string; description: string; icon_url?: string; downloads: number; categories: string[] }> }>(`https://api.modrinth.com/v2/search?limit=25&index=downloads&facets=${encodeURIComponent(facets)}`);
    for (const hit of result.hits) {
      if (installed.has(hit.project_id)) continue;
      const shared = hit.categories.filter((entry) => weight.has(entry));
      const score = shared.reduce((sum, entry) => sum + (weight.get(entry) ?? 0), 0) * Math.log10(hit.downloads + 10);
      const previous = candidates.get(hit.project_id);
      if (previous && previous.score >= score) continue;
      const like = (examples.get(category) ?? []).slice(0, 2).join(' and ');
      candidates.set(hit.project_id, {
        slug: hit.slug,
        title: hit.title,
        description: hit.description,
        ...(hit.icon_url ? { iconUrl: hit.icon_url } : {}),
        downloads: hit.downloads,
        reason: `You have ${weight.get(category)} ${labels[category] ?? category} mods${like ? `, like ${like}` : ''}`,
        score,
      });
    }
  }
  return [...candidates.values()].sort((left, right) => right.score - left.score).slice(0, 12).map(({ score: _score, ...mod }) => mod);
}
