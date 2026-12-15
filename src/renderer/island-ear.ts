// After "hey <name>" the island listens to one question: it records until the player stops talking, Whisper turns it
// into text (every accent and language) and the island answers. With its brain downloaded all of that happens on this
// computer; before that the ICECORE server hears it, and Windows speech recognition is the last resort.
import { endIslandStatus, islandOwnName, showIsland } from './island';
import { brainHear, brainReady, brainRoom, warmBrain } from './island-brain';
import { micConstraints, micFeeding, micRecent, micTap } from './mic';
import { talkToIsland } from './island-soul';
import { fixHeard } from './island-actions';
import { hearingHint, islandLine } from './island-language';
import { playListenEnd, playListenStart } from './island-sound';

/** After an answer, the name alone (without "hey") carries the conversation on for this long. */
const CONVERSATION_MS = 60_000;
let lastAnswer = 0;
/** Whether the player is talking with the island right now: then its name alone is enough. */
export const inConversation = () => Date.now() - lastAnswer < CONVERSATION_MS;

const RATE = 16_000;
const MAX_SECONDS = 10;
/** Quiet this long after speaking ends the question. */
const END_SILENCE = 1_100;
/** Nothing said this long: never mind. */
const NO_SPEECH = 5_000;

let listening = false;
let localGuess: string | undefined;
/** When the last question was heard with Whisper: Windows' own (much worse) guess of it may come in later. */
let questionAt = 0;

/** Called with what Windows heard after the wake word; kept in case the server cannot hear. */
export function heardLocally(text: string) {
  if (listening) { localGuess = text; return; }
  // Late (a busy computer during a game): Whisper already heard this question, and Windows' English guess of Polish
  // would only be a garbled second question.
  if (Date.now() - questionAt < 30_000) return;
  void talkToIsland(fixHeard(text));
}

/** "hey <name>" was said. */
export async function listenForQuestion() {
  if (listening) return;
  listening = true;
  questionAt = Date.now();
  localGuess = undefined;
  // Heard also while the game is in front: now it listens.
  playListenStart();
  showIsland({ kind: 'ai', title: islandLine('listening'), text: islandLine('listeningText'), status: true, mood: 'hearing', duration: 15_000 });
  const saved = await brainReady();
  // Short of memory: Windows' own guess of the words, rather than a stuttering computer.
  const local = saved && await brainRoom();
  // Loads while the player is still talking.
  if (local) warmBrain();
  try {
    const sound = await record();
    playListenEnd();
    if (!sound) {
      if (localGuess) await talkToIsland(localGuess);
      // Nobody spoke: most likely it was woken by mistake (a sound that resembled its name), so it just goes quiet.
      else endIslandStatus();
      return;
    }
    showIsland({ kind: 'ai', title: islandLine('thinking'), text: islandLine('thinkingText'), status: true, mood: 'thinking', duration: 20_000 });
    let heard = '';
    let language: string | undefined;
    // The server's large Whisper, told which words the island knows, hears far better than the small one on this
    // computer; that one is for when the server cannot be reached.
    try { heard = cleanHeard((await window.launcher.islandHear(sound.wav, hearingHint())).trim()); } catch { heard = ''; }
    if (!heard && local) { try { const result = await brainHear(sound.samples); heard = cleanHeard(result.text); language = heard ? result.language : undefined; } catch { heard = ''; } }
    // Nothing heard: what Windows heard, if anything.
    heard = fixHeard(withoutWake(heard));
    if (!heard) heard = localGuess ?? '';
    if (!heard) { showIsland({ kind: 'ai', title: islandLine('sorry'), text: islandLine('sorryText'), asked: true }); return; }
    await talkToIsland(heard, language);
    lastAnswer = Date.now();
  } finally {
    questionAt = Date.now();
    listening = false;
  }
}

/** Mono 16 kHz sound from the microphone until the player stops talking; nothing when they never spoke. */
async function record(): Promise<{ wav: Uint8Array; samples: Float32Array } | undefined> {
  return micFeeding() ? recordFromFeed() : recordOwn();
}

/** From the sound the launcher already hears, starting a second before the wake word was recognised: the player
 * often starts the question while Windows is still deciding it heard "hey <name>". */
function recordFromFeed(): Promise<{ wav: Uint8Array; samples: Float32Array } | undefined> {
  const loudness = (samples: Float32Array) => { let sum = 0; for (const sample of samples) sum += sample * sample; return Math.sqrt(sum / samples.length); };
  const before = micRecent();
  // The room's own noise: the quietest moment of the last two seconds.
  const floor = Math.max(0.004, Math.min(...before.map(loudness), 0.05) * 1.4);
  const loud = Math.max(0.012, floor * 2.2);
  const chunks: Float32Array[] = [];
  for (let index = before.length - 1, kept = 0; index >= 0 && kept < RATE; index--) { chunks.unshift(before[index]); kept += before[index].length; }
  const started = performance.now();
  let spoke = 0;
  let lastLoud = 0;
  return new Promise((resolve) => {
    let done = false;
    let stop = () => undefined as unknown;
    const finish = (keep: boolean) => {
      if (done) return;
      done = true;
      voice(0);
      stop();
      resolve(keep && spoke ? { wav: toWav(chunks), samples: joined(chunks) } : undefined);
    };
    // The lead-in counts when the question had already started.
    if (chunks.slice(-2).some((piece) => loudness(piece) > loud)) { spoke = started; lastLoud = started; }
    stop = micTap((samples) => {
      chunks.push(samples);
      const level = loudness(samples);
      voice(Math.max(0, level - floor) * 9);
      const now = performance.now();
      if (level > loud) { if (!spoke) spoke = now; lastLoud = now; }
      const elapsed = now - started;
      if (!spoke && elapsed > NO_SPEECH) finish(false);
      else if (spoke && now - lastLoud > END_SILENCE && now - spoke > 400) finish(true);
      else if (elapsed > MAX_SECONDS * 1000) finish(true);
    });
    // The microphone went away mid-question.
    setTimeout(() => finish(true), MAX_SECONDS * 1000 + 1500);
  });
}

async function recordOwn(): Promise<{ wav: Uint8Array; samples: Float32Array } | undefined> {
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: micConstraints() });
  } catch {
    return undefined;
  }
  const context = new AudioContext({ sampleRate: RATE });
  await context.resume().catch(() => undefined);
  const source = context.createMediaStreamSource(stream);
  const processor = context.createScriptProcessor(2048, 1, 1);
  const chunks: Float32Array[] = [];
  const started = performance.now();
  let spoke = 0;
  let lastLoud = 0;
  // The room's own noise, measured in the first moments, so a fan or a game does not count as talking.
  let floor = 0.006;
  return new Promise((resolve) => {
    let done = false;
    const finish = (keep: boolean) => {
      if (done) return;
      done = true;
      voice(0);
      processor.disconnect();
      source.disconnect();
      stream.getTracks().forEach((track) => track.stop());
      void context.close();
      resolve(keep && spoke ? { wav: toWav(chunks), samples: joined(chunks) } : undefined);
    };
    processor.onaudioprocess = (event) => {
      const samples = new Float32Array(event.inputBuffer.getChannelData(0));
      chunks.push(samples);
      let sum = 0;
      for (const sample of samples) sum += sample * sample;
      const level = Math.sqrt(sum / samples.length);
      voice(Math.max(0, level - floor) * 9);
      const now = performance.now();
      if (now - started < 300) floor = Math.max(floor, level * 1.4);
      if (level > Math.max(0.015, floor * 2.2)) {
        if (!spoke) spoke = now;
        lastLoud = now;
      }
      const elapsed = now - started;
      if (!spoke && elapsed > NO_SPEECH) finish(false);
      else if (spoke && now - lastLoud > END_SILENCE && now - spoke > 400) finish(true);
      else if (elapsed > MAX_SECONDS * 1000) finish(true);
    };
    source.connect(processor);
    processor.connect(context.destination);
  });
}

/** How loud the player is now (0 to 1): the island's star swells with it. */
function voice(level: number) {
  document.querySelector<HTMLElement>('.island')?.style.setProperty('--voice', Math.min(1, level).toFixed(3));
}

function joined(chunks: Float32Array[]) {
  const all = new Float32Array(chunks.reduce((sum, chunk) => sum + chunk.length, 0));
  let offset = 0;
  for (const chunk of chunks) { all.set(chunk, offset); offset += chunk.length; }
  return all;
}
/** What Whisper says on silence or noise is not something the player said. */
const NOT_SPEECH = /^(thank(s| you)( so much)? for watching|subtitles by.*|please subscribe|you|bye|\.+|thank you|music|\[.*\]|\(.*\))$/i;
/** The recording starts a moment early, so it may begin with "hey <name>" itself. */
function withoutWake(text: string) {
  const name = (islandOwnName() || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (!name) return text;
  return text.replace(new RegExp('^\\W*((hey|hi|okay|ok|hello|yo|hej|siema)\\W+)?' + name + '\\b\\W*', 'i'), '').trim();
}
function cleanHeard(text: string) {
  const heard = text.replace(/\s+/g, ' ').trim().slice(0, 300);
  if (NOT_SPEECH.test(heard.replace(/[.!?]+$/, ''))) return '';
  // Game words Whisper often mishears.
  return heard.replace(/\bm[ai]ne?[ck]?s?r[ae][fwv]w*/gi, (word) => /cie$|ie$/i.test(word) ? 'Minecrafcie' : 'Minecraft').replace(/\bnet+h?er+u?\b/gi, (word) => /u$/i.test(word) ? 'Netheru' : 'Nether');
}

/** 16-bit PCM WAV. */
function toWav(chunks: Float32Array[]) {
  const length = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const bytes = new Uint8Array(44 + length * 2);
  const view = new DataView(bytes.buffer);
  const text = (offset: number, value: string) => { for (let index = 0; index < value.length; index++) bytes[offset + index] = value.charCodeAt(index); };
  text(0, 'RIFF'); view.setUint32(4, 36 + length * 2, true); text(8, 'WAVE');
  text(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true); view.setUint32(28, RATE * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  text(36, 'data'); view.setUint32(40, length * 2, true);
  let offset = 44;
  for (const chunk of chunks) {
    for (const sample of chunk) { view.setInt16(offset, Math.max(-1, Math.min(1, sample)) * 0x7fff, true); offset += 2; }
  }
  return bytes;
}
