// A copy of the launcher page's localStorage (the island's friendship and look, appearance, backgrounds and other
// choices) in a plain file next to the settings. The browser storage can be lost, for example when the launcher is
// closed hard for an update; the page then gets its values back from this file (see the preload).
import { app, ipcMain } from 'electron';
import { readFileSync } from 'node:fs';
import { copyFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const file = () => join(app.getPath('userData'), 'page-storage.json');

function readSaved(): Record<string, string> {
  for (const path of [file(), `${file()}.backup`]) {
    try {
      const saved = JSON.parse(readFileSync(path, 'utf8')) as unknown;
      if (saved && typeof saved === 'object' && !Array.isArray(saved)) return saved as Record<string, string>;
    } catch { /* Try the next one. */ }
  }
  return {};
}

let writing = Promise.resolve();
function save(values: Record<string, string>) {
  writing = writing.then(async () => {
    const path = file();
    await writeFile(`${path}.new`, JSON.stringify(values));
    await copyFile(path, `${path}.backup`).catch(() => undefined);
    await rename(`${path}.new`, path);
  }).catch((error) => console.warn('Could not save the page storage copy:', error));
}

/** The theme chosen in Settings, Look: the menu inside the game uses the same colours. */
export function savedLook() {
  const look = { accent: '#6fc3ff', glowLeft: '#2a7dff', glowRight: '#a02fe8', background: '#040507' };
  try {
    const saved = JSON.parse(readSaved().appearance ?? '{}') as Record<string, unknown>;
    for (const key of Object.keys(look) as Array<keyof typeof look>) {
      const color = saved[key];
      if (typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color)) look[key] = color;
    }
  } catch { /* The launcher's own colours. */ }
  return { ...look, sounds: savedSounds() };
}

/** The sound theme the menu inside the game follows, "off" when clicks are turned off in Settings. */
function savedSounds() {
  const saved = readSaved();
  let off: unknown = [];
  try { off = JSON.parse(saved.soundsOff ?? '[]'); } catch { /* Nothing is turned off. */ }
  if (saved['icecore.interfaceSounds'] === 'false' || (Array.isArray(off) && off.includes('clicks'))) return 'off';
  return saved.soundTheme === 'lofi' || saved.soundTheme === 'noteblock' ? saved.soundTheme : 'synth';
}

export function registerPageStorage() {
  ipcMain.on('page-storage:load', (event) => { event.returnValue = readSaved(); });
  ipcMain.on('page-storage:save', (_event, values: unknown) => {
    if (!values || typeof values !== 'object' || Array.isArray(values)) return;
    const clean: Record<string, string> = {};
    for (const [key, value] of Object.entries(values as Record<string, unknown>)) if (typeof value === 'string') clean[key] = value;
    save(clean);
  });
}
