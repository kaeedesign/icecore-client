// FPS history: the ICECORE client writes this session's frame rate to a file (see IcecoreFps.java); after the game
// closes it becomes one entry per session, with what changed in the mods since the session before, so a drop can be
// traced to the mod that caused it.
import { readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const KEEP = 60;
export const fpsSessionFile = (folder: string) => join(folder, 'icecore-fps-session.json');
const historyFile = (folder: string) => join(folder, 'icecore-fps-history.json');
const lastFile = (folder: string) => join(folder, 'icecore-fps-last.json');

export type FpsSession = {
  time: number;
  playedMs: number;
  /** Average FPS over the session. */
  avg: number;
  /** FPS that 95% of the time was beaten: how the stutters feel. */
  low: number;
  mods: number;
  added: string[];
  removed: string[];
  profile?: string;
  shaders?: boolean;
};
export type FpsHistory = { sessions: FpsSession[]; last: Array<[number, number, number]> };

/** Before a launch: no old numbers may be taken for the new session. */
export async function startFpsSession(folder: string) {
  await rm(fpsSessionFile(folder), { force: true }).catch(() => undefined);
}

async function readJson<T>(path: string): Promise<T | undefined> {
  try {
    return JSON.parse(await readFile(path, 'utf8')) as T;
  } catch {
    return undefined;
  }
}

const percentile = (values: number[], share: number) => {
  const sorted = [...values].sort((left, right) => left - right);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? 0;
};

async function shadersOn(folder: string) {
  for (const name of ['iris.properties', 'oculus.properties']) {
    const text = await readFile(join(folder, 'config', name), 'utf8').catch(() => '');
    if (text) return /^enableShaders=true/m.test(text) && /^shaderPack=.+/m.test(text);
  }
  return undefined;
}

/** After the game closed: turns the client's samples into one history entry. Short sessions say nothing and are skipped. */
export async function finishFpsSession(folder: string, playedMs: number, builtIn: (name: string) => boolean) {
  const data = await readJson<{ samples?: unknown }>(fpsSessionFile(folder));
  await rm(fpsSessionFile(folder), { force: true }).catch(() => undefined);
  const samples = (Array.isArray(data?.samples) ? data.samples : [])
    .filter((sample): sample is [number, number, number] => Array.isArray(sample) && sample.length === 3 && sample.every((value) => Number.isFinite(value)));
  if (samples.length < 6) return undefined;
  const mods = (await readdir(join(folder, 'mods')).catch(() => [] as string[])).filter((name) => name.toLowerCase().endsWith('.jar') && !builtIn(name)).sort();
  const history = await readFpsHistory(folder);
  const before = history.sessions.at(-1);
  const previous = await readJson<{ mods?: string[] }>(join(folder, 'icecore-fps-mods.json'));
  const was = new Set(previous?.mods ?? []);
  const now = new Set(mods);
  const profile = (await readJson<{ profile?: string }>(join(folder, 'icecore-performance.json')))?.profile;
  const shaders = await shadersOn(folder);
  const session: FpsSession = {
    time: Date.now(),
    playedMs,
    avg: Math.round(samples.reduce((sum, sample) => sum + sample[1], 0) / samples.length),
    low: percentile(samples.map((sample) => sample[2]), 0.05),
    mods: mods.length,
    added: before ? mods.filter((name) => !was.has(name)) : [],
    removed: before ? [...was].filter((name) => !now.has(name)) : [],
    ...(profile ? { profile } : {}),
    ...(shaders === undefined ? {} : { shaders }),
  };
  history.sessions = [...history.sessions, session].slice(-KEEP);
  await writeAtomic(historyFile(folder), JSON.stringify(history.sessions));
  await writeAtomic(lastFile(folder), JSON.stringify(samples));
  await writeAtomic(join(folder, 'icecore-fps-mods.json'), JSON.stringify({ mods }));
  return session;
}

async function writeAtomic(path: string, text: string) {
  await writeFile(`${path}.part`, text);
  await rename(`${path}.part`, path);
}

export async function readFpsHistory(folder: string): Promise<FpsHistory> {
  const sessions = await readJson<FpsSession[]>(historyFile(folder));
  const last = await readJson<Array<[number, number, number]>>(lastFile(folder));
  return { sessions: Array.isArray(sessions) ? sessions : [], last: Array.isArray(last) ? last : [] };
}
