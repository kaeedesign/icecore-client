/// <reference types="electron-vite/node" />
// The world map: every world of an instance drawn from above, without starting the game. Region files are drawn in a
// worker (map-worker.ts) and kept as PNGs next to the instance, so a region is only drawn again after it changed.
import { nativeImage } from 'electron';
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { Worker } from 'node:worker_threads';
import { gunzipSync } from 'node:zlib';
import workerPath from './map-worker?modulePath';
import { readNbt, type Compound, type Value } from './nbt-lite';

export type MapDimension = 'overworld' | 'end';
export type MapPoint = { x: number; z: number };
export type MapWorld = {
  folder: string;
  name: string;
  supported: boolean;
  spawn?: MapPoint;
  player?: MapPoint & { dimension: string };
  death?: MapPoint & { dimension: string };
  regions: Record<MapDimension, Array<[number, number]>>;
};

const regionFolder: Record<MapDimension, string> = { overworld: 'region', end: join('DIM1', 'region') };
const validWorld = (name: unknown): name is string => typeof name === 'string' && name !== '' && name !== '.' && name !== '..' && basename(name) === name && !/[\\/:*?"<>|]/.test(name);

const point = (value: Value | undefined): MapPoint | undefined => {
  if (value instanceof Int32Array && value.length >= 3) return { x: value[0], z: value[2] };
  if (Array.isArray(value) && value.length >= 3 && typeof value[0] === 'number' && typeof value[2] === 'number') return { x: Math.floor(value[0]), z: Math.floor(value[2]) };
  return undefined;
};
const dimensionName = (value: Value | undefined) => (typeof value === 'string' ? value : value === 1 ? 'minecraft:the_end' : value === -1 ? 'minecraft:the_nether' : 'minecraft:overworld');

async function regionsOf(world: string, dimension: MapDimension) {
  const names = await readdir(join(world, regionFolder[dimension])).catch(() => [] as string[]);
  const regions: Array<[number, number]> = [];
  for (const name of names) {
    const match = /^r\.(-?\d+)\.(-?\d+)\.mca$/.exec(name);
    if (!match) continue;
    const info = await stat(join(world, regionFolder[dimension], name)).catch(() => undefined);
    // A region with only its header has no chunks.
    if (info && info.size > 8192) regions.push([Number(match[1]), Number(match[2])]);
  }
  return regions;
}

export async function listMapWorlds(instance: string): Promise<MapWorld[]> {
  const worlds: MapWorld[] = [];
  for (const entry of await readdir(join(instance, 'saves'), { withFileTypes: true }).catch(() => [])) {
    if (!entry.isDirectory() || !validWorld(entry.name)) continue;
    const folder = join(instance, 'saves', entry.name);
    let data: Compound = {};
    try {
      data = (readNbt(gunzipSync(await readFile(join(folder, 'level.dat')))).Data ?? {}) as Compound;
    } catch {
      continue;
    }
    const player = (data.Player ?? {}) as Compound;
    const death = player.LastDeathLocation as Compound | undefined;
    const spawnTag = data.spawn as Compound | undefined;
    const spawn = typeof data.SpawnX === 'number' && typeof data.SpawnZ === 'number' ? { x: data.SpawnX, z: data.SpawnZ } : point(spawnTag?.pos);
    const playerAt = point(player.Pos);
    const deathAt = point(death?.pos);
    worlds.push({
      folder: entry.name,
      name: typeof data.LevelName === 'string' && data.LevelName ? data.LevelName : entry.name,
      // Sections with block palettes arrived in 1.18 (data version 2860).
      supported: typeof data.DataVersion === 'number' && data.DataVersion >= 2860,
      ...(spawn ? { spawn } : {}),
      ...(playerAt ? { player: { ...playerAt, dimension: dimensionName(player.Dimension) } } : {}),
      ...(deathAt ? { death: { ...deathAt, dimension: dimensionName(death?.dimension) } } : {}),
      regions: { overworld: await regionsOf(folder, 'overworld'), end: await regionsOf(folder, 'end') },
    });
  }
  return worlds.sort((left, right) => left.name.localeCompare(right.name));
}

// ---- Drawing, one region at a time in a worker.

let worker: Worker | undefined;
let nextId = 1;
const waiting = new Map<number, { resolve(result: { pixels: Uint8Array; chunks: number }): void; reject(error: Error): void }>();
let idleTimer: NodeJS.Timeout | undefined;

function mapWorker() {
  if (!worker) {
    worker = new Worker(workerPath);
    worker.on('message', (message: { id: number; pixels?: Uint8Array; chunks?: number; error?: string }) => {
      const job = waiting.get(message.id);
      waiting.delete(message.id);
      if (!job) return;
      if (message.error || !message.pixels) job.reject(new Error(message.error ?? 'The region could not be drawn.'));
      else job.resolve({ pixels: message.pixels, chunks: message.chunks ?? 0 });
    });
    worker.on('error', (error) => {
      for (const job of waiting.values()) job.reject(error);
      waiting.clear();
      worker = undefined;
    });
    worker.unref();
  }
  // The worker goes away when the map is not used for a minute.
  if (idleTimer) clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    if (!waiting.size) {
      void worker?.terminate();
      worker = undefined;
    }
  }, 60000);
  idleTimer.unref();
  return worker;
}

function drawRegion(path: string) {
  return new Promise<{ pixels: Uint8Array; chunks: number }>((resolve, reject) => {
    const id = nextId++;
    waiting.set(id, { resolve, reject });
    mapWorker().postMessage({ id, path });
  });
}

/** One region as a PNG data URL; drawn again only when the region file changed since the last drawing. */
export async function mapTile(instance: string, world: unknown, dimension: unknown, x: unknown, z: unknown) {
  if (!validWorld(world) || (dimension !== 'overworld' && dimension !== 'end') || !Number.isInteger(x) || !Number.isInteger(z) || Math.abs(x as number) > 60000 || Math.abs(z as number) > 60000) throw new Error('Invalid map tile.');
  const source = join(instance, 'saves', world, regionFolder[dimension], `r.${x}.${z}.mca`);
  const info = await stat(source).catch(() => undefined);
  if (!info) return undefined;
  const cacheFolder = join(instance, 'icecore-cache', 'map', world, dimension);
  // The version in the name makes older drawings come again after the look of the map changed.
  const cached = join(cacheFolder, `r.${x}.${z}.v2.png`);
  const cachedInfo = await stat(cached).catch(() => undefined);
  if (cachedInfo && cachedInfo.mtimeMs >= info.mtimeMs) return `data:image/png;base64,${(await readFile(cached)).toString('base64')}`;
  const { pixels, chunks } = await drawRegion(source);
  if (!chunks) return undefined;
  const png = nativeImage.createFromBitmap(Buffer.from(pixels.buffer, pixels.byteOffset, pixels.byteLength), { width: 512, height: 512 }).toPNG();
  await mkdir(cacheFolder, { recursive: true });
  await writeFile(cached, png);
  return `data:image/png;base64,${png.toString('base64')}`;
}
