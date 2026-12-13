// The island's own AI, on this computer: free, no limits, nothing leaves the PC. It is downloaded once, only when
// the player agrees, and it uses nothing in the background: the thread starts when the player says "hey <name>"
// and is closed a little after the conversation, which frees all its memory.
const EAR_MODEL = 'onnx-community/whisper-small';
const THINK_MODEL = 'onnx-community/gemma-3-1b-it-ONNX';
const CACHE = 'transformers-cache';
/** About how much it downloads (Whisper small + Gemma 3 1B, quantized). */
export const BRAIN_SIZE = '1 GB';
const IDLE = 5 * 60_000;

type Waiting = { resolve: (value: string) => void; reject: (error: Error) => void; progress?: (fraction: number) => void };
let worker: Worker | undefined;
let nextId = 1;
const waiting = new Map<number, Waiting>();
let idleTimer: ReturnType<typeof setTimeout> | undefined;
let ready: boolean | undefined;
/** The language Whisper heard last. */
let heardIn: string | undefined;

function stop() {
  worker?.terminate();
  worker = undefined;
  for (const entry of waiting.values()) entry.reject(new Error('stopped'));
  waiting.clear();
}
/** Closed when nobody talked for a while: no memory, no processor, no graphics card in use. */
function keepAlive() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => { if (!waiting.size) stop(); else keepAlive(); }, IDLE);
}

function ask(message: Record<string, unknown>, progress?: (fraction: number) => void, transfer: Transferable[] = []) {
  if (!worker) {
    worker = new Worker(new URL('./island-brain.worker.ts', import.meta.url), { type: 'module', name: 'island-brain' });
    const files = new Map<string, [number, number]>();
    worker.onmessage = (event: MessageEvent<{ id: number; type: string; value?: string; language?: string; file?: string; loaded?: number; total?: number }>) => {
      const data = event.data;
      if (data.type === 'done' && data.language) heardIn = data.language;
      const entry = waiting.get(data.id);
      if (!entry) return;
      if (data.type === 'progress') {
        files.set(data.file ?? '', [data.loaded ?? 0, data.total ?? 0]);
        const [loaded, total] = [...files.values()].reduce((sum, [have, all]) => [sum[0] + have, sum[1] + all], [0, 0]);
        if (total) entry.progress?.(loaded / total);
        return;
      }
      waiting.delete(data.id);
      if (data.type === 'error') entry.reject(new Error(data.value ?? 'The island’s brain failed.'));
      else entry.resolve(data.value ?? '');
    };
    worker.onerror = () => stop();
  }
  keepAlive();
  const id = nextId++;
  // While it works on the graphics card, the launcher's own animations rest (see body.brain-busy), so nothing stutters.
  document.body.classList.add('brain-busy');
  const done = () => { if (!waiting.size) document.body.classList.remove('brain-busy'); };
  return new Promise<string>((resolve, reject) => {
    waiting.set(id, { resolve, reject, progress });
    worker!.postMessage({ id, ...message }, transfer);
  }).finally(done);
}

/** Whether there is room for it: already running, or enough free memory to start (a game plus the brain on a full
 * computer makes everything stutter). */
export async function brainRoom() {
  if (worker) return true;
  try { return await window.launcher.freeMemory() > 2.5 * 1024 ** 3; } catch { return true; }
}

/** Closes it now (the game started, or the player wants the memory back). */
export function restBrain() {
  if (waiting.size) return;
  clearTimeout(idleTimer);
  stop();
}

/** Whether both models are saved on this computer. */
export async function brainReady() {
  if (ready !== undefined) return ready;
  try {
    const cache = await caches.open(CACHE);
    const keys = (await cache.keys()).map((request) => request.url);
    ready = keys.some((url) => url.includes(THINK_MODEL) && url.includes('.onnx')) && keys.some((url) => url.includes(EAR_MODEL) && url.includes('.onnx'));
  } catch {
    ready = false;
  }
  return ready;
}

/** The one-time download, after the player agreed. */
export async function downloadBrain(progress: (fraction: number) => void) {
  await ask({ type: 'load', download: true }, progress);
  ready = true;
}

/** Starts loading while the player is still talking, so the answer comes sooner. */
export function warmBrain() {
  void brainReady().then((saved) => { if (saved) ask({ type: 'load', download: false }).catch(() => undefined); });
}

/** The languages it can hear well, by their Whisper names. */
export const HEARING_LANGUAGES: Array<[string, string]> = [
  ['auto', 'Detect by itself'], ['en', 'English'], ['pl', 'Polski'], ['de', 'Deutsch'], ['es', 'Español'], ['fr', 'Français'], ['it', 'Italiano'],
  ['pt', 'Português'], ['nl', 'Nederlands'], ['cs', 'Čeština'], ['uk', 'Українська'], ['ru', 'Русский'], ['tr', 'Türkçe'],
];
/** What the player picked; by default it works out the language every time. */
export function hearingLanguage() {
  try { const saved = localStorage.getItem('islandHearing'); if (saved && HEARING_LANGUAGES.some(([id]) => id === saved)) return saved; } catch { /* Detected. */ }
  return 'auto';
}
/** The languages it chooses between when detecting. */
const choices = () => HEARING_LANGUAGES.map(([id]) => id).filter((id) => id !== 'auto');
export const setHearingLanguage = (language: string) => { try { localStorage.setItem('islandHearing', language); } catch { /* Not saved. */ } };
/** The words, and the language they were said in (as Whisper heard it). */
export async function brainHear(audio: Float32Array) {
  heardIn = undefined;
  const text = await ask({ type: 'hear', audio, language: hearingLanguage(), choices: choices() }, undefined, [audio.buffer]);
  return { text, language: heardIn };
}
export const brainThink = (messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>) => ask({ type: 'think', messages });

/** Takes it off this computer. */
export async function deleteBrain() {
  stop();
  try {
    const cache = await caches.open(CACHE);
    for (const request of await cache.keys()) if (request.url.includes(THINK_MODEL) || request.url.includes(EAR_MODEL)) await cache.delete(request);
  } catch { /* Nothing saved. */ }
  ready = false;
}
