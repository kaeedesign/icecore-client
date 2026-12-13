// Changing clips: renaming, and making a new clip from one (cut, another shape such as 9:16 for TikTok, colors, text
// drawn by the launcher, the volume of each sound track, and a size limit like "fits Discord"), all with ffmpeg.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { app } from 'electron';
import { encoderArgs, ffmpegPath, pickEncoder, runFfmpeg } from './clip-capture';
import { AUDIO_TRACKS } from './clip-helpers';

export type ClipDetails = { duration: number; width: number; height: number; fps: number; tracks: string[] };
export type ClipShape = 'original' | 'vertical' | 'square' | 'wide';
export type ClipEdit = {
  /** Seconds. */
  start: number;
  end: number;
  /** The parts kept, in clip seconds, when parts in the middle were cut out (like a razor in an editor). */
  pieces?: Array<{ start: number; end: number }>;
  shape: ClipShape;
  /** For vertical and square: 'crop' cuts the sides, 'blur' shows the whole picture over a blurred copy. */
  fit: 'crop' | 'blur';
  /** Where the cut sits, 0 (left) to 1 (right). */
  focus: number;
  brightness: number;
  contrast: number;
  saturation: number;
  /** Playback speed, 0.5 to 2. */
  speed: number;
  /** Volume of each sound track by name (1 = as recorded). Only the mix when the clip has no separate tracks. */
  volumes: Record<string, number>;
  /** A PNG the size of the new clip, drawn over it (text, stickers). */
  overlay?: Uint8Array;
  /** Most lines of the picture (1080, 720, 480), 0 for as it is. */
  height: number;
  /** Most megabytes, 0 for no limit. */
  megabytes: number;
  name: string;
};

/** What a clip is made of, read from ffmpeg's description of it. */
export async function clipDetails(file: string): Promise<ClipDetails> {
  const { log } = await runFfmpeg(['-hide_banner', '-i', file], 10000);
  const time = /Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/.exec(log);
  const video = /Stream #0:\d+.*?: Video: .*?, (\d{2,5})x(\d{2,5})[ ,].*?(?:(\d+(?:\.\d+)?) fps)?/.exec(log);
  const fps = /(\d+(?:\.\d+)?) fps/.exec(log);
  const streams = [...log.matchAll(/Stream #0:\d+[^:]*: Audio:[^\n]*(?:\r?\n\s+Metadata:\r?\n(?:\s+\w+\s*:.*\r?\n)*?\s+title\s*:\s*(\S+))?/g)];
  const count = streams.length;
  // Clips made with separate tracks have the mix first, then the sources in the recorder's order.
  const tracks = count === AUDIO_TRACKS.length ? ['mix', ...AUDIO_TRACKS.slice(1)] : streams.map((found, index) => found[1] || (index ? `track ${index + 1}` : 'mix'));
  return {
    duration: time ? Number(time[1]) * 3600 + Number(time[2]) * 60 + Number(time[3]) : 0,
    width: video ? Number(video[1]) : 0,
    height: video ? Number(video[2]) : 0,
    fps: fps ? Number(fps[1]) : 30,
    tracks,
  };
}

const even = (value: number) => Math.max(2, Math.round(value / 2) * 2);
const clamp = (value: unknown, low: number, high: number, fallback: number) => (typeof value === 'number' && Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : fallback);

/** The size of the new picture. */
function shapeSize(edit: ClipEdit, details: ClipDetails) {
  const lines = edit.height > 0 ? Math.min(edit.height, details.height) : details.height;
  if (edit.shape === 'vertical') return { width: even(lines * 9 / 16), height: even(lines) };
  if (edit.shape === 'square') return { width: even(lines), height: even(lines) };
  if (edit.shape === 'wide') return { width: even(lines * 16 / 9), height: even(lines) };
  return { width: even(details.width * lines / details.height), height: even(lines) };
}

export function checkEdit(value: unknown, details: ClipDetails): ClipEdit {
  const input = (value ?? {}) as Partial<ClipEdit>;
  const start = clamp(input.start, 0, Math.max(0, details.duration - 0.5), 0);
  const end = clamp(input.end, start + 0.5, details.duration || start + 0.5, details.duration);
  const volumes: Record<string, number> = {};
  for (const name of details.tracks) volumes[name] = clamp(input.volumes?.[name], 0, 3, 1);
  const pieces = (Array.isArray(input.pieces) ? input.pieces : [])
    .slice(0, 100)
    .map((piece) => ({ start: clamp(piece?.start, 0, details.duration, 0), end: clamp(piece?.end, 0, details.duration, 0) }))
    .filter((piece) => piece.end - piece.start >= 0.1)
    .sort((a, b) => a.start - b.start)
    .filter((piece, index, all) => index === 0 || piece.start >= all[index - 1].end - 0.001);
  const cut = pieces.length > 1;
  return {
    start: cut ? pieces[0].start : start,
    end: cut ? pieces[pieces.length - 1].end : end,
    pieces: cut ? pieces : undefined,
    shape: (['original', 'vertical', 'square', 'wide'] as const).includes(input.shape as ClipShape) ? input.shape as ClipShape : 'original',
    fit: input.fit === 'blur' ? 'blur' : 'crop',
    focus: clamp(input.focus, 0, 1, 0.5),
    brightness: clamp(input.brightness, -0.5, 0.5, 0),
    contrast: clamp(input.contrast, 0.5, 2, 1),
    saturation: clamp(input.saturation, 0, 3, 1),
    speed: clamp(input.speed, 0.5, 2, 1),
    volumes,
    overlay: input.overlay instanceof Uint8Array && input.overlay.length < 20_000_000 ? input.overlay : undefined,
    height: [0, 1440, 1080, 720, 480].includes(Number(input.height)) ? Number(input.height) : 0,
    megabytes: clamp(input.megabytes, 0, 500, 0),
    name: typeof input.name === 'string' ? input.name : '',
  };
}

/** The separate tracks of a clip that hold nothing (a source that did not play, or was not heard). Kept per file. */
const silentCache = new Map<string, Promise<Set<string>>>();
export function silentTracks(file: string, details: ClipDetails) {
  const key = `${file}|${details.duration}`;
  let known = silentCache.get(key);
  if (!known) {
    known = Promise.all(details.tracks.map(async (name, index) => {
      if (name === 'mix') return '';
      const { log } = await runFfmpeg(['-hide_banner', '-nostats', '-i', file, '-map', `0:a:${index}`, '-af', 'volumedetect', '-f', 'null', '-'], 60_000);
      const loudest = /max_volume:\s*(-?[\d.]+|-inf)\s*dB/.exec(log)?.[1];
      return loudest === undefined || loudest === '-inf' || Number(loudest) < -70 ? name : '';
    })).then((names) => new Set(names.filter(Boolean)));
    silentCache.set(key, known);
    if (silentCache.size > 50) silentCache.delete(silentCache.keys().next().value as string);
  }
  return known;
}

/**
 * How the sound is put together. Untouched: the recorded mix, as heard. Changed: from the separate tracks, each at its
 * own volume. Clips whose game track is empty (recorded before it worked) use the mix for "game and other sounds":
 * the mix at the game's volume, the other tracks moved from there, lined up with the mix.
 */
function soundPlan(edit: ClipEdit, details: ClipDetails, silent: Set<string>) {
  type Input = { index: number; volume: number };
  const separate = details.tracks.filter((name) => name !== 'mix');
  const volume = (name: string) => edit.volumes[name] ?? 1;
  const changed = separate.some((name) => Math.abs(volume(name) - 1) > 0.01);
  const mixIndex = details.tracks.indexOf('mix');
  if (!details.tracks.length) return { inputs: [] as Input[] };
  if (mixIndex < 0 || !separate.length) return { inputs: [{ index: 0, volume: volume(details.tracks[0]) }] as Input[] };
  if (!changed) return { inputs: [{ index: mixIndex, volume: 1 }] as Input[] };
  const heard = details.tracks.map((name, index) => ({ name, index })).filter((entry) => entry.name !== 'mix' && !silent.has(entry.name));
  if (details.tracks.includes('game') && !silent.has('game')) {
    return { inputs: heard.map(({ name, index }) => ({ index, volume: volume(name) })).filter((entry) => entry.volume > 0.01) as Input[] };
  }
  const rest = volume('game');
  const moved = heard.map(({ name, index }) => ({ index, volume: volume(name) - rest })).filter((entry) => Math.abs(entry.volume) > 0.01);
  return { inputs: [...(rest > 0.01 ? [{ index: mixIndex, volume: rest }] : []), ...moved] as Input[], mix: mixIndex };
}

/** One sound track of `file` from `start`, mono 48 kHz, at most `seconds` long. */
function monoSamples(file: string, index: number, start: number, seconds: number) {
  return new Promise<Int16Array>((resolve) => {
    const child = spawn(ffmpegPath(), ['-hide_banner', '-v', 'error', '-ss', start.toFixed(3), '-t', seconds.toFixed(3), '-i', file, '-map', `0:a:${index}`, '-ac', '1', '-ar', '48000', '-f', 's16le', 'pipe:1'], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
    const chunks: Buffer[] = [];
    child.stdout.on('data', (data: Buffer) => chunks.push(data));
    child.on('error', () => resolve(new Int16Array(0)));
    child.on('close', () => {
      const all = Buffer.concat(chunks);
      resolve(new Int16Array(all.buffer, all.byteOffset, Math.floor(all.length / 2)));
    });
  });
}

/**
 * How many samples a separate track runs ahead of the mix (negative) or behind it (positive): the two are captured
 * apart and can be a few milliseconds off, and taking a source out of the mix only works on the same samples.
 */
export async function trackLag(file: string, mixIndex: number, index: number, start: number, end: number) {
  const seconds = Math.min(15, Math.max(1, end - start));
  const [mix, track] = await Promise.all([monoSamples(file, mixIndex, start, seconds), monoSamples(file, index, start, seconds)]);
  const span = 2400; // 50 ms either way
  const n = Math.min(mix.length, track.length) - span;
  if (n < 48000 / 2) return 0;
  // The loudest stretches of the track tell the most; quiet ones are skipped.
  const best = new Float64Array(span * 2 + 1);
  let tm = 0, mm = 0;
  for (let j = span; j < n; j += 4) {
    const value = mix[j];
    if (Math.abs(track[j]) < 200) continue;
    mm += value * value;
    for (let lag = -span; lag <= span; lag += 2) best[lag + span] += value * track[j + lag];
  }
  let lag = 0;
  for (let at = -span; at <= span; at += 2) if (best[at + span] > best[lag + span]) lag = at;
  // Exact sample next to the coarse best.
  let top = -Infinity;
  for (let at = lag - 2; at <= lag + 2; at++) {
    let c = 0;
    for (let j = span; j < n; j += 2) c += mix[j] * track[j + at];
    if (c > top) { top = c; lag = at; }
  }
  for (let j = span; j < n; j += 2) tm += track[j + lag] * track[j + lag];
  let cross = 0, mixPower = 0;
  for (let j = span; j < n; j += 2) { cross += mix[j] * track[j + lag]; mixPower += mix[j] * mix[j]; }
  const match = cross / Math.sqrt(tm * mixPower + 1);
  // Only when the track is clearly in the mix; otherwise lining up means nothing.
  return mm > 0 && match > 0.15 ? lag : 0;
}

/** Makes a new clip from `source` at `target`. `progress` gets 0 to 1. */
export async function exportClip(source: string, target: string, edit: ClipEdit, details: ClipDetails, progress: (ratio: number) => void) {
  const encoder = await pickEncoder();
  const pieces = edit.pieces && edit.pieces.length > 1 ? edit.pieces : undefined;
  const length = (pieces ? pieces.reduce((sum, piece) => sum + piece.end - piece.start, 0) : edit.end - edit.start) / edit.speed;
  const size = shapeSize(edit, details);
  const audioKbps = edit.megabytes && edit.megabytes < 15 ? 96 : 128;
  // A size limit: the bitrate that fits, with room for the sound and the file itself; a lower picture when it is tight.
  let kbps = Math.round(size.width * size.height * Math.min(details.fps, 60) * 0.1 / 1000);
  if (edit.megabytes > 0) {
    kbps = Math.max(150, Math.floor((edit.megabytes * 8 * 1024 * 0.92) / Math.max(1, length) - audioKbps));
    const fitting = kbps < 900 ? 480 : kbps < 2200 ? 720 : kbps < 4500 ? 1080 : 0;
    if (fitting && size.height > fitting) Object.assign(size, shapeSize({ ...edit, height: fitting }, details));
  }
  const folder = join(app.getPath('temp'), 'icecore-clip-edit');
  await mkdir(folder, { recursive: true });
  const overlayFile = edit.overlay ? join(folder, `overlay-${Date.now()}.png`) : undefined;
  if (overlayFile && edit.overlay) await writeFile(overlayFile, edit.overlay);

  const { width: W, height: H } = size;
  const look = edit.brightness || edit.contrast !== 1 || edit.saturation !== 1 ? `,eq=brightness=${edit.brightness.toFixed(3)}:contrast=${edit.contrast.toFixed(3)}:saturation=${edit.saturation.toFixed(3)}` : '';
  const speed = edit.speed !== 1 ? `,setpts=PTS/${edit.speed.toFixed(3)}` : '';
  const parts: string[] = [];
  const plan = soundPlan(edit, details, await silentTracks(source, details));
  // Cut-out parts: every kept piece of the picture and of each used sound track, joined again.
  let videoIn = '[0:v]';
  // Separate tracks that are added to or taken from the mix: lined up with it first, to the sample.
  const lined = new Map<number, string>();
  if ('mix' in plan && plan.mix !== undefined && plan.mix >= 0) {
    for (const entry of plan.inputs) {
      if (entry.index === plan.mix) continue;
      const lag = await trackLag(source, plan.mix, entry.index, edit.start, edit.end).catch(() => 0);
      if (!lag) continue;
      parts.push(lag < 0
        ? `[0:a:${entry.index}]adelay=delays=${-lag}S:all=1[al${entry.index}]`
        : `[0:a:${entry.index}]atrim=start_sample=${lag},asetpts=PTS-STARTPTS[al${entry.index}]`);
      lined.set(entry.index, `[al${entry.index}]`);
    }
  }
  const rawIn = (index: number) => lined.get(index) ?? `[0:a:${index}]`;
  const soundIn = (index: number) => (pieces ? `[s${index}]` : rawIn(index));
  if (pieces) {
    const n = pieces.length;
    const at = (piece: { start: number; end: number }) => `start=${(piece.start - edit.start).toFixed(3)}:end=${(piece.end - edit.start).toFixed(3)}`;
    parts.push(`[0:v]split=${n}${pieces.map((_, i) => `[vp${i}]`).join('')}`);
    pieces.forEach((piece, i) => parts.push(`[vp${i}]trim=${at(piece)},setpts=PTS-STARTPTS[vc${i}]`));
    parts.push(`${pieces.map((_, i) => `[vc${i}]`).join('')}concat=n=${n}:v=1:a=0[vjoined]`);
    videoIn = '[vjoined]';
    for (const entry of plan.inputs) {
      parts.push(`${rawIn(entry.index)}asplit=${n}${pieces.map((_, i) => `[a${entry.index}p${i}]`).join('')}`);
      pieces.forEach((piece, i) => parts.push(`[a${entry.index}p${i}]atrim=${at(piece)},asetpts=PTS-STARTPTS[a${entry.index}c${i}]`));
      parts.push(`${pieces.map((_, i) => `[a${entry.index}c${i}]`).join('')}concat=n=${n}:v=0:a=1[s${entry.index}]`);
    }
  }
  if (edit.shape !== 'original' && edit.fit === 'blur') {
    parts.push(`${videoIn}setsar=1${look}${speed},split[b0][f0]`);
    parts.push(`[b0]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},boxblur=24:3[bg]`);
    parts.push(`[f0]scale=${W}:${H}:force_original_aspect_ratio=decrease[fg]`);
    parts.push('[bg][fg]overlay=(W-w)/2:(H-h)/2[base]');
  } else if (edit.shape !== 'original') {
    const ratio = (W / H).toFixed(5);
    parts.push(`${videoIn}setsar=1${look}${speed},crop='min(iw,ih*${ratio})':'min(ih,iw/${ratio})':'(iw-ow)*${edit.focus.toFixed(3)}':'(ih-oh)/2',scale=${W}:${H}[base]`);
  } else {
    parts.push(`${videoIn}setsar=1${look}${speed},scale=${W}:${H}[base]`);
  }
  parts.push(overlayFile ? `[1:v]scale=${W}:${H}[top];[base][top]overlay=0:0,format=yuv420p[v]` : '[base]format=yuv420p[v]');

  const tempo = edit.speed !== 1 ? `,atempo=${edit.speed.toFixed(3)}` : '';
  if (plan.inputs.length === 1) parts.push(`${soundIn(plan.inputs[0].index)}volume=${plan.inputs[0].volume.toFixed(2)}${tempo}[a]`);
  else if (plan.inputs.length > 1) {
    // pan takes a negative gain too (a source taken out of the mix).
    parts.push(...plan.inputs.map((entry, at) => `${soundIn(entry.index)}pan=stereo|c0=${entry.volume.toFixed(3)}*c0|c1=${entry.volume.toFixed(3)}*c1[m${at}]`));
    parts.push(`${plan.inputs.map((_, at) => `[m${at}]`).join('')}amix=inputs=${plan.inputs.length}:normalize=0:dropout_transition=0${tempo},alimiter=limit=0.97:level=disabled[a]`);
  }
  const keyEvery = Math.round(Math.min(details.fps, 60) * 2);
  const video = edit.megabytes > 0
    ? exportEncoder(encoder?.name ?? 'x264', kbps, keyEvery)
    : encoderArgs(encoder?.name ?? 'x264', kbps, Math.min(details.fps, 60), 'high', keyEvery);
  const partial = `${target}.part.mp4`;
  const args = [
    '-hide_banner', '-v', 'error', '-y', '-progress', 'pipe:1', '-nostats',
    '-ss', edit.start.toFixed(3), '-to', edit.end.toFixed(3), '-i', source,
    ...(overlayFile ? ['-i', overlayFile] : []),
    '-filter_complex', parts.join(';'),
    '-map', '[v]', ...video,
    ...(plan.inputs.length ? ['-map', '[a]', '-c:a', 'aac', '-b:a', `${audioKbps}k`, '-ar', '48000'] : []),
    '-movflags', '+faststart', partial,
  ];
  const { code, log } = await runFfmpeg(args, 30 * 60_000, (seconds) => progress(Math.min(1, seconds / Math.max(0.1, length))));
  if (overlayFile) await rm(overlayFile, { force: true }).catch(() => undefined);
  if (code !== 0 || !existsSync(partial)) {
    await rm(partial, { force: true }).catch(() => undefined);
    console.warn('Clips: export failed:', log.trim().slice(-600));
    throw new Error('The clip could not be made.');
  }
  await rename(partial, target);
  progress(1);
  return (await stat(target)).size;
}

/** For a size limit: an even bitrate that stays under it. */
function exportEncoder(name: string, kbps: number, keyEvery: number) {
  const rate = ['-b:v', `${kbps}k`, '-maxrate', `${Math.round(kbps * 1.15)}k`, '-bufsize', `${kbps * 2}k`, '-g', String(keyEvery)];
  if (name === 'nvenc') return ['-c:v', 'h264_nvenc', '-preset', 'p6', '-tune', 'hq', '-rc', 'vbr', '-multipass', 'qres', '-spatial_aq', '1', ...rate];
  if (name === 'amf') return ['-c:v', 'h264_amf', '-usage', 'transcoding', '-quality', 'quality', '-rc', 'vbr_peak', ...rate];
  if (name === 'qsv') return ['-c:v', 'h264_qsv', '-preset', 'slow', ...rate];
  return ['-c:v', 'libx264', '-preset', 'medium', ...rate];
}

/** Six pictures spread over the clip (JPEG, 640 wide), for the Community server to check; the first is its cover. */
export async function clipFrames(file: string, duration: number) {
  const frames: Buffer[] = [];
  for (const at of [0.08, 0.25, 0.42, 0.58, 0.75, 0.92]) {
    const picture = await new Promise<Buffer>((resolve) => {
      const child = spawn(ffmpegPath(), ['-hide_banner', '-v', 'error', '-ss', (duration * at).toFixed(2), '-i', file, '-frames:v', '1', '-vf', 'scale=640:-2', '-q:v', '6', '-f', 'image2', '-c:v', 'mjpeg', 'pipe:1'], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
      const chunks: Buffer[] = [];
      child.stdout.on('data', (data: Buffer) => chunks.push(data));
      child.on('error', () => resolve(Buffer.alloc(0)));
      child.on('close', () => resolve(Buffer.concat(chunks)));
    });
    if (picture.length > 100 && picture.length < 300_000) frames.push(picture);
  }
  if (!frames.length) throw new Error('Pictures could not be taken from the clip.');
  return frames;
}

/** Puts the file itself on the clipboard, so it can be pasted into Discord, a chat or a folder. */
export function copyFileToClipboard(file: string) {
  return new Promise<void>((resolve, reject) => {
    const quoted = `'${file.replace(/'/g, "''")}'`;
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-STA', '-Command', `Set-Clipboard -LiteralPath ${quoted}`], { windowsHide: true, stdio: 'ignore' });
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error('The clip could not be copied.'))));
  });
}
