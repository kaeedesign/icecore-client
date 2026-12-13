// Launcher achievements and the numbers on the player card. Everything is counted on this computer.
import { app } from 'electron';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export type PlayerStats = {
  playtimeMs: number;
  instances: number;
  favorite?: { name: string; playtimeMs: number };
  mods: number;
  mostMods: number;
  worlds: number;
  screenshots: number;
  bestFps: number;
  sharedSettings: boolean;
  /** When the launcher was first used here: the oldest of its data folder and the instances. */
  memberSince: number;
};

export const achievementEvents = ['crashFixed', 'bisectFound', 'worldRestored', 'sharedScreenshot', 'serverJoined', 'packFromLink', 'melody', 'easterEgg', 'clip', 'gift'] as const;
export type AchievementEvent = typeof achievementEvents[number];

/** A secret one shows only "???" until it is unlocked. */
type Definition = { id: string; title: string; text: string; icon: string; goal: number; secret?: boolean; value(stats: PlayerStats, events: Record<string, number>): number };
const HOUR = 60 * 60 * 1000;

const DEFINITIONS: Definition[] = [
  { id: 'first-steps', title: 'First steps', text: 'Play your first session', icon: 'play', goal: 1, value: (stats) => (stats.playtimeMs > 0 ? 1 : 0) },
  { id: 'ten-hours', title: 'Settling in', text: 'Play for 10 hours', icon: 'clock', goal: 10, value: (stats) => Math.floor(stats.playtimeMs / HOUR) },
  { id: 'hundred-hours', title: 'Veteran', text: 'Play for 100 hours', icon: 'clock', goal: 100, value: (stats) => Math.floor(stats.playtimeMs / HOUR) },
  { id: 'five-hundred-hours', title: 'Legend', text: 'Play for 500 hours', icon: 'crown', goal: 500, value: (stats) => Math.floor(stats.playtimeMs / HOUR) },
  { id: 'collector', title: 'Collector', text: 'Have 5 instances', icon: 'boxes', goal: 5, value: (stats) => stats.instances },
  { id: 'modder', title: 'Modder', text: '50 mods in one instance', icon: 'package', goal: 50, value: (stats) => stats.mostMods },
  { id: 'mod-mountain', title: 'Mod mountain', text: '200 mods in one instance', icon: 'mountain', goal: 200, value: (stats) => stats.mostMods },
  { id: 'world-builder', title: 'World builder', text: 'Have 10 worlds', icon: 'globe', goal: 10, value: (stats) => stats.worlds },
  { id: 'photographer', title: 'Photographer', text: 'Take 25 screenshots', icon: 'camera', goal: 25, value: (stats) => stats.screenshots },
  { id: 'smooth', title: 'Buttery smooth', text: 'A session with 144 FPS on average', icon: 'gauge', goal: 144, value: (stats) => stats.bestFps },
  { id: 'doctor', title: 'Doctor', text: 'Fix a crash from the crash help', icon: 'heart', goal: 1, value: (_stats, events) => events.crashFixed ?? 0 },
  { id: 'detective', title: 'Detective', text: 'Find a broken mod with the search', icon: 'search', goal: 1, value: (_stats, events) => events.bisectFound ?? 0 },
  { id: 'time-traveler', title: 'Time traveler', text: 'Put a world back from the time machine', icon: 'history', goal: 1, value: (_stats, events) => events.worldRestored ?? 0 },
  { id: 'social', title: 'Show-off', text: 'Share a screenshot in Community', icon: 'share', goal: 1, value: (_stats, events) => events.sharedScreenshot ?? 0 },
  { id: 'explorer', title: 'Explorer', text: 'Join 5 servers from the Servers page', icon: 'server', goal: 5, value: (_stats, events) => events.serverJoined ?? 0 },
  { id: 'one-click', title: 'One click', text: 'Install a modpack from a link', icon: 'link', goal: 1, value: (_stats, events) => events.packFromLink ?? 0 },
  { id: 'composer', title: 'Composer', text: 'Play a whole melody on the launcher buttons', icon: 'music', goal: 1, secret: true, value: (_stats, events) => events.melody ?? 0 },
  { id: 'egg-hunter', title: 'Egg hunter', text: 'Find 3 of the island easter eggs', icon: 'sparkles', goal: 3, secret: true, value: (_stats, events) => events.easterEgg ?? 0 },
  { id: 'clipper', title: 'Clipper', text: 'Save 5 clips from the game', icon: 'film', goal: 5, value: (_stats, events) => events.clip ?? 0 },
  { id: 'generous', title: 'Generous', text: 'Send a friend a gift', icon: 'gift', goal: 1, value: (_stats, events) => events.gift ?? 0 },
  { id: 'everywhere', title: 'At home everywhere', text: 'Use the same settings in every instance', icon: 'settings', goal: 1, value: (stats) => (stats.sharedSettings ? 1 : 0) },
];

export type Achievement = { id: string; title: string; text: string; icon: string; goal: number; value: number; unlocked?: number; secret?: boolean };
type Saved = { events: Record<string, number>; unlocked: Record<string, number> };

const file = () => join(app.getPath('userData'), 'achievements.json');

async function load(): Promise<Saved> {
  try {
    const saved = JSON.parse(await readFile(file(), 'utf8')) as Partial<Saved>;
    return { events: saved.events && typeof saved.events === 'object' ? saved.events : {}, unlocked: saved.unlocked && typeof saved.unlocked === 'object' ? saved.unlocked : {} };
  } catch {
    return { events: {}, unlocked: {} };
  }
}

async function store(saved: Saved) {
  await writeFile(`${file()}.part`, JSON.stringify(saved));
  await rename(`${file()}.part`, file());
}

export async function recordEvent(event: unknown) {
  if (!achievementEvents.includes(event as AchievementEvent)) return;
  const saved = await load();
  saved.events[event as string] = (saved.events[event as string] ?? 0) + 1;
  await store(saved);
}

/** Every achievement with its progress; `fresh` are the ones unlocked by this call. */
export async function evaluateAchievements(stats: PlayerStats) {
  const saved = await load();
  const fresh: Achievement[] = [];
  const list = DEFINITIONS.map((definition) => {
    const value = Math.max(0, Math.min(definition.goal, definition.value(stats, saved.events)));
    let unlocked = saved.unlocked[definition.id];
    if (!unlocked && value >= definition.goal) {
      unlocked = Date.now();
      saved.unlocked[definition.id] = unlocked;
      fresh.push({ id: definition.id, title: definition.title, text: definition.text, icon: definition.icon, goal: definition.goal, value, unlocked });
    }
    // A secret stays a secret until it is found.
    if (definition.secret && !unlocked) return { id: definition.id, title: 'Secret', text: '???', icon: 'lock', goal: definition.goal, value: 0, secret: true };
    return { id: definition.id, title: definition.title, text: definition.text, icon: definition.icon, goal: definition.goal, value, ...(unlocked ? { unlocked } : {}), ...(definition.secret ? { secret: true } : {}) };
  });
  if (fresh.length) await store(saved);
  return { list, fresh };
}
