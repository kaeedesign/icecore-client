// The island's sounds, made with Web Audio (no files): a dreamy chime when it is clicked, a soft rising "bloop"
// when it opens with something, and tiny crystal notes while it writes. Everything goes through a gentle reverb.
// They follow the "Click sounds" setting.
let context: AudioContext | undefined;
let input: GainNode | undefined;

/** A reverb tail made of fading noise, so the notes ring out softly. */
function impulse(audio: AudioContext, seconds: number) {
  const length = Math.floor(audio.sampleRate * seconds);
  const buffer = audio.createBuffer(2, length, audio.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    for (let index = 0; index < length; index++) data[index] = (Math.random() * 2 - 1) * Math.pow(1 - index / length, 3.2);
  }
  return buffer;
}

const enabled = () => (document.getElementById('uiSoundsToggle') as HTMLInputElement | null)?.checked !== false;

/** Every sound the player can turn off by itself in Settings. */
export const SOUND_KINDS = [
  { id: 'clicks', label: 'Button clicks' },
  { id: 'launch', label: 'Game launch' },
  { id: 'success', label: 'Success' },
  { id: 'islandClick', label: 'Island click' },
  { id: 'islandHover', label: 'Island hover' },
  { id: 'islandTyping', label: 'Island writing' },
  { id: 'islandPop', label: 'Island pop-up' },
  { id: 'friends', label: 'Friends panel' },
  { id: 'addPlayer', label: 'Add player' },
  { id: 'islandVoice', label: 'Island voice' },
  { id: 'clips', label: 'Clip saved' },
] as const;

/** The sound theme of the whole launcher, chosen in Settings: the same moments, a different family of sounds. */
export type SoundTheme = 'synth' | 'lofi' | 'noteblock';
export const SOUND_THEMES: Array<{ id: SoundTheme; label: string }> = [
  { id: 'synth', label: 'Dreamy synth' },
  { id: 'lofi', label: 'Lo-fi' },
  { id: 'noteblock', label: 'Note blocks' },
];
const THEME_KEY = 'soundTheme';
export function soundTheme(): SoundTheme {
  try {
    const value = localStorage.getItem(THEME_KEY);
    return value === 'lofi' || value === 'noteblock' ? value : 'synth';
  } catch {
    return 'synth';
  }
}
export function setSoundTheme(theme: SoundTheme) {
  try { localStorage.setItem(THEME_KEY, theme); } catch { /* Not saved. */ }
  // Lo-fi is muffled: the shared filter follows the theme at once.
  if (soften && context) soften.frequency.setTargetAtTime(theme === 'lofi' ? 1700 : 6500, context.currentTime, .05);
}
let soften: BiquadFilterNode | undefined;
export type SoundKind = typeof SOUND_KINDS[number]['id'];
const OFF_KEY = 'soundsOff';
function turnedOff(): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(OFF_KEY) ?? '[]');
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}
/** True when sounds are on and this one was not turned off. */
export const soundOn = (kind: SoundKind) => enabled() && !turnedOff().includes(kind);

/** The switches for each sound, under "Click sounds" in Settings. */
export function soundChoices() {
  const box = document.createElement('div');
  box.className = 'sound-choices';
  const main = document.getElementById('uiSoundsToggle') as HTMLInputElement | null;
  const dim = () => box.classList.toggle('muted', main?.checked === false);
  main?.addEventListener('change', dim);
  // The main switch gets its saved value a moment later.
  setTimeout(dim);
  for (const kind of SOUND_KINDS) {
    const label = document.createElement('label');
    label.className = 'sound-choice';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = !turnedOff().includes(kind.id);
    input.addEventListener('change', () => {
      const off = new Set(turnedOff());
      if (input.checked) off.delete(kind.id); else off.add(kind.id);
      try { localStorage.setItem(OFF_KEY, JSON.stringify([...off])); } catch { /* Not saved. */ }
    });
    const text = document.createElement('span');
    text.textContent = kind.label;
    label.append(input, text);
    box.append(label);
  }
  return box;
}

function audio(kind: SoundKind) {
  if (!soundOn(kind)) return undefined;
  try {
    if (!context) {
      context = new AudioContext();
      const master = context.createGain();
      master.gain.value = .55;
      const dry = context.createGain();
      dry.gain.value = .75;
      const wet = context.createGain();
      wet.gain.value = .5;
      const reverb = context.createConvolver();
      reverb.buffer = impulse(context, 2.4);
      // A little shine taken off the top, so nothing is sharp.
      soften = context.createBiquadFilter();
      soften.type = 'lowpass';
      soften.frequency.value = soundTheme() === 'lofi' ? 1700 : 6500;
      input = context.createGain();
      input.connect(soften);
      soften.connect(dry);
      soften.connect(reverb);
      reverb.connect(wet);
      dry.connect(master);
      wet.connect(master);
      master.connect(context.destination);
    }
    if (context.state !== 'running') void context.resume();
    return context;
  } catch {
    return undefined;
  }
}

type Tone = { type?: OscillatorType; volume?: number; attack?: number; decay?: number; detune?: number; glide?: number };
/** One soft note: a quick fade in and a long fade out. */
function tone(audioContext: AudioContext, frequency: number, at: number, options: Tone = {}) {
  const { type = 'sine', volume = .15, attack = .012, decay = .8, detune = 0, glide } = options;
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, at);
  if (glide) oscillator.frequency.exponentialRampToValueAtTime(glide, at + attack + decay * .4);
  oscillator.detune.value = detune;
  gain.gain.setValueAtTime(.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume, at + attack);
  gain.gain.exponentialRampToValueAtTime(.0001, at + attack + decay);
  oscillator.connect(gain);
  gain.connect(input!);
  oscillator.start(at);
  oscillator.stop(at + attack + decay + .05);
  return oscillator;
}

// E major pentatonic, high up: it always sounds calm whatever notes come together.
const SPARKLE = [1318.51, 1479.98, 1661.22, 1975.53, 2217.46];

/** A dark, dubby echo: each repeat a little quieter and duller. Made once and shared. */
let echo: GainNode | undefined;
function echoInput(audioContext: AudioContext) {
  if (echo) return echo;
  echo = audioContext.createGain();
  const delay = audioContext.createDelay(1);
  delay.delayTime.value = .34;
  const feedback = audioContext.createGain();
  feedback.gain.value = .42;
  const dull = audioContext.createBiquadFilter();
  dull.type = 'lowpass';
  dull.frequency.value = 1100;
  const back = audioContext.createGain();
  back.gain.value = .55;
  echo.connect(delay);
  delay.connect(dull);
  dull.connect(feedback);
  feedback.connect(delay);
  dull.connect(back);
  back.connect(input!);
  return echo;
}

type Pad = { length: number; volume: number; open?: number; attack?: number; echoed?: number };
/**
 * One dark synth voice: two slowly beating saws, a square an octave down and a sine sub, through a closed,
 * resonant lowpass that breathes open and shut. Deep and moody rather than bright.
 */
function darkPad(audioContext: AudioContext, frequency: number, at: number, options: Pad) {
  const { length, volume, open = 900, attack = .05, echoed = .6 } = options;
  const filter = audioContext.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = 5;
  filter.frequency.setValueAtTime(160, at);
  filter.frequency.exponentialRampToValueAtTime(open, at + Math.max(.12, attack * 3));
  filter.frequency.exponentialRampToValueAtTime(140, at + length);
  // A slow wobble of the filter, so the sound moves.
  const wobble = audioContext.createOscillator();
  wobble.frequency.value = 3.2;
  const wobbleDepth = audioContext.createGain();
  wobbleDepth.gain.value = open * .12;
  wobble.connect(wobbleDepth);
  wobbleDepth.connect(filter.frequency);
  const gain = audioContext.createGain();
  gain.gain.setValueAtTime(.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume, at + attack);
  gain.gain.exponentialRampToValueAtTime(volume * .6, at + attack + .25);
  gain.gain.exponentialRampToValueAtTime(.0001, at + length);
  filter.connect(gain);
  gain.connect(input!);
  const send = audioContext.createGain();
  send.gain.value = echoed;
  gain.connect(send);
  send.connect(echoInput(audioContext));
  const voices: Array<[OscillatorType, number, number, number]> = [['sawtooth', -9, 1, .3], ['sawtooth', 9, 1, .3], ['square', 0, .5, .14], ['sine', 0, .5, .8]];
  for (const [type, detune, ratio, amount] of voices) {
    const oscillator = audioContext.createOscillator();
    oscillator.type = type;
    oscillator.frequency.value = frequency * ratio;
    oscillator.detune.value = detune;
    const level = audioContext.createGain();
    level.gain.value = amount;
    oscillator.connect(level);
    level.connect(filter);
    oscillator.start(at);
    oscillator.stop(at + length + .05);
  }
  wobble.start(at);
  wobble.stop(at + length + .05);
  /** Fades this voice out quickly (no click), when a new one takes its place. */
  return () => {
    const time = audioContext.currentTime;
    if (time >= at + length) return;
    gain.gain.cancelScheduledValues(time);
    gain.gain.setValueAtTime(Math.max(.0001, gain.gain.value), time);
    gain.gain.exponentialRampToValueAtTime(.0001, time + .08);
    send.gain.setTargetAtTime(0, time, .03);
  };
}

/** Clicking the island: a deep, dark minor chord that breathes open and echoes away. */
export function playIslandChime() {
  const audioContext = audio('islandClick');
  if (!audioContext) return;
  const now = audioContext.currentTime + .01;
  // Em9, Cmaj7 and Am9, low down: moody, never sad.
  const chords = [[82.41, 123.47, 196.00, 293.66, 369.99], [65.41, 98.00, 164.81, 246.94, 329.63], [110.00, 164.81, 261.63, 329.63, 493.88]];
  const chord = chords[Math.floor(Math.random() * chords.length)];
  // A click takes over from the hover sound.
  for (const stop of hoverVoices) stop();
  hoverVoices = [];
  chord.forEach((frequency, index) => darkPad(audioContext, frequency, now + index * .012, { length: 1.6, volume: index === 0 ? .07 : .05, open: 700 + index * 160 }));
  // One quiet, glassy note high above, lost in the echo.
  tone(audioContext, chord[4] * 2, now + .09, { type: 'sine', volume: .02, attack: .03, decay: 1 });
}

let lastHover = 0;
let hoverVoices: Array<() => void> = [];
/**
 * The mouse coming onto the island: a low, dark breath. Coming on again quickly fades the last one out softly
 * and starts a new one, so the sounds never pile up or cut off.
 */
export function playIslandHover() {
  if (Date.now() - lastHover < 1700) return;
  lastHover = Date.now();
  const audioContext = audio('islandHover');
  if (!audioContext) return;
  for (const stop of hoverVoices) stop();
  const now = audioContext.currentTime + .015;
  hoverVoices = [
    darkPad(audioContext, 82.41, now, { length: .8, volume: .09, open: 620, attack: .06, echoed: .3 }),
    darkPad(audioContext, 123.47, now + .015, { length: .8, volume: .058, open: 760, attack: .06, echoed: .3 }),
  ];
}

/**
 * The friends handle: the same synth, but lighter and an octave higher, two notes that step up when the panel
 * opens and down when it closes, with a soft glassy note on top.
 */
export function playPanelSwoosh(opening: boolean) {
  const audioContext = audio('friends');
  if (!audioContext) return;
  const now = audioContext.currentTime + .01;
  const [first, second] = opening ? [164.81, 246.94] : [246.94, 164.81];
  darkPad(audioContext, first, now, { length: .55, volume: .055, open: 1500, attack: .02, echoed: .35 });
  darkPad(audioContext, second, now + .08, { length: .8, volume: .055, open: 1900, attack: .02, echoed: .45 });
  darkPad(audioContext, second * 1.5, now + .08, { length: .7, volume: .025, open: 2200, attack: .02, echoed: .45 });
  tone(audioContext, second * 4, now + .1, { volume: .022, attack: .01, decay: .7 });
}

/**
 * "Add player": a soft, dreamy Emaj7 arpeggio (E, G#, B, D#) that climbs when the field opens: a warm synth pluck
 * under a round bell an octave up on every note, and a long shimmering top note. Two notes step down on close.
 */
export function playAddSynth(opening: boolean) {
  const audioContext = audio('addPlayer');
  if (!audioContext) return;
  const now = audioContext.currentTime + .01;
  const notes = opening ? [329.63, 415.30, 493.88, 622.25] : [493.88, 329.63];
  notes.forEach((frequency, index) => {
    const at = now + index * .07;
    const last = index === notes.length - 1;
    darkPad(audioContext, frequency, at, { length: last ? .9 : .35, volume: .03, open: 1300, attack: .01, echoed: .5 });
    tone(audioContext, frequency * 2, at, { type: 'triangle', volume: .045, attack: .006, decay: last ? 1.1 : .45 });
    tone(audioContext, frequency * 2, at, { volume: .03, attack: .006, decay: last ? 1.2 : .5, detune: 6 });
  });
  if (opening) tone(audioContext, 1244.51 * 2, now + .3, { volume: .012, attack: .05, decay: 1.2 });
}

/**
 * The game starts: a wide, slow E major chord swells up from below while small icy bells climb over it, and the last
 * one rings out high above.
 */
export function playLaunch() {
  const audioContext = audio('launch');
  if (!audioContext) return;
  const now = audioContext.currentTime + .01;
  [82.41, 164.81, 246.94, 415.30].forEach((frequency, index) => darkPad(audioContext, frequency, now + index * .05, { length: 2.6, volume: index ? .04 : .07, open: 1500 + index * 350, attack: .28, echoed: .5 }));
  [659.26, 830.61, 987.77, 1244.51, 1661.22, 1975.53].forEach((frequency, index) => {
    const at = now + .12 + index * .085, last = index === 5;
    tone(audioContext, frequency, at, { type: 'triangle', volume: .035, attack: .008, decay: last ? 1.8 : .6 });
    tone(audioContext, frequency * 2, at, { volume: .014, attack: .008, decay: last ? 2 : .7, detune: 7 });
  });
}

/** Something is done: two soft bells, the second a fourth higher, over a short warm note. */
export function playSuccess() {
  const audioContext = audio('success');
  if (!audioContext) return;
  const now = audioContext.currentTime + .01;
  darkPad(audioContext, 164.81, now, { length: .9, volume: .045, open: 1400, attack: .02, echoed: .35 });
  [[987.77, 0, .5], [1318.51, .11, 1.3]].forEach(([frequency, wait, decay]) => {
    tone(audioContext, frequency, now + wait, { type: 'triangle', volume: .06, attack: .006, decay });
    tone(audioContext, frequency * 2, now + wait, { volume: .02, attack: .006, decay: decay * .8, detune: 5 });
  });
}

// The notes of an ordinary click: E major pentatonic, so any two clicks in a row sound good together.
const TAPS = [329.63, 369.99, 415.30, 493.88, 554.37];
let lastTap = -1;
/** Clicks that count as one melody: this many, each one soon after the one before. */
const MELODY_NOTES = 32;
const MELODY_GAP = 700;
let melodyRun = 0;
let lastClickAt = 0;
let melodyDone = false;
let melodyListener: (() => void) | undefined;
/** Called once, when someone plays a whole melody on the buttons (for a secret achievement). */
export function onMelody(listener: () => void) { melodyListener = listener; }
/**
 * An ordinary button click, in the same family as the other sounds: a tiny soft synth pluck with a glassy bell on
 * top, short enough to click a lot without getting tiring. The note changes a little each time.
 */
export function playUiClick() {
  const audioContext = audio('clicks');
  if (!audioContext) return;
  const now = audioContext.currentTime + .005;
  let pick = Math.floor(Math.random() * TAPS.length);
  if (pick === lastTap) pick = (pick + 1 + Math.floor(Math.random() * (TAPS.length - 1))) % TAPS.length;
  lastTap = pick;
  const time = Date.now();
  melodyRun = time - lastClickAt < MELODY_GAP ? melodyRun + 1 : 1;
  lastClickAt = time;
  if (melodyRun >= MELODY_NOTES && !melodyDone) { melodyDone = true; melodyListener?.(); }
  const frequency = TAPS[pick];
  const theme = soundTheme();
  if (theme === 'noteblock') {
    // A note block's harp: a bright pluck that dies fast, two octaves of it.
    tone(audioContext, frequency * 2, now, { type: 'triangle', volume: .07, attack: .002, decay: .22 });
    tone(audioContext, frequency * 4, now, { volume: .018, attack: .002, decay: .12 });
    return;
  }
  if (theme === 'lofi') {
    // A warm, dull key with a little tape wobble.
    tone(audioContext, frequency, now, { volume: .06, attack: .006, decay: .3, detune: -12 + Math.random() * 8 });
    tone(audioContext, frequency * 1.5, now + .01, { type: 'triangle', volume: .02, attack: .01, decay: .25 });
    return;
  }
  darkPad(audioContext, frequency, now, { length: .16, volume: .028, open: 1700, attack: .004, echoed: .12 });
  tone(audioContext, frequency * 2, now, { type: 'triangle', volume: .032, attack: .003, decay: .14 });
  tone(audioContext, frequency * 4, now + .004, { volume: .008, attack: .002, decay: .09 });
}

/** The island opening with something to say: a soft "bloop" that slides up, and a sparkle on top. */
export function playIslandPop() {
  const audioContext = audio('islandPop');
  if (!audioContext) return;
  const now = audioContext.currentTime + .01;
  const theme = soundTheme();
  if (theme === 'noteblock') {
    tone(audioContext, 659.25, now, { type: 'triangle', volume: .07, attack: .002, decay: .25 });
    tone(audioContext, 987.77, now + .09, { type: 'triangle', volume: .06, attack: .002, decay: .3 });
    return;
  }
  if (theme === 'lofi') {
    tone(audioContext, 261.63, now, { volume: .08, attack: .02, decay: .45, glide: 392 });
    tone(audioContext, 783.99, now + .1, { volume: .025, attack: .02, decay: .5 });
    return;
  }
  tone(audioContext, 329.63, now, { volume: .09, attack: .01, decay: .35, glide: 659.25 });
  tone(audioContext, 1975.53, now + .12, { type: 'triangle', volume: .04, decay: .7 });
}

export type VoiceTimbre = 'soft' | 'chirpy' | 'deep' | 'robot';
/**
 * The island "talking" while it writes, like a game character: short vowel blips (a buzzy tone through two vowel
 * filters) that go up and down a little, one per syllable. Separate from the writing notes, and off unless chosen.
 */
export function playIslandVoice(times: number[], timbre: VoiceTimbre) {
  const audioContext = audio('islandVoice');
  if (!audioContext || !times.length) return () => undefined;
  const now = audioContext.currentTime + .02;
  const base = timbre === 'deep' ? 140 : timbre === 'chirpy' ? 430 : timbre === 'robot' ? 220 : 260;
  // Vowel formants: a, e, i, o, u.
  const VOWELS: Array<[number, number]> = [[800, 1200], [500, 1900], [320, 2300], [500, 900], [350, 800]];
  const voices: OscillatorNode[] = [];
  // Every other note: syllables are slower than letters.
  times.filter((_, index) => index % 2 === 0).forEach((time, index) => {
    const at = now + time / 1000;
    const oscillator = audioContext.createOscillator();
    oscillator.type = timbre === 'robot' ? 'square' : 'sawtooth';
    const pitch = base * (1 + (Math.sin(index * 1.7) * .12) + (Math.random() - .5) * .08);
    oscillator.frequency.setValueAtTime(pitch, at);
    if (timbre !== 'robot') oscillator.frequency.exponentialRampToValueAtTime(pitch * (Math.random() < .5 ? .92 : 1.08), at + .07);
    const [first, second] = VOWELS[Math.floor(Math.random() * VOWELS.length)];
    const gain = audioContext.createGain();
    gain.gain.setValueAtTime(.0001, at);
    gain.gain.exponentialRampToValueAtTime(timbre === 'deep' ? .05 : .035, at + .012);
    gain.gain.exponentialRampToValueAtTime(.0001, at + .085);
    for (const [frequency, q] of [[first, 6], [second, 9]] as const) {
      const filter = audioContext.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = frequency * (timbre === 'chirpy' ? 1.25 : 1);
      filter.Q.value = q;
      oscillator.connect(filter);
      filter.connect(gain);
    }
    gain.connect(input!);
    oscillator.start(at);
    oscillator.stop(at + .1);
    voices.push(oscillator);
  });
  return () => {
    for (const voice of voices) {
      try { voice.stop(audioContext.currentTime); } catch { /* Already done. */ }
    }
  };
}

/**
 * The island "speaks" an answer in its own chirpy language: one soft blip per syllable, with a melody that follows the
 * sentence (up at a question, bouncy at an exclamation, down at the end). No words, so it never sounds like a robot.
 * Returns how to stop it.
 */
export function playIslandChatter(text: string, pitch = 1) {
  const audioContext = audio('islandVoice');
  if (!audioContext) return () => undefined;
  const syllables = Math.min(28, Math.max(3, Math.round((text.match(/[aeiouyąęóàáâäèéêëìíîïòôöùúûü]+/gi) ?? []).length * .7)));
  const question = /\?\s*$/.test(text);
  const excited = /!/.test(text);
  const now = audioContext.currentTime + .03;
  const base = 520 * pitch;
  const blips: OscillatorNode[] = [];
  let at = now;
  for (let index = 0; index < syllables; index++) {
    const last = index === syllables - 1;
    // A gentle wave through the sentence, a little random, ending up or down.
    let step = Math.sin(index * 1.3) * .18 + (Math.random() - .5) * .22;
    if (last) step = question ? .45 : -.25;
    if (excited) step += index % 2 ? .12 : -.04;
    const frequency = base * Math.pow(2, step);
    const length = (last ? .16 : .075) + Math.random() * .04;
    const oscillator = audioContext.createOscillator();
    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(frequency * .94, at);
    oscillator.frequency.exponentialRampToValueAtTime(frequency * (last && question ? 1.25 : 1.04), at + length * .7);
    // A little wobble, like a tiny creature's voice.
    const wobble = audioContext.createOscillator();
    const depth = audioContext.createGain();
    wobble.frequency.value = 22;
    depth.gain.value = frequency * .025;
    wobble.connect(depth);
    depth.connect(oscillator.frequency);
    const gain = audioContext.createGain();
    gain.gain.setValueAtTime(.0001, at);
    gain.gain.exponentialRampToValueAtTime(.06, at + .012);
    gain.gain.exponentialRampToValueAtTime(.0001, at + length);
    oscillator.connect(gain);
    gain.connect(input!);
    oscillator.start(at);
    wobble.start(at);
    oscillator.stop(at + length + .02);
    wobble.stop(at + length + .02);
    blips.push(oscillator, wobble);
    // Short gaps inside words, longer between them.
    at += length + (Math.random() < .3 ? .07 : .025);
  }
  return () => {
    for (const blip of blips) {
      try { blip.stop(audioContext.currentTime); } catch { /* Already done. */ }
    }
  };
}

/** The island started listening: two quick rising notes, clear enough to hear over the game. */
export function playListenStart() {
  const audioContext = audio('islandPop');
  if (!audioContext) return;
  const now = audioContext.currentTime + .01;
  tone(audioContext, 880, now, { type: 'triangle', volume: .11, attack: .006, decay: .18 });
  tone(audioContext, 1318.51, now + .09, { type: 'triangle', volume: .12, attack: .006, decay: .3 });
}

/** It heard the question and stopped listening: the same two notes falling. */
export function playListenEnd() {
  const audioContext = audio('islandPop');
  if (!audioContext) return;
  const now = audioContext.currentTime + .01;
  tone(audioContext, 1318.51, now, { type: 'triangle', volume: .08, attack: .006, decay: .14 });
  tone(audioContext, 880, now + .08, { type: 'triangle', volume: .08, attack: .006, decay: .24 });
}

/** A clip was saved: a quick camera-shutter blip and a happy note. */
export function playClipSaved() {
  const audioContext = audio('clips');
  if (!audioContext) return;
  const now = audioContext.currentTime + .01;
  tone(audioContext, 1318.51, now, { type: 'square', volume: .02, attack: .002, decay: .05 });
  tone(audioContext, 987.77, now + .06, { type: 'triangle', volume: .06, attack: .004, decay: .3 });
  tone(audioContext, 1479.98, now + .14, { type: 'triangle', volume: .05, attack: .004, decay: .45 });
}

/** Little confetti "pops" for an achievement, quiet and bright. */
export function playConfetti() {
  const audioContext = audio('islandPop');
  if (!audioContext) return;
  const now = audioContext.currentTime + .02;
  [1975.53, 2217.46, 2637.02, 2959.96].forEach((frequency, index) => tone(audioContext, frequency, now + index * .05 + Math.random() * .03, { volume: .018, attack: .002, decay: .25 }));
}

/**
 * Tiny crystal notes while the words are written, at the given times (milliseconds from now). Returns a function
 * that stops the ones still to come (when the island is skipped).
 */
export function playIslandTyping(times: number[]) {
  const audioContext = audio('islandTyping');
  if (!audioContext || !times.length) return () => undefined;
  const now = audioContext.currentTime + .02;
  const notes: OscillatorNode[] = [];
  let last = -1;
  for (const time of times) {
    // Never the same note twice in a row, so it sounds like a little melody.
    let pick = Math.floor(Math.random() * SPARKLE.length);
    if (pick === last) pick = (pick + 1 + Math.floor(Math.random() * (SPARKLE.length - 1))) % SPARKLE.length;
    last = pick;
    notes.push(tone(audioContext, SPARKLE[pick], now + time / 1000, { volume: .028 + Math.random() * .012, attack: .004, decay: .16 }));
  }
  return () => {
    const at = audioContext.currentTime;
    for (const note of notes) {
      try { note.stop(at); } catch { /* Already done. */ }
    }
  };
}
