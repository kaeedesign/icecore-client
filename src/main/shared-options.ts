// Same settings everywhere: controls, sound, view and language follow the player into every instance.
// After a session the chosen settings are taken from that instance's options.txt; before the next start of any instance
// they are written into its options.txt. Old (before 1.13) and new versions store keys differently, so each era keeps
// its own copy and settings never cross between them.
import { readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export type SharedGroup = 'controls' | 'sound' | 'view' | 'chat';
export type SharedOptions = { enabled: boolean; groups: SharedGroup[]; eras: Partial<Record<'modern' | 'legacy', Record<string, string>>>; updated?: number };

const GROUPS: Record<SharedGroup, RegExp> = {
  controls: /^(key_.+|mouseSensitivity|invertYMouse|rawMouseInput|discrete_mouse_scroll|mouseWheelSensitivity|toggleCrouch|toggleSprint|autoJump|touchscreen)$/,
  sound: /^(soundCategory_.+|soundDevice|showSubtitles|directionalAudio)$/,
  view: /^(fov|fovEffectScale|gamma|guiScale|bobView|screenEffectScale|darknessEffectScale|damageTiltStrength|attackIndicator|hideMatchedNames)$/,
  chat: /^(lang|chatScale|chatOpacity|chatWidth|chatHeightFocused|chatHeightUnfocused|chatLineSpacing|textBackgroundOpacity|backgroundForChatOnly|chatColors|chatLinks|chatLinksPrompt|narrator|forceUnicodeFont)$/,
};
export const sharedGroups = Object.keys(GROUPS) as SharedGroup[];

export const eraOf = (version: string) => (/^1\.([0-9]|1[0-2])(\.|$)/.test(version) ? 'legacy' as const : 'modern' as const);

function parse(text: string) {
  const values = new Map<string, string>();
  for (const line of text.split(/\r?\n/)) {
    const at = line.indexOf(':');
    if (at > 0) values.set(line.slice(0, at), line.slice(at + 1));
  }
  return values;
}

export const isSharedKey = (key: string, groups: SharedGroup[]) => groups.some((group) => GROUPS[group].test(key));

/** The chosen settings from one instance. */
export async function readShared(folder: string, groups: SharedGroup[]) {
  const text = await readFile(join(folder, 'options.txt'), 'utf8').catch(() => '');
  const picked: Record<string, string> = {};
  for (const [key, value] of parse(text)) if (isSharedKey(key, groups)) picked[key] = value;
  return picked;
}

/** Writes the settings into an instance's options.txt; every other line stays. Returns how many lines changed. */
export async function writeShared(folder: string, values: Record<string, string>) {
  const path = join(folder, 'options.txt');
  const text = await readFile(path, 'utf8').catch(() => '');
  const lines = text ? text.split(/\r?\n/) : [];
  const left = new Map(Object.entries(values));
  let changed = 0;
  const out = lines.map((line) => {
    const at = line.indexOf(':');
    const key = at > 0 ? line.slice(0, at) : '';
    if (!key || !left.has(key)) return line;
    const value = left.get(key) as string;
    left.delete(key);
    if (line.slice(at + 1) === value) return line;
    changed++;
    return `${key}:${value}`;
  });
  // Keys the instance has not written yet; the game keeps lines it knows and drops the rest.
  if (text || left.size) {
    while (out.length && out[out.length - 1] === '') out.pop();
    for (const [key, value] of left) {
      out.push(`${key}:${value}`);
      changed++;
    }
  }
  if (!changed) return 0;
  await writeFile(`${path}.icecore`, `${out.join('\n')}\n`);
  await rename(`${path}.icecore`, path);
  return changed;
}

export const defaultShared: SharedOptions = { enabled: false, groups: ['controls', 'sound', 'chat'], eras: {} };

export function cleanShared(value: unknown): SharedOptions {
  const input = (value && typeof value === 'object' ? value : {}) as Partial<SharedOptions>;
  const eras: SharedOptions['eras'] = {};
  for (const era of ['modern', 'legacy'] as const) {
    const values = input.eras?.[era];
    if (values && typeof values === 'object') {
      eras[era] = Object.fromEntries(Object.entries(values).filter(([key, entry]) => typeof entry === 'string' && /^[\w.\-]+$/.test(key) && !/[\r\n]/.test(entry)).slice(0, 600));
    }
  }
  return {
    enabled: input.enabled === true,
    groups: Array.isArray(input.groups) ? sharedGroups.filter((group) => input.groups?.includes(group)) : defaultShared.groups,
    eras,
    ...(typeof input.updated === 'number' ? { updated: input.updated } : {}),
  };
}
