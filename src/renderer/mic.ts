// The microphone the island listens with: the one the player picked in Settings (Windows' default otherwise). While
// "Talk to it" is on, its sound goes to the launcher's listener for "hey <name>"; nothing is sent anywhere else.
import { showIsland } from './island';

const KEY = 'islandMic';
const RATE = 16_000;

export const chosenMic = () => { try { return localStorage.getItem(KEY) ?? ''; } catch { return ''; } };
export function chooseMic(id: string) {
  try { if (id) localStorage.setItem(KEY, id); else localStorage.removeItem(KEY); } catch { /* Not saved. */ }
  if (feeding) { stopFeed(); void startFeed(); }
}

/** Audio settings for getUserMedia with the chosen microphone. */
export const micConstraints = (): MediaTrackConstraints => ({
  ...(chosenMic() ? { deviceId: { exact: chosenMic() } } : {}),
  channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true,
});

/** The microphones there are, for the setting. */
export async function microphones() {
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices.filter((device) => device.kind === 'audioinput' && device.deviceId !== 'default' && device.deviceId !== 'communications')
    .map((device) => ({ id: device.deviceId, label: device.label.replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)$/i, '') || 'Microphone', hardware: isHardware(device.label) }));
}
/** A real microphone (USB ids in its name, or not a known virtual mixer), not one that may carry game or music sound. */
const isHardware = (label: string) => /\([0-9a-f]{4}:[0-9a-f]{4}\)$/i.test(label) || !/virtual|mix|sonar|voicemeeter|cable|broadcast/i.test(label);

let feeding = false;
let stream: MediaStream | undefined;
let context: AudioContext | undefined;
let level = 0;
/** The loudest it has been since the feed started (exactly 0 means a silent, virtual or muted device). */
let loudest = 0;
/** When the microphone last sent sound: a feed that went quiet at the source is started again. */
let lastSound = 0;
let restarting = false;
/** The last two seconds of sound, so a question said right after "hey <name>" keeps its first words. */
let recent: Float32Array[] = [];
const taps = new Set<(samples: Float32Array) => void>();
/** Whether the feed is running and really hears something (then the island records from it). */
export const micFeeding = () => Boolean(stream) && loudest > 0;
/** Every new piece of sound (16 kHz mono) until the returned function is called. */
export function micTap(listener: (samples: Float32Array) => void) { taps.add(listener); return () => { taps.delete(listener); }; }
/** The sound of the last two seconds, oldest first. */
export const micRecent = () => [...recent];
/** How loud the microphone is now, 0 to 1 (for the meter in Settings). */
export const micLevel = () => level;

async function startFeed() {
  if (stream) return;
  feeding = true;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: micConstraints() });
  } catch {
    // The chosen one is gone: Windows' default.
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 } }); } catch { feeding = false; return; }
  }
  context = new AudioContext({ sampleRate: RATE });
  await context.resume().catch(() => undefined);
  const source = context.createMediaStreamSource(stream);
  const processor = context.createScriptProcessor(4096, 1, 1);
  processor.onaudioprocess = (event) => {
    const samples = event.inputBuffer.getChannelData(0);
    const pcm = new Int16Array(samples.length);
    let sum = 0;
    for (let index = 0; index < samples.length; index++) {
      const sample = Math.max(-1, Math.min(1, samples[index]));
      pcm[index] = sample * 0x7fff;
      sum += sample * sample;
    }
    lastSound = performance.now();
    level = Math.min(1, Math.sqrt(sum / samples.length) * 6);
    loudest = Math.max(loudest, level);
    window.launcher.voiceSound(new Uint8Array(pcm.buffer));
    const copy = new Float32Array(samples);
    recent.push(copy);
    while (recent.length > 1 && recent.reduce((sum, piece) => sum + piece.length, 0) - recent[0].length >= RATE * 2) recent.shift();
    for (const tap of taps) tap(copy);
  };
  loudest = 0;
  lastSound = performance.now();
  // Discord, OBS or a headset switching to its call mode can take the microphone away or swap the device under it;
  // then this stream ends or goes silent for good, and the island would stop hearing until the launcher restarts.
  for (const track of stream.getAudioTracks()) {
    track.addEventListener('ended', () => restartFeed());
    track.addEventListener('mute', () => setTimeout(() => { if (track.muted) restartFeed(); }, 1_500));
  }
  // Windows can suspend the sound of a hidden window or one that lost its device.
  context.addEventListener('statechange', () => { if (context && context.state !== 'running' && context.state !== 'closed') void context.resume().catch(() => undefined); });
  source.connect(processor);
  setTimeout(() => void rescueSilence(), 4_000);
  // A silent output keeps the processor running without playing the microphone back.
  const mute = context.createGain();
  mute.gain.value = 0;
  processor.connect(mute);
  mute.connect(context.destination);
}

/** Total silence (a virtual device like a mixer with nothing routed): use a microphone that really hears something. */
async function rescueSilence() {
  if (!stream || loudest > 0) return;
  let best: { id: string; label: string; level: number } | undefined;
  for (const mic of await microphones().catch(() => [])) {
    // Never a virtual mixer: those carry the computer's own sound (games, music), not the player's voice.
    if (mic.id === chosenMic() || !mic.hardware) continue;
    const heard = await listenTo(mic.id);
    const score = heard <= 0.0005 ? 0 : heard;
    if (score && (!best || score > best.level)) best = { id: mic.id, label: mic.label, level: score };
  }
  if (!best || !stream || loudest > 0) return;
  chooseMic(best.id);
  showIsland({ kind: 'info', title: 'Microphone changed', text: 'I couldn’t hear the old one, so I’m listening with ' + best.label + ' now.' });
}
/** How loud a microphone is for a moment, without its own noise filters. */
async function listenTo(id: string) {
  try {
    const probe = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: id }, echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    const probeContext = new AudioContext();
    const analyser = probeContext.createAnalyser();
    probeContext.createMediaStreamSource(probe).connect(analyser);
    const samples = new Float32Array(2048);
    let most = 0;
    for (let index = 0; index < 8; index++) {
      await new Promise((done) => setTimeout(done, 80));
      analyser.getFloatTimeDomainData(samples);
      let sum = 0;
      for (const sample of samples) sum += sample * sample;
      most = Math.max(most, Math.sqrt(sum / samples.length));
    }
    probe.getTracks().forEach((track) => track.stop());
    void probeContext.close();
    return most;
  } catch {
    return 0;
  }
}

/** Opens the microphone again, once at a time. */
function restartFeed() {
  if (!feeding || restarting) return;
  restarting = true;
  stopFeed();
  feeding = true;
  setTimeout(() => { restarting = false; void startFeed(); }, 600);
}

/** The feed is healthy when sound keeps arriving (even silence arrives as samples). */
function watchFeed() {
  if (!stream || restarting) return;
  const track = stream.getAudioTracks()[0];
  if (!track || track.readyState === 'ended' || performance.now() - lastSound > 3_000) restartFeed();
}

function stopFeed() {
  feeding = false;
  stream?.getTracks().forEach((track) => track.stop());
  stream = undefined;
  recent = [];
  void context?.close();
  context = undefined;
  level = 0;
}

/** Sends sound only while the listener runs ("Talk to it" or voice clips on). */
async function sync() {
  const wanted = await window.launcher.voiceWanted().catch(() => false);
  if (wanted && !stream) await startFeed();
  if (!wanted && stream) stopFeed();
}

export function startMic() {
  window.launcher.onVoiceMic(() => { stopFeed(); void startFeed(); });
  void sync();
  // A new device (a headset plugged in or switched to its call mode by Discord) can be the one Windows now uses.
  navigator.mediaDevices.addEventListener('devicechange', () => { if (stream) restartFeed(); });
  setInterval(watchFeed, 2_000);
  // The listener starts and stops with the settings; a cheap check now and then keeps the two together.
  setInterval(() => void sync(), 5_000);
}
