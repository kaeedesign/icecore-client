// The clip recorder: ffmpeg grabs the screen with Desktop Duplication (DXGI, like OBS's display capture, Medal or
// SteelSeries Moments) and encodes it on the graphics card (NVENC, AMF or Quick Sync). The picture stays on the
// graphics card from the grab to the encoder, so recording costs the game almost nothing (about 2% of one processor
// core). Windows Graphics Capture, which Chromium uses, is not involved: that is what hid the mouse cursor in
// Minecraft's menus.
// ffmpeg writes one-second pieces without a break; a clip copies the last pieces into one MP4 without encoding again,
// so taking a clip is instant and the game never notices. When Windows takes the screen away for a moment (the game
// switching to fullscreen, a resolution change) or the recorded window moves, ffmpeg is started again and the pieces
// carry on.
// The picture is encoded for a quality, not a fixed bitrate: a still menu costs almost nothing, so clips stay small.
// Sound comes as several tracks (clip-helpers.ts): track 1 is the mix everybody hears, the others (game, microphone,
// Discord, music, browser) are for the clip editor.
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { constants, setPriority } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { app } from 'electron';
import { AUDIO_TRACKS } from './clip-helpers';

const here = dirname(fileURLToPath(import.meta.url));
const PIECE_SECONDS = 1;
const STEREO = 2;

export function ffmpegPath() {
  const packaged = join(process.resourcesPath ?? '', 'ffmpeg', 'ffmpeg.exe');
  if (app.isPackaged && existsSync(packaged)) return packaged;
  const dev = join(here, '../../node_modules/ffmpeg-static/ffmpeg.exe');
  return existsSync(dev) ? dev : packaged;
}

export function runFfmpeg(args: string[], timeout = 15000, progress?: (seconds: number) => void) {
  return new Promise<{ code: number | null; log: string }>((resolve) => {
    const child = spawn(ffmpegPath(), args, { windowsHide: true, stdio: ['ignore', progress ? 'pipe' : 'ignore', 'pipe'] });
    let log = '';
    child.stderr?.on('data', (data: Buffer) => { log = (log + data.toString()).slice(-20000); });
    if (progress) {
      let text = '';
      child.stdout?.on('data', (data: Buffer) => {
        text += data.toString();
        const found = [...text.matchAll(/out_time_us=(\d+)/g)].pop();
        if (found) progress(Number(found[1]) / 1e6);
        text = text.slice(-200);
      });
    }
    const timer = setTimeout(() => child.kill(), timeout);
    child.on('error', () => { clearTimeout(timer); resolve({ code: -1, log }); });
    child.on('close', (code) => { clearTimeout(timer); resolve({ code, log }); });
  });
}
const run = runFfmpeg;

/** The screens Desktop Duplication sees, in its own order, with their size in pixels. */
let outputs: Array<{ index: number; width: number; height: number }> | undefined;
export async function dxgiOutputs() {
  if (outputs?.length) return outputs;
  const found: Array<{ index: number; width: number; height: number }> = [];
  for (let index = 0; index < 8; index++) {
    const { log } = await run(['-hide_banner', '-v', 'verbose', '-f', 'lavfi', '-i', `ddagrab=output_idx=${index}:framerate=1`, '-frames:v', '1', '-f', 'null', '-'], 8000);
    const size = /Opened dxgi output \d+ with dimensions (\d+)x(\d+)/.exec(log);
    if (!size) { if (/Failed to enumerate DXGI output/.test(log)) break; continue; }
    found.push({ index, width: Number(size[1]), height: Number(size[2]) });
  }
  outputs = found;
  return found;
}

export type Quality = 'small' | 'balanced' | 'high';
/** What is recorded: one screen, or a part of it (a window). Sizes are even, as the encoders need. */
export type CaptureArea = { output: number; width: number; height: number; crop?: { x: number; y: number } };
export type CaptureSound =
  | { kind: 'tracks'; everything: number; microphone: number; separate: boolean }
  | { kind: 'stereo'; sampleRate: number };
export type CaptureOptions = { area: CaptureArea; fps: number; seconds: number; quality: Quality; sound?: CaptureSound };

/** kbit/s for a picture of this size: roughly 2.8 Mbit/s (small), 5.5 (balanced) or 10 (high) for 1080p at 30 frames. */
export function videoKbps(width: number, height: number, fps: number, quality: Quality) {
  const per = { small: 0.045, balanced: 0.09, high: 0.16 }[quality];
  return Math.round(Math.min(40000, Math.max(1500, width * height * fps * per / 1000)));
}

type Encoder = { name: string; direct: boolean; cpu?: boolean };
/** Fastest first. A graphics card encoder takes the grabbed picture straight from the graphics card ("direct"). */
const ENCODERS: Encoder[] = [
  { name: 'nvenc', direct: true },
  { name: 'amf', direct: true },
  { name: 'qsv', direct: false },
  { name: 'x264', direct: false, cpu: true },
];
/** Encoder settings for a quality: as good as it needs to be, as small as it can. */
export function encoderArgs(name: string, kbps: number, fps: number, quality: Quality, keyEvery = fps * PIECE_SECONDS) {
  const peak = Math.round(kbps * 1.8);
  const rate = ['-b:v', `${kbps}k`, '-maxrate', `${peak}k`, '-bufsize', `${peak * 2}k`];
  const gop = ['-g', String(keyEvery), '-bf', '0'];
  const level = { small: 0, balanced: 1, high: 2 }[quality];
  if (name === 'nvenc') return ['-c:v', 'h264_nvenc', '-preset', 'p4', '-tune', 'hq', '-rc', 'vbr', '-cq', String([33, 28, 23][level]), ...rate, '-spatial_aq', '1', ...gop];
  if (name === 'amf') return ['-c:v', 'h264_amf', '-usage', 'transcoding', '-quality', 'balanced', '-rc', 'vbr_peak', ...rate, ...gop];
  if (name === 'qsv') return ['-c:v', 'h264_qsv', '-preset', 'medium', ...rate, ...gop];
  return ['-c:v', 'libx264', '-preset', 'ultrafast', '-tune', 'zerolatency', '-crf', String([30, 26, 22][level]), '-maxrate', `${peak}k`, '-bufsize', `${peak * 2}k`, ...gop, '-threads', '2'];
}

let encoderName: string | undefined;
/** The first encoder that works on this computer, tried on a small made-up picture (the screen may be busy). */
export async function pickEncoder() {
  const known = ENCODERS.find((item) => item.name === encoderName);
  if (known) return known;
  for (const encoder of ENCODERS) {
    const { code } = await run(['-hide_banner', '-v', 'error', '-f', 'lavfi', '-i', 'color=c=black:s=640x360:r=30', '-frames:v', '5', ...encoderArgs(encoder.name, 2000, 30, 'balanced'), '-f', 'null', '-'], 10000);
    if (code === 0) { encoderName = encoder.name; return encoder; }
  }
  return undefined;
}

/** Encoding on the processor: at most this many lines, so the game keeps its frames on weaker computers. */
const CPU_HEIGHT = 720;
function grab(area: CaptureArea, fps: number, download: boolean, cpu: boolean) {
  const place = area.crop ? `:video_size=${area.width}x${area.height}:offset_x=${area.crop.x}:offset_y=${area.crop.y}` : '';
  return `ddagrab=output_idx=${area.output}:framerate=${fps}:draw_mouse=1${place}${download ? ',hwdownload,format=bgra' : ''}${cpu ? `,scale=-2:'min(${CPU_HEIGHT},ih)':flags=fast_bilinear` : ''}${download ? ',format=yuv420p' : ''}`;
}

type Session = {
  folder: string;
  options: CaptureOptions;
  encoder: Encoder;
  /** The picture goes through memory once (the encoder is on another graphics card than the screen). */
  download: boolean;
  generation: number;
  /** Picture size of each run: pieces of different sizes cannot be joined without encoding again. */
  sizes: Map<number, string>;
  child?: ChildProcess;
  restart?: ReturnType<typeof setTimeout>;
  silence?: ReturnType<typeof setInterval>;
  lastSound: number;
  quickFails: number;
  stopped: boolean;
};
let session: Session | undefined;
let onTrouble: (message: string) => void = () => undefined;

export const captureRunning = () => Boolean(session && !session.stopped);
export function onCaptureTrouble(listener: (message: string) => void) { onTrouble = listener; }

const channelsOf = (sound: CaptureSound) => (sound.kind === 'tracks' ? AUDIO_TRACKS.length * STEREO : STEREO);
const rateOf = (sound: CaptureSound) => (sound.kind === 'tracks' ? 48000 : sound.sampleRate);

/** The sound part of ffmpeg's filter and its outputs: the mix first, then each source on its own. */
function soundArgs(sound: CaptureSound, quality: Quality) {
  const mixKbps = quality === 'small' ? 96 : 128;
  const trackKbps = quality === 'small' ? 32 : 64;
  if (sound.kind === 'stereo') {
    return { filter: ';[0:a]aresample=async=1000:first_pts=0[a0]', maps: ['-map', '[a0]'], codec: ['-c:a', 'aac', '-b:a', `${mixKbps}k`, '-ar', '48000'] };
  }
  const index = (name: typeof AUDIO_TRACKS[number]) => AUDIO_TRACKS.indexOf(name) * STEREO;
  const everything = index('everything');
  const microphone = index('microphone');
  const mix = (side: number) => [sound.everything > 0 ? `${sound.everything.toFixed(2)}*c${everything + side}` : '', sound.microphone > 0 ? `${sound.microphone.toFixed(2)}*c${microphone + side}` : ''].filter(Boolean).join('+') || `0*c${side}`;
  const parts = [`pan=stereo|c0=${mix(0)}|c1=${mix(1)}`];
  const names = ['mix'];
  if (sound.separate) for (const name of AUDIO_TRACKS.slice(1)) { parts.push(`pan=stereo|c0=c${index(name)}|c1=c${index(name) + 1}`); names.push(name); }
  const labels = parts.map((_, at) => `[s${at}]`).join('');
  const filter = `;[0:a]aresample=async=1000:first_pts=0${parts.length > 1 ? `,asplit=${parts.length}${labels}` : '[s0]'};` + parts.map((part, at) => `[s${at}]${part}[a${at}]`).join(';');
  const maps = parts.flatMap((_, at) => ['-map', `[a${at}]`]);
  const codec = ['-c:a', 'aac', '-ar', '48000', ...parts.flatMap((_, at) => [`-b:a:${at}`, `${at ? trackKbps : mixKbps}k`]), ...names.flatMap((name, at) => [`-metadata:s:a:${at}`, `title=${name}`])];
  return { filter, maps, codec };
}

function spawnGeneration(current: Session) {
  if (current.stopped) return;
  current.generation++;
  const { area, fps, quality, sound } = current.options;
  current.sizes.set(current.generation, `${area.output}:${area.width}x${area.height}`);
  const prefix = `g${current.generation}`;
  const input = sound
    ? ['-f', 's16le', '-ar', String(rateOf(sound)), '-ac', String(channelsOf(sound)), '-use_wallclock_as_timestamps', '1', '-thread_queue_size', '1024', '-i', 'pipe:0']
    : [];
  const audio = sound ? soundArgs(sound, quality) : { filter: '', maps: [], codec: [] };
  const height = current.encoder.cpu ? Math.min(CPU_HEIGHT, area.height) : area.height;
  const kbps = videoKbps(Math.round(area.width * height / area.height), height, fps, quality);
  const kept = current.options.seconds + 15;
  const args = [
    '-hide_banner', '-v', 'error', '-nostats',
    ...input,
    '-filter_complex', `${grab(area, fps, current.download, Boolean(current.encoder.cpu))}[v]${audio.filter}`,
    '-map', '[v]', ...encoderArgs(current.encoder.name, kbps, fps, quality), ...audio.maps, ...audio.codec,
    '-f', 'segment', '-segment_time', String(PIECE_SECONDS), '-segment_wrap', String(kept),
    '-segment_list', join(current.folder, `${prefix}.csv`), '-segment_list_type', 'csv', '-segment_list_size', String(kept),
    '-segment_format', 'mpegts',
    join(current.folder, `${prefix}-%03d.ts`),
  ];
  const child = spawn(ffmpegPath(), args, { windowsHide: true, stdio: [sound ? 'pipe' : 'ignore', 'ignore', 'pipe'] });
  current.child = child;
  const began = Date.now();
  let log = '';
  child.stderr?.on('data', (data: Buffer) => { log = (log + data.toString()).slice(-3000); });
  child.stdin?.on('error', () => undefined);
  child.on('error', () => undefined);
  child.on('close', () => {
    if (current.child === child) current.child = undefined;
    if (current.stopped) return;
    const lasted = Date.now() - began;
    // Windows took the screen away (the game switched how it is shown, often an OpenGL game in fullscreen on NVIDIA).
    // Every new start makes the driver switch again, which the game feels as a stutter: so it is not retried quickly.
    const screenLost = /887a0026|ACCESS_LOST|ReleaseFrame|AcquireNextFrame/i.test(log);
    const failed = lasted < 8000 || (screenLost && lasted < 90_000);
    current.quickFails = failed ? current.quickFails + 1 : 0;
    // The encoder may not take the picture straight from another graphics card: once through memory instead.
    // Not when the screen was lost: that is not the encoder, and the copy costs much of a processor core.
    if (failed && !screenLost && current.quickFails === 2 && current.encoder.direct && !current.download) current.download = true;
    if (current.quickFails === 4) {
      console.warn('Clips: ffmpeg keeps stopping:', log.trim().slice(-500));
      onTrouble(screenLost
        ? 'Windows keeps stopping the recording of this screen, which can make the game stutter, so clips pause for a while. Playing in a window, or turning off G-SYNC/HDR for the game, usually helps.'
        : 'The clip recorder keeps stopping.');
    }
    // Pieces from older runs stay usable; only the two runs before this one are kept.
    void cleanGenerations(current);
    // After a few failures in a row: 30 seconds, then 1, 2 and at most 5 minutes between tries.
    const wait = current.quickFails < 3 ? (current.quickFails ? 1000 * current.quickFails : 300) : Math.min(300_000, 30_000 * 2 ** (current.quickFails - 3));
    current.restart = setTimeout(() => spawnGeneration(current), wait);
  });
  // The game first: the recorder only gets what is left.
  try { if (child.pid) setPriority(child.pid, constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* Not allowed: fine. */ }
}

async function cleanGenerations(current: Session) {
  const names = await readdir(current.folder).catch(() => [] as string[]);
  for (const name of names) {
    const generation = Number(/^g(\d+)[-.]/.exec(name)?.[1]);
    if (generation && generation < current.generation - 1) await rm(join(current.folder, name), { force: true }).catch(() => undefined);
  }
}

/** Starts recording. With `sound`, the sound comes through `captureSound`. */
export async function startCapture(options: CaptureOptions): Promise<string | undefined> {
  stopCapture();
  if (!existsSync(ffmpegPath())) return 'The clip recorder (ffmpeg) is missing.';
  const encoder = await pickEncoder();
  if (!encoder) return 'This computer has no video encoder that ffmpeg can use.';
  const folder = join(app.getPath('temp'), 'icecore-clip-buffer');
  await rm(folder, { recursive: true, force: true }).catch(() => undefined);
  await mkdir(folder, { recursive: true });
  const current: Session = { folder, options, encoder, download: !encoder.direct, generation: 0, sizes: new Map(), lastSound: Date.now(), quickFails: 0, stopped: false };
  session = current;
  spawnGeneration(current);
  const sound = options.sound;
  if (sound) {
    // ffmpeg waits for sound before it writes; when none comes (the helper stopped, the window hangs) it gets silence.
    current.silence = setInterval(() => {
      if (Date.now() - current.lastSound < 300) return;
      current.lastSound = Date.now();
      writeSound(current, Buffer.alloc(Math.round(rateOf(sound) * 0.2) * channelsOf(sound) * 2));
    }, 100);
  }
  return undefined;
}

/** Records another part of the screens from now on (the window moved, the game went to another screen). */
export function moveCapture(area: CaptureArea) {
  const current = session;
  if (!current || current.stopped) return;
  const now = current.options.area;
  if (now.output === area.output && now.width === area.width && now.height === area.height && now.crop?.x === area.crop?.x && now.crop?.y === area.crop?.y) return;
  current.options = { ...current.options, area };
  current.quickFails = 0;
  if (current.child && current.child.exitCode === null) { current.child.stdin?.end(); current.child.kill(); }
}

function writeSound(current: Session, bytes: Uint8Array) {
  const stdin = current.child?.stdin;
  if (stdin && !stdin.destroyed && stdin.writableLength < 4_000_000) stdin.write(bytes);
}

/** Sound in the format given to `startCapture`. */
export function captureSound(bytes: Uint8Array) {
  if (!session?.options.sound || session.stopped) return;
  session.lastSound = Date.now();
  writeSound(session, bytes);
}

export function stopCapture() {
  const current = session;
  session = undefined;
  if (!current) return;
  current.stopped = true;
  clearTimeout(current.restart);
  clearInterval(current.silence);
  const child = current.child;
  if (child && child.exitCode === null) { child.stdin?.destroy(); child.kill(); }
  setTimeout(() => void rm(current.folder, { recursive: true, force: true }).catch(() => undefined), 1500);
}

/** Puts the last moments into one MP4 at `target`, without encoding again. */
export async function saveCapture(target: string): Promise<boolean> {
  const current = session;
  if (!current || current.stopped) return false;
  // The moment itself is in the piece being written now: wait for it to be finished.
  await new Promise((resolve) => setTimeout(resolve, (PIECE_SECONDS + 0.4) * 1000));
  const pieces: Array<{ file: string; length: number }> = [];
  // Only runs with the same picture size as the newest one join into one file.
  const size = current.sizes.get(current.generation);
  let first = current.generation;
  while (first > 1 && first > current.generation - 2 && current.sizes.get(first - 1) === size) first--;
  for (let generation = first; generation <= current.generation; generation++) {
    const list = await readFile(join(current.folder, `g${generation}.csv`), 'utf8').catch(() => '');
    for (const line of list.split(/\r?\n/)) {
      const [name, start, end] = line.split(',');
      if (!name || !end) continue;
      const file = join(current.folder, name);
      if (existsSync(file)) pieces.push({ file, length: Math.max(0, Number(end) - Number(start)) });
    }
  }
  if (!pieces.length) return false;
  const chosen: typeof pieces = [];
  let total = 0;
  for (let index = pieces.length - 1; index >= 0 && total < current.options.seconds; index--) { chosen.unshift(pieces[index]); total += pieces[index].length; }
  // The concat list joins the pieces one after another, also across a restart of the recorder.
  const listFile = join(current.folder, `clip-${Date.now()}.txt`);
  await writeFile(listFile, chosen.map((piece) => `file '${piece.file.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n'), 'utf8');
  const { code, log } = await run(['-hide_banner', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', listFile, '-map', '0', '-c', 'copy', '-movflags', '+faststart', target], 30000);
  await rm(listFile, { force: true }).catch(() => undefined);
  if (code !== 0) console.warn('Clips: could not join the pieces:', log.trim().slice(-400));
  return code === 0 && existsSync(target);
}
