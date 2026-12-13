// Where a screenshot was taken: the game logs say which server it joined ("Connecting to host, port") or that a world
// was opened, and then "Saved screenshot as <file>". The answer is kept per instance, because old logs get deleted.
// Players see a server name (Hypixel, the name in their server list, or the domain), never an IP address.
import { mkdir, readdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { listSavedServers, type SavedServer } from './servers';

type Place = { host: string; port: number } | 'singleplayer' | null;
type Places = Record<string, Place>;

const cacheFile = (root: string) => join(root, 'icecore-cache', 'screenshot-places-v3.json');
const MONTHS = 'JanFebMarAprMayJunJulAugSepOctNovDec';
const SHOT =/(\d{4}-\d{2}-\d{2}_\d{2}\.\d{2}\.\d{2}(?:_\d+)?\.png)/;

/** Big servers, by their domain. A server in the player's list keeps the name the player gave it. */
const KNOWN: Array<[string, string]> = [
  ['hypixel.net', 'Hypixel'], ['cubecraft.net', 'CubeCraft'], ['mineplex.com', 'Mineplex'], ['wynncraft.com', 'Wynncraft'],
  ['2b2t.org', '2b2t'], ['minemen.club', 'Minemen Club'], ['pika-network.net', 'Pika Network'], ['jartexnetwork.com', 'Jartex Network'],
  ['blocksmc.com', 'BlocksMC'], ['minehut.com', 'Minehut'], ['minehut.gg', 'Minehut'], ['manacube.com', 'ManaCube'], ['hoplite.gg', 'Hoplite'],
  ['mccentral.org', 'MCCentral'], ['gommehd.net', 'GommeHD'], ['lemoncloud.net', 'LemonCloud'], ['hivemc.com', 'The Hive'],
  ['playhive.com', 'The Hive'], ['pvp.land', 'PvP Land'], ['mcplayhd.net', 'MCPlayHD'], ['bedwarspractice.club', 'Bedwars Practice'],
  ['craftyourtown.com', 'CraftYourTown'], ['complexmc.net', 'Complex Gaming'], ['purpleprison.org', 'Purple Prison'], ['opblocks.com', 'OPBlocks'],
];

const isIp = (host: string) => /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.includes(':') || host.startsWith('[');

function splitAddress(address: string) {
  const match = /^(\[[^\]]+\]|[^:]+)(?::(\d+))?$/.exec(address.trim().toLowerCase());
  return match ? { host: match[1].replace(/\.$/, ''), port: Number(match[2] ?? 25565) } : undefined;
}

/** The name players see for a server: never its address. */
export function serverDisplayName(host: string, port: number, saved: SavedServer[]) {
  const known = KNOWN.find(([domain]) => host === domain || host.endsWith(`.${domain}`));
  if (known) return known[1];
  const mine = saved.find((server) => {
    const address = splitAddress(server.address);
    return address?.host === host && address.port === port;
  }) ?? saved.find((server) => splitAddress(server.address)?.host === host);
  const name = mine?.name.trim();
  const nameHost = name ? splitAddress(name)?.host : undefined;
  // A name that is only the address would show the IP.
  if (name && name !== 'Minecraft Server' && !(nameHost && isIp(nameHost)) && name.toLowerCase() !== host) return name;
  if (isIp(host)) return 'Multiplayer';
  // play.blockshot.online → Blockshot
  const labels = host.split('.').filter(Boolean);
  const main = labels.length >= 3 && ['co', 'com', 'net', 'org'].includes(labels[labels.length - 2]) ? labels[labels.length - 3] : labels[labels.length - 2] ?? labels[0];
  return main ? main.charAt(0).toUpperCase() + main.slice(1) : 'Multiplayer';
}

/** One game session from a log: where the player was from each moment on. */
type Session = { start: number; end: number; changes: Array<[number, Place]> };

const at = (date: Date, clock: string) => {
  const [hours, minutes, seconds] = clock.split(':').map(Number);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), hours, minutes, seconds).getTime();
};

/** The time in a screenshot's name (2026-12-03_23.43.26.png), in local time like the logs. */
function shotTime(name: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})_(\d{2})\.(\d{2})\.(\d{2})/.exec(name);
  return match ? new Date(+match[1], +match[2] - 1, +match[3], +match[4], +match[5], +match[6]).getTime() : undefined;
}

/**
 * Reads every game log in these folders. Screenshots named in the chat are matched by name; the IceCore client shows
 * its own message without the name, so every session's timeline is kept too, to match a screenshot by its time.
 */
async function placesFromLogs(logFolders: string[]) {
  const found = new Map<string, Place>();
  const sessions: Session[] = [];
  for (const folder of logFolders) {
    const names = (await readdir(folder).catch(() => [] as string[])).filter((name) => /^(latest\.log|\d{4}-\d{2}-\d{2}-\d+\.log(\.gz)?)$/.test(name)).sort();
    for (const name of names) {
      let text: string;
      let day: Date;
      try {
        const data = await readFile(join(folder, name));
        text = (name.endsWith('.gz') ? gunzipSync(data) : data).toString('utf8');
        const dated = /^(\d{4})-(\d{2})-(\d{2})/.exec(name);
        day = dated ? new Date(+dated[1], +dated[2] - 1, +dated[3]) : new Date((await stat(join(folder, name))).mtimeMs);
      } catch {
        continue;
      }
      const clocks = [...text.matchAll(/^\[(\d{2}:\d{2}:\d{2})\]/gm)].map((match) => match[1]);
      // latest.log is named by when it was last written: a session past midnight started the day before.
      if (!/^\d/.test(name) && clocks.length && clocks[0] > clocks[clocks.length - 1]) day = new Date(day.getFullYear(), day.getMonth(), day.getDate() - 1);
      const session: Session = { start: 0, end: 0, changes: [] };
      let current: Place = null;
      let previous = '';
      for (const line of text.split('\n')) {
        // Forge and NeoForge write the date in every line: [04Dec2026 20:20:32.991]
        const full = /^\[(\d{2})([A-Za-z]{3})(\d{4}) (\d{2}):(\d{2}):(\d{2})/.exec(line);
        let time: number;
        if (full && MONTHS.includes(full[2])) {
          time = new Date(+full[3], MONTHS.indexOf(full[2]) / 3, +full[1], +full[4], +full[5], +full[6]).getTime();
        } else {
          const clock = /^\[(\d{2}:\d{2}:\d{2})\]/.exec(line)?.[1];
          if (!clock) continue;
          // Past midnight the clock starts again at 00.
          if (previous && clock < previous) day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
          previous = clock;
          time = at(day, clock);
        }
        if (!session.start) session.start = time;
        session.end = time;
        const connecting = /\]: Connecting to ([^,\s]+), (\d+)/.exec(line);
        if (connecting) {
          current = { host: connecting[1].toLowerCase().replace(/\.$/, ''), port: Number(connecting[2]) };
          session.changes.push([time, current]);
          continue;
        }
        if (line.includes('Starting integrated minecraft server')) {
          current = 'singleplayer';
          session.changes.push([time, current]);
          continue;
        }
        // The chat message is in the game's language; the file name is not.
        const shot = line.includes('[CHAT]') ? SHOT.exec(line) : null;
        if (shot) found.set(shot[1], current);
      }
      if (session.changes.length) sessions.push(session);
    }
  }
  return { found, sessions };
}

/** Where the player was at this moment, by the session that was running then. */
function placeAt(sessions: Session[], time: number): Place | undefined {
  const session = sessions.find((entry) => time >= entry.start && time <= entry.end + 60_000);
  if (!session) return undefined;
  let place: Place = null;
  for (const [when, where] of session.changes) if (when <= time + 1000) place = where;
  return place;
}

/**
 * The place of each screenshot, as players should see it. Logs are read only when a screenshot is not known yet; one
 * that is not in any log is remembered as unknown once it is older than ten minutes (the game may still be writing).
 */
export async function screenshotPlaces(root: string, logFolders: string[], shots: Array<{ name: string; modifiedAt: number }>) {
  let cache: Places = {};
  try {
    cache = JSON.parse(await readFile(cacheFile(root), 'utf8')) as Places;
  } catch { /* First time. */ }
  const missing = shots.filter((shot) => !(shot.name in cache));
  if (missing.length) {
    const { found, sessions } = await placesFromLogs(logFolders);
    let changed = false;
    for (const shot of missing) {
      const byTime = placeAt(sessions, shotTime(shot.name) ?? shot.modifiedAt);
      if (found.has(shot.name)) cache[shot.name] = found.get(shot.name) ?? null;
      else if (byTime !== undefined) cache[shot.name] = byTime;
      else if (Date.now() - shot.modifiedAt > 10 * 60 * 1000) cache[shot.name] = null;
      else continue;
      changed = true;
    }
    if (changed) {
      await mkdir(join(root, 'icecore-cache'), { recursive: true }).catch(() => undefined);
      await writeFile(cacheFile(root), JSON.stringify(cache)).catch(() => undefined);
    }
  }
  const saved = Object.values(cache).some((place) => place && place !== 'singleplayer') ? await listSavedServers(root).catch(() => [] as SavedServer[]) : [];
  const names = new Map<string, string>();
  for (const shot of shots) {
    const place = cache[shot.name];
    if (place === 'singleplayer') names.set(shot.name, 'Singleplayer');
    else if (place) names.set(shot.name, serverDisplayName(place.host, place.port, saved));
  }
  return names;
}

/** A renamed screenshot keeps its place. */
export async function renameScreenshotPlace(root: string, from: string, to: string) {
  try {
    const cache = JSON.parse(await readFile(cacheFile(root), 'utf8')) as Places;
    if (!(from in cache)) return;
    cache[to] = cache[from];
    delete cache[from];
    await writeFile(`${cacheFile(root)}.part`, JSON.stringify(cache));
    await rename(`${cacheFile(root)}.part`, cacheFile(root));
  } catch { /* Nothing known about it. */ }
}
