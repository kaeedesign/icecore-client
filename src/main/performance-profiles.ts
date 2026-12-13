// One-click video settings for an instance. They are written into the game's own options.txt, so the game shows them in
// its menus and the player can still change every one of them there.
import { readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export type PerformanceProfile = 'competitive' | 'balanced' | 'cinematic';
export const performanceProfiles: PerformanceProfile[] = ['competitive', 'balanced', 'cinematic'];

/** Minor version of 1.x; versions named by year (26.1) count as newer than every 1.x. */
function minorOf(version: string) {
  const [major, minor] = version.split('.').map(Number);
  return major > 1 ? 99 : minor || 0;
}

/** The options a profile sets, written the way this game version reads them. */
export function profileOptions(profile: PerformanceProfile, version: string): Record<string, string> {
  const minor = minorOf(version);
  const pick = <T>(competitive: T, balanced: T, cinematic: T) => (profile === 'competitive' ? competitive : profile === 'balanced' ? balanced : cinematic);
  const options: Record<string, string> = {
    renderDistance: String(pick(8, 12, minor >= 18 ? 24 : 16)),
    particles: String(pick(2, 1, 0)),
    entityShadows: String(pick(false, true, true)),
    enableVsync: String(pick(false, false, true)),
    maxFps: '260',
    mipmapLevels: String(pick(0, 4, 4)),
    renderClouds: pick('"false"', '"fast"', '"true"'),
  };
  if (minor >= 18) options.simulationDistance = String(pick(6, 8, 12));
  if (minor >= 16) {
    options.graphicsMode = String(pick(0, 1, 1));
    options.entityDistanceScaling = String(pick(0.75, 1.0, 1.5));
  } else {
    options.fancyGraphics = String(pick(false, true, true));
  }
  if (minor >= 13) options.biomeBlendRadius = String(pick(0, 2, 5));
  // Smooth lighting: on or off since 1.19, a level (0 off, 2 maximum) before.
  options.ao = minor >= 19 ? String(pick(false, true, true)) : String(pick(0, 2, 2));
  // Before 1.13 the clouds option was a plain word.
  if (minor < 13) options.renderClouds = pick('false', 'fast', 'true');
  return options;
}

const profileFile = (folder: string) => join(folder, 'icecore-performance.json');

export async function getPerformanceProfile(folder: string): Promise<PerformanceProfile | null> {
  try {
    const saved = JSON.parse(await readFile(profileFile(folder), 'utf8')) as { profile?: unknown };
    return performanceProfiles.includes(saved.profile as PerformanceProfile) ? saved.profile as PerformanceProfile : null;
  } catch {
    return null;
  }
}

/** Changes only the lines of the profile; key bindings and everything else in options.txt stay as they are. */
export async function applyPerformanceProfile(folder: string, version: string, profile: PerformanceProfile) {
  if (!performanceProfiles.includes(profile)) throw new Error('Unknown performance profile.');
  const file = join(folder, 'options.txt');
  let text = '';
  try {
    text = await readFile(file, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  const wanted = profileOptions(profile, version);
  const newline = text.includes('\r\n') ? '\r\n' : '\n';
  const seen = new Set<string>();
  const lines = text.split(/\r?\n/).filter((line, index, all) => line || index < all.length - 1).map((line) => {
    const key = line.slice(0, line.indexOf(':'));
    if (line.includes(':') && key in wanted) {
      seen.add(key);
      return `${key}:${wanted[key]}`;
    }
    return line;
  });
  for (const [key, value] of Object.entries(wanted)) if (!seen.has(key)) lines.push(`${key}:${value}`);
  await writeFile(`${file}.icecore`, lines.join(newline) + newline);
  await rename(`${file}.icecore`, file);
  await writeFile(profileFile(folder), JSON.stringify({ profile }));
  return profile;
}
