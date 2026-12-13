// Find the broken mod: when nothing else says which mod breaks the game, the launcher halves the suspects each round.
// Only half of the suspects is on per round (plus every mod they need, so a missing dependency never fakes a crash);
// the player starts the game and says whether the problem happened. With 300 mods that is about 9 rounds.
// Nothing is deleted: mods are switched off by renaming, and stopping puts every mod back as it was.
import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export type Identity = { ids: string[]; needs: string[] };
type State = { started: number; original: Record<string, boolean>; suspects: string[]; testing: string[]; round: number; result?: string[] };
export type BisectStatus =
  | { active: false }
  | { active: true; round: number; roundsLeft: number; suspects: number; testing: number; on: number; result?: string[] };

const stateFile = (folder: string) => join(folder, 'icecore-bisect.json');
const jarOf = (name: string) => name.replace(/\.disabled$/i, '');

async function readState(folder: string): Promise<State | undefined> {
  try {
    const state = JSON.parse(await readFile(stateFile(folder), 'utf8')) as State;
    return Array.isArray(state.suspects) && state.original ? state : undefined;
  } catch {
    return undefined;
  }
}

const saveState = (folder: string, state: State) => writeFile(stateFile(folder), JSON.stringify(state));

export async function bisectStatus(folder: string): Promise<BisectStatus> {
  const state = await readState(folder);
  if (!state) return { active: false };
  const on = Object.values(state.original).filter(Boolean).length - state.suspects.length + state.testing.length;
  return { active: true, round: state.round, roundsLeft: Math.max(0, Math.ceil(Math.log2(Math.max(1, state.suspects.length)))), suspects: state.suspects.length, testing: state.testing.length, on, ...(state.result ? { result: state.result } : {}) };
}

/** Switches each mod on or off to match the wanted set. `files` are the names in the mods folder now. */
async function applySet(modsFolder: string, files: string[], wanted: Set<string>) {
  for (const file of files) {
    const jar = jarOf(file);
    const isOn = file === jar;
    const want = wanted.has(jar);
    if (isOn === want) continue;
    await rename(join(modsFolder, file), join(modsFolder, want ? jar : `${jar}.disabled`));
  }
}

/** The mods in `start` plus every mod they need, found among `pool`. */
function withNeeds(start: Set<string>, pool: string[], identities: Map<string, Identity>, always: Set<string>) {
  const providers = new Map<string, string>();
  for (const jar of pool) for (const id of identities.get(jar)?.ids ?? []) if (!providers.has(id)) providers.set(id, jar);
  const result = new Set(start);
  const queue = [...start];
  while (queue.length) {
    const jar = queue.pop() as string;
    for (const need of identities.get(jar)?.needs ?? []) {
      if (always.has(need)) continue;
      const provider = providers.get(need);
      if (provider && !result.has(provider)) {
        result.add(provider);
        queue.push(provider);
      }
    }
  }
  return result;
}

/** Sets up the next round: which suspects are on. Returns false when the suspects cannot be split any more. */
function planRound(state: State, identities: Map<string, Identity>, always: Set<string>) {
  const enabledBefore = Object.keys(state.original).filter((jar) => state.original[jar]);
  const suspects = new Set(state.suspects);
  const known = enabledBefore.filter((jar) => !suspects.has(jar));
  const half = Math.ceil(state.suspects.length / 2);
  for (const part of [state.suspects.slice(0, half), state.suspects.slice(half)]) {
    const on = withNeeds(new Set([...known, ...part]), enabledBefore, identities, always);
    const testing = state.suspects.filter((jar) => on.has(jar));
    if (testing.length && testing.length < state.suspects.length) {
      state.testing = testing;
      return on;
    }
  }
  return undefined;
}

export async function startBisect(folder: string, files: string[], identities: Map<string, Identity>, always: Set<string>, builtIn: (name: string) => boolean) {
  if (await readState(folder)) throw new Error('A search is already running for this instance.');
  const mods = files.filter((file) => !builtIn(jarOf(file)) && /\.jar(\.disabled)?$/i.test(file));
  const original = Object.fromEntries(mods.map((file) => [jarOf(file), file === jarOf(file)]));
  const suspects = Object.keys(original).filter((jar) => original[jar]).sort();
  if (suspects.length < 2) throw new Error('At least 2 mods must be switched on to search.');
  const state: State = { started: Date.now(), original, suspects, testing: [], round: 1 };
  const on = planRound(state, identities, always);
  if (!on) throw new Error('These mods all need each other, so they cannot be tested in halves.');
  await saveState(folder, state);
  await applySet(join(folder, 'mods'), mods, on);
  return bisectStatus(folder);
}

/** The player's answer for this round: did the problem happen with the mods that were on? */
export async function answerBisect(folder: string, broken: boolean, files: string[], identities: Map<string, Identity>, always: Set<string>) {
  const state = await readState(folder);
  if (!state || state.result) throw new Error('No search is running.');
  const testing = new Set(state.testing);
  state.suspects = broken ? state.suspects.filter((jar) => testing.has(jar)) : state.suspects.filter((jar) => !testing.has(jar));
  state.round++;
  const mods = files.filter((file) => Object.hasOwn(state.original, jarOf(file)));
  if (state.suspects.length <= 1) {
    state.result = state.suspects;
    state.testing = [];
  } else {
    const on = planRound(state, identities, always);
    if (!on) {
      // They need each other: the culprit is one of these few.
      state.result = state.suspects;
      state.testing = [];
    } else {
      await applySet(join(folder, 'mods'), mods, on);
    }
  }
  if (state.result) {
    // Back to how it was before the search; the result is shown so the player can switch the culprit off.
    await applySet(join(folder, 'mods'), mods, new Set(Object.keys(state.original).filter((jar) => state.original[jar])));
  }
  await saveState(folder, state);
  return bisectStatus(folder);
}

/** Ends the search and puts every mod back as it was. With `switchOff`, those mods stay off. */
export async function stopBisect(folder: string, files: string[], switchOff: string[] = []) {
  const state = await readState(folder);
  if (!state) return;
  const off = new Set(switchOff.filter((jar) => Object.hasOwn(state.original, jar)));
  const mods = files.filter((file) => Object.hasOwn(state.original, jarOf(file)));
  await applySet(join(folder, 'mods'), mods, new Set(Object.keys(state.original).filter((jar) => state.original[jar] && !off.has(jar))));
  await rm(stateFile(folder), { force: true });
}

export async function isBisecting(folder: string) {
  const state = await readState(folder);
  return Boolean(state && !state.result);
}
