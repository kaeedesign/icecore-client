// Clips: while Minecraft runs, ffmpeg keeps recording the game's screen on the graphics card (clip-capture.ts), so
// the last minute can be saved at any moment: with a key, or by saying the island's name and "clip that".
// Voice commands use Windows' own offline speech recognition, fed with the microphone the player chose, only while
// the player has them turned on.
// Clips are saved as MP4 files (older ones may be WebM) in the launcher's data folder and shown in Gallery → Clips.
import { createHash } from 'node:crypto';
import { freemem } from 'node:os';
import { spawn, type ChildProcess } from 'node:child_process';
import { createServer, type Server, type Socket } from 'node:net';
import listenerSource from './voice-listener.cs?raw';
import { createReadStream, existsSync } from 'node:fs';
import { Readable } from 'node:stream';
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
import { BrowserWindow, app, clipboard, desktopCapturer, globalShortcut, ipcMain, protocol, screen, shell } from 'electron';
import { keepComposed, makeBorderless, prepareFullscreen } from './game-fullscreen';
import { captureRunning, captureSound, moveCapture, runFfmpeg, onCaptureTrouble, saveCapture, startCapture, stopCapture, type CaptureArea, type CaptureSound, type Quality } from './clip-capture';
import { AUDIO_TRACKS, microphoneNames, screenPlaces, startAudioTracks, watchWindow, type ScreenPlace, type WindowPlace } from './clip-helpers';
import { checkEdit, clipDetails, clipFrames, copyFileToClipboard, exportClip, silentTracks, trackLag } from './clip-editor';
import { shareCommunityClip, uploadCommunityClip } from './community';

export type ClipSettings = {
  /** Record while playing, so clips can be saved. */
  enabled: boolean;
  /** An Electron accelerator, like "Alt+C". */
  hotkey: string;
  /** Saying "<island name> clip that" saves a clip. */
  voiceClip: boolean;
  /** Voice commands in the launcher ("<island name> play", "open mods"…). */
  voiceCommands: boolean;
  islandName: string;
  /** The computer's sound (game, Discord, music…) in clips. */
  sound: boolean;
  /** Its volume in the clip, 0 to 2. */
  soundVolume: number;
  /** The microphone in clips. */
  microphone: boolean;
  /** A microphone's name; '' for Windows' default one. */
  microphoneName: string;
  microphoneVolume: number;
  /** Each sound source on its own track as well, to change them in the editor. */
  separateTracks: boolean;
  /** What is recorded: 'game' (the screen the game is on), 'game-window', 'screen:<n>' or 'window:<title>'. */
  capture: string;
  /** How much a clip keeps, in seconds. */
  seconds: number;
  fps: number;
  quality: Quality;
};
export type ClipInfo = { id: string; name: string; size: number; time: number; url: string };

const defaults: ClipSettings = {
  enabled: true, hotkey: 'Alt+C', voiceClip: false, voiceCommands: false, islandName: '', sound: true, soundVolume: 1,
  microphone: false, microphoneName: '', microphoneVolume: 1, separateTracks: true, capture: 'game', seconds: 60, fps: 30, quality: 'small',
};
const CLIP_LENGTHS = [15, 30, 60, 90, 120];
const validCapture = (value: unknown) => typeof value === 'string' && (/^(game|game-window)$/.test(value) || /^screen:\d{1,2}$/.test(value) || /^window:.{1,200}$/s.test(value));
const volume = (value: unknown, fallback: number) => (typeof value === 'number' && Number.isFinite(value) ? Math.min(2, Math.max(0, value)) : fallback);
function cleanSettings(saved: Partial<ClipSettings>, base: ClipSettings): ClipSettings {
  return {
    ...base,
    ...(typeof saved.sound === 'boolean' ? { sound: saved.sound } : {}),
    soundVolume: volume(saved.soundVolume, base.soundVolume),
    ...(typeof saved.microphone === 'boolean' ? { microphone: saved.microphone } : {}),
    ...(typeof saved.microphoneName === 'string' ? { microphoneName: saved.microphoneName.slice(0, 200) } : {}),
    microphoneVolume: volume(saved.microphoneVolume, base.microphoneVolume),
    ...(typeof saved.separateTracks === 'boolean' ? { separateTracks: saved.separateTracks } : {}),
    ...(validCapture(saved.capture) ? { capture: saved.capture! } : {}),
    ...(CLIP_LENGTHS.includes(Number(saved.seconds)) ? { seconds: Number(saved.seconds) } : {}),
    ...([30, 60].includes(Number(saved.fps)) ? { fps: Number(saved.fps) } : {}),
    ...(['small', 'balanced', 'high'].includes(String(saved.quality)) ? { quality: saved.quality as Quality } : {}),
  };
}
let settings: ClipSettings = { ...defaults };
const settingsPath = () => join(app.getPath('userData'), 'clips-settings.json');
export const clipsFolder = () => join(app.getPath('userData'), 'clips');

let recorder: BrowserWindow | undefined;
let recording = false;
let gameFolder: string | undefined;
let gameName = 'Minecraft';
let findTimer: ReturnType<typeof setInterval> | undefined;
let registeredKey: string | undefined;
let speech: ChildProcess | undefined;
let speechPhrases = '';
let micServer: Server | undefined;
let micSocket: Socket | undefined;
let notify: (channel: string, value: unknown) => void = () => undefined;

/** Must run before the app is ready: the clips' own address, so the launcher can play them. */
export function registerClipScheme() {
  protocol.registerSchemesAsPrivileged([{ scheme: 'icecore-clip', privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true, corsEnabled: true } }]);
}

const cleanName = (value: unknown) => typeof value === 'string' ? value.replace(/[^\p{L}\p{N} ]/gu, '').trim().slice(0, 16) : '';
function validAccelerator(value: unknown) {
  if (typeof value !== 'string' || value.length > 40) return false;
  return /^((Ctrl|Control|Alt|Shift|Super|CommandOrControl)\+){0,3}([A-Z0-9]|F([1-9]|1[0-9]|2[0-4])|Insert|Home|End|PageUp|PageDown|Pause|Scrolllock|Numlock|num[0-9])$/i.test(value);
}

async function loadSettings() {
  try {
    const saved = JSON.parse(await readFile(settingsPath(), 'utf8')) as Partial<ClipSettings>;
    settings = cleanSettings(saved, {
      ...defaults,
      enabled: saved.enabled !== false,
      hotkey: validAccelerator(saved.hotkey) ? saved.hotkey! : defaults.hotkey,
      voiceClip: saved.voiceClip === true,
      voiceCommands: saved.voiceCommands === true,
      islandName: cleanName(saved.islandName),
    });
  } catch { /* Defaults. */ }
}

export function getClipSettings() {
  return settings;
}

export async function setClipSettings(change: Partial<ClipSettings>) {
  if (change.hotkey !== undefined && !validAccelerator(change.hotkey)) throw new Error('That key cannot be used. Try a letter or F-key with Alt or Ctrl.');
  settings = {
    ...settings,
    ...(typeof change.enabled === 'boolean' ? { enabled: change.enabled } : {}),
    ...(change.hotkey !== undefined ? { hotkey: change.hotkey } : {}),
    ...(typeof change.voiceClip === 'boolean' ? { voiceClip: change.voiceClip } : {}),
    ...(typeof change.voiceCommands === 'boolean' ? { voiceCommands: change.voiceCommands } : {}),
    // An empty name never replaces a saved one: a second launcher window that could not read its saved island (another
    // ICECORE open at the same time) sent "" and the island stopped hearing "hey <name>".
    ...(change.islandName !== undefined && cleanName(change.islandName) ? { islandName: cleanName(change.islandName) } : {}),
  };
  const before = recordingShape();
  settings = cleanSettings(change, settings);
  await writeFile(settingsPath(), JSON.stringify(settings, null, 2), 'utf8');
  // How it records changed while playing: start again with the new settings.
  if (recording && settings.enabled && recordingShape() !== before) { stopRecording(); void startRecording(); }
  if (gameFolder && settings.enabled && !recording) void startRecording();
  if (!settings.enabled && recording) stopRecording();
  updateHotkey();
  updateSpeech();
  return settings;
}

/** The game's own Clips switch (Preferences in the ICECORE menu), saved in the instance's config file. */
async function gameAllowsClips(folder: string) {
  try {
    const text = await readFile(join(folder, 'config', 'icecore-client.properties'), 'utf8');
    return !/^\s*clipsEnabled\s*=\s*false\s*$/m.test(text);
  } catch {
    return true;
  }
}

function recorderWindow() {
  if (recorder && !recorder.isDestroyed()) return recorder;
  recorder = new BrowserWindow({
    show: false,
    width: 320,
    height: 200,
    webPreferences: {
      preload: join(here, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // It must keep recording while hidden.
      backgroundThrottling: false,
    },
  });
  const url = process.env.ELECTRON_RENDERER_URL;
  if (url) void recorder.loadURL(`${url.replace(/\/$/, '')}/recorder.html`);
  else void recorder.loadFile(join(here, '../renderer/recorder.html'));
  recorder.on('closed', () => { recorder = undefined; });
  return recorder;
}

/** Finds the Minecraft window among the open windows (by its title). */
async function findGameWindow() {
  const sources = await desktopCapturer.getSources({ types: ['window'], thumbnailSize: { width: 0, height: 0 }, fetchWindowIcons: false });
  return sources.find((source) => /^minecraft/i.test(source.name) && !/launcher|icecore/i.test(source.name));
}

/** Everything that changes how it records: when one of these changes while playing, recording starts again. */
const recordingShape = () => JSON.stringify([settings.sound, settings.soundVolume, settings.microphone, settings.microphoneName, settings.microphoneVolume, settings.separateTracks, settings.capture, settings.seconds, settings.fps, settings.quality]);

/** The part of the screens a window covers, in Desktop Duplication's terms: its whole screen, or only the window. */
function areaOf(place: { left: number; top: number; right: number; bottom: number }, screens: ScreenPlace[], crop: boolean): CaptureArea | undefined {
  const x = (place.left + place.right) / 2;
  const y = (place.top + place.bottom) / 2;
  const on = screens.find((item) => x >= item.left && x < item.right && y >= item.top && y < item.bottom) ?? screens[0];
  if (!on) return undefined;
  const whole: CaptureArea = { output: on.index, width: on.right - on.left, height: on.bottom - on.top };
  if (!crop) return whole;
  const left = Math.max(place.left, on.left);
  const top = Math.max(place.top, on.top);
  const width = Math.floor((Math.min(place.right, on.right) - left) / 2) * 2;
  const height = Math.floor((Math.min(place.bottom, on.bottom) - top) / 2) * 2;
  if (width < 64 || height < 64 || (width >= whole.width && height >= whole.height)) return whole;
  return { output: on.index, width, height, crop: { x: left - on.left, y: top - on.top } };
}

let runId = 0;
let stopWatches: Array<() => void> = [];
let stopSound: (() => void) | undefined;

async function startRecording() {
  if (recording || !gameFolder || !settings.enabled) return;
  if (!await gameAllowsClips(gameFolder)) return;
  clearInterval(findTimer);
  const attempt = async () => {
    if (!gameFolder || recording) { clearInterval(findTimer); return; }
    const game = await findGameWindow().catch(() => undefined);
    if (!game) return;
    clearInterval(findTimer);
    borderlessWhileLoading();
    recording = true;
    const run = ++runId;
    updateHotkey();
    updateSpeech();
    try {
      await beginRecording(run, game);
    } catch (error) {
      console.warn('Clips:', error);
      if (run === runId) { notify('clips:notice', 'Clips could not record the game.'); stopRecording(); }
    }
  };
  findTimer = setInterval(() => void attempt(), 4000);
  void attempt();
}

/** Follows what is recorded (the game, a window or a screen), then starts the picture and the sound. */
async function beginRecording(run: number, game: Electron.DesktopCapturerSource) {
  const screens = await screenPlaces().catch(() => [] as ScreenPlace[]);
  let fixed: CaptureArea | undefined;
  let target = game;
  let crop = settings.capture === 'game-window';
  if (settings.capture.startsWith('screen:')) {
    const wanted = screens.find((item) => item.index === Number(settings.capture.slice(7))) ?? screens[0];
    fixed = wanted ? { output: wanted.index, width: wanted.right - wanted.left, height: wanted.bottom - wanted.top } : undefined;
  } else if (settings.capture.startsWith('window:')) {
    const title = settings.capture.slice(7);
    const windows = await desktopCapturer.getSources({ types: ['window'], thumbnailSize: { width: 0, height: 0 }, fetchWindowIcons: false }).catch(() => []);
    const other = windows.find((source) => source.name === title) ?? windows.find((source) => source.name.toLowerCase().includes(title.toLowerCase()));
    if (other) { target = other; crop = true; }
  }
  // The game's own sound track needs its process, which its window tells.
  let gamePid = 0;
  // A game window exactly over its screen is made one row taller (hidden below the edge): recordable without stutters.
  const composed: number[] = [];
  const followsGame = target === game;
  let gameSource = game;
  const keepGameComposed = (place: { left: number; top: number; right: number; bottom: number }) => {
    if (!followsGame) return;
    if (!screens.some((item) => item.left === place.left && item.top === place.top && item.right === place.right && item.bottom === place.bottom)) return;
    const now = Date.now();
    // Not more than a few times a minute, in case something keeps putting it back.
    while (composed.length && now - composed[0] > 60_000) composed.shift();
    if (composed.length >= 4) return;
    composed.push(now);
    keepComposed(gameSource.id, place);
  };
  const first = new Promise<CaptureArea | undefined>((resolve) => {
    let done = false;
    const timer = setTimeout(() => { if (!done) { done = true; resolve(fixed); } }, 6000);
    const follow = (place: WindowPlace) => {
      if (run !== runId || typeof place !== 'object') return;
      keepGameComposed(place);
      const area = fixed ?? areaOf(place, screens, crop);
      if (!area) return;
      if (!done) { done = true; clearTimeout(timer); resolve(area); } else moveCapture(area);
    };
    // Some loaders (NeoForge, Forge) show their own loading window first and then open the game's: when the window
    // that is followed closes while the game runs, the new one is found and followed.
    const follows = (source: Electron.DesktopCapturerSource, tries = 0) => {
      void watchWindow(source.id, (place) => {
        if (place !== 'gone') { follow(place); return; }
        if (run !== runId || !followsGame) return;
        setTimeout(() => {
          if (run !== runId) return;
          void findGameWindow().then((next) => {
            if (run !== runId) return;
            if (next && next.id !== source.id) { gameSource = next; follows(next); } else if (tries < 20) follows(source, tries + 1);
          }).catch(() => undefined);
        }, 1500);
      }, (pid) => { if (followsGame) gamePid = pid; })
        .then((stop) => { if (run === runId) stopWatches.push(stop); else stop(); });
    };
    follows(target);
    if (!followsGame) {
      void watchWindow(game.id, () => undefined, (pid) => { gamePid = pid; })
        .then((stop) => { if (run === runId) stopWatches.push(stop); else stop(); });
    }
  });
  const area = await first ?? (screens[0] ? { output: screens[0].index, width: screens[0].right - screens[0].left, height: screens[0].bottom - screens[0].top } : { output: 0, width: 1920, height: 1080 });
  if (run !== runId) return;
  const wantSound = settings.sound || settings.microphone;
  const sound: CaptureSound | undefined = wantSound
    ? { kind: 'tracks', everything: settings.sound ? settings.soundVolume : 0, microphone: settings.microphone ? settings.microphoneVolume : 0, separate: settings.separateTracks }
    : undefined;
  const problem = await startCapture({ area, fps: settings.fps, seconds: settings.seconds, quality: settings.quality, sound });
  if (run !== runId) return;
  if (problem) {
    console.warn('Clips:', problem);
    notify('clips:notice', `Clips could not record the game. ${problem}`);
    stopRecording();
    return;
  }
  if (sound) await startSoundTracks(run, gamePid);
}

/** The sound tracks (clip-helpers.ts). When they cannot start, the computer's sound comes from Chromium instead. */
/**
 * The game's process, found by its instance folder in its command line. A window called "Minecraft…" can belong to
 * another program (a browser tab, a chat), so its owner is only used when this finds nothing.
 */
async function gameProcessId(folder: string | undefined) {
  if (!folder || process.platform !== 'win32') return 0;
  const name = basename(folder).replace(/'/g, "''");
  const script = `Get-CimInstance Win32_Process -Filter "Name='java.exe' OR Name='javaw.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine.Contains('${name}') } | Sort-Object CreationDate -Descending | Select-Object -First 1 -ExpandProperty ProcessId`;
  return new Promise<number>((resolve) => {
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
    let text = '';
    child.stdout?.on('data', (data: Buffer) => { text += data.toString(); });
    child.on('error', () => resolve(0));
    child.on('close', () => { const pid = Number(text.trim()); resolve(Number.isInteger(pid) && pid > 0 ? pid : 0); });
    setTimeout(() => { child.kill(); resolve(0); }, 10_000);
  });
}

async function startSoundTracks(run: number, windowPid: number) {
  const gamePid = await gameProcessId(gameFolder) || windowPid;
  if (run !== runId || !recording) return;
  const began = Date.now();
  const stop = await startAudioTracks(gamePid, settings.microphone ? settings.microphoneName : '-', (bytes) => captureSound(bytes), (log) => {
    if (run !== runId || !recording) return;
    stopSound = undefined;
    if (Date.now() - began < 8000) {
      console.warn('Clips: the sound tracks could not start:', log.trim().slice(-400));
      if (settings.sound) chromiumSound();
      return;
    }
    setTimeout(() => { if (run === runId && recording) void startSoundTracks(run, gamePid); }, 2000);
  });
  if (run === runId && recording) stopSound = stop; else stop();
}

/** The older way: a hidden window hears what Windows plays (stereo). It goes on the "everything" track. */
function chromiumSound() {
  const window = recorderWindow();
  const send = () => window.webContents.send('clips:start', { sound: true });
  if (window.webContents.isLoading()) window.webContents.once('did-finish-load', send);
  else send();
}
let chromiumRate = 0;
/** Stereo from Chromium, spread over the tracks' channels (only at the tracks' 48 kHz). */
function chromiumToTracks(bytes: Uint8Array) {
  if (chromiumRate !== 48000) return;
  const frames = Math.floor(bytes.length / 4);
  const width = AUDIO_TRACKS.length * 4;
  const out = Buffer.alloc(frames * width);
  for (let frame = 0; frame < frames; frame++) out.set(bytes.subarray(frame * 4, frame * 4 + 4), frame * width);
  captureSound(out);
}

function stopRecording() {
  clearInterval(findTimer);
  runId++;
  for (const stop of stopWatches) stop();
  stopWatches = [];
  stopSound?.();
  stopSound = undefined;
  chromiumRate = 0;
  recording = false;
  stopCapture();
  if (recorder && !recorder.isDestroyed()) recorder.destroy();
  recorder = undefined;
  updateHotkey();
  updateSpeech();
}

let borderlessPending = false;
/** Before the game starts: fullscreen that clips can record (game-fullscreen.ts). */
export async function clipsPrepareGame(folder: string, version: string, loader: string) {
  borderlessPending = false;
  if (!settings.enabled) return;
  borderlessPending = await prepareFullscreen(folder, version, loader).catch(() => false);
}

/** Takes the frame off the game window a few times while the game loads (some loaders show a loading window first). */
function borderlessWhileLoading() {
  if (!borderlessPending) return;
  borderlessPending = false;
  for (const delay of [0, 12000, 30000, 60000]) {
    setTimeout(() => {
      if (!gameFolder) return;
      void findGameWindow().then((game) => { if (game) makeBorderless(game.id); }).catch(() => undefined);
    }, delay);
  }
}

/** Called by the game launcher. */
export function clipsGameStarted(folder: string, name: string) {
  gameFolder = folder;
  gameName = name;
  void startRecording();
}
export function clipsGameStopped() {
  gameFolder = undefined;
  stopRecording();
}

let lastClip = 0;
/** Saves the recent moments as a clip; the recorder answers with the file's bytes. */
/** What happened: 'taken', 'not-playing', 'off' (launcher setting), 'off-in-game' (ICECORE menu) or 'again' (just
 * clipped). The island asks with reason 'island' and says it in its own words instead of a notice. */
export async function takeClip(reason: 'key' | 'voice' | 'button' | 'island'): Promise<ClipTake> {
  const quiet = reason === 'island';
  if (!recording || !captureRunning()) {
    if (!quiet) notify('clips:notice', settings.enabled ? 'Clips record while you play. Start the game first.' : 'Clips are turned off in Settings.');
    return settings.enabled ? 'not-playing' : 'off';
  }
  if (gameFolder && !await gameAllowsClips(gameFolder)) {
    if (!quiet) notify('clips:notice', 'Clips are turned off in the game (ICECORE menu → Preferences).');
    return 'off-in-game';
  }
  // One clip at a time; a second "clip that" right after is the same moment.
  if (Date.now() - lastClip < 4000) return 'again';
  lastClip = Date.now();
  void saveClip().catch((error: unknown) => console.warn('Clips:', error));
  return 'taken';
}
export type ClipTake = 'taken' | 'not-playing' | 'off' | 'off-in-game' | 'again';

async function saveClip() {
  await mkdir(clipsFolder(), { recursive: true });
  const now = new Date();
  const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}.${String(now.getMinutes()).padStart(2, '0')}.${String(now.getSeconds()).padStart(2, '0')}`;
  const safeGame = gameName.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').trim().slice(0, 40) || 'Minecraft';
  const name = `${safeGame} ${stamp}.mp4`;
  if (await saveCapture(join(clipsFolder(), name))) notify('clips:saved', { id: name, name });
  else notify('clips:notice', 'The clip could not be saved.');
}

export async function listClips(): Promise<ClipInfo[]> {
  const folder = clipsFolder();
  const entries = await readdir(folder, { withFileTypes: true }).catch(() => []);
  const clips: ClipInfo[] = [];
  for (const entry of entries) {
    if (!entry.isFile() || !/\.(webm|mp4)$/i.test(entry.name)) continue;
    const info = await stat(join(folder, entry.name)).catch(() => undefined);
    if (info) clips.push({ id: entry.name, name: entry.name.replace(/\.(webm|mp4)$/i, ''), size: info.size, time: info.mtimeMs, url: `icecore-clip://clips/${encodeURIComponent(entry.name)}` });
  }
  return clips.sort((a, b) => b.time - a.time);
}

function clipPath(id: unknown) {
  if (typeof id !== 'string' || basename(id) !== id || !/\.(webm|mp4)$/i.test(id)) throw new Error('That clip is not available.');
  return join(clipsFolder(), id);
}

/** A clip for the page, in parts when asked (moving along the time line needs that). */
const trackFolder = () => join(app.getPath('temp'), 'icecore-clip-tracks');
/**
 * Each separate sound track of a clip as its own small file (copied, not encoded again), so the editor can play them
 * together with their own volumes while it shows the clip. Answers with the address of each track by name.
 */
async function trackFiles(id: unknown) {
  const file = clipPath(id);
  const details = await clipDetails(file);
  const wanted = details.tracks.map((name, index) => ({ name, index }));
  const mixIndex = details.tracks.indexOf('mix');
  if (mixIndex < 0 || wanted.length < 2) return [];
  const folder = trackFolder();
  await mkdir(folder, { recursive: true });
  // Old ones go after a day.
  for (const name of await readdir(folder).catch(() => [] as string[])) {
    const info = await stat(join(folder, name)).catch(() => undefined);
    if (info && Date.now() - info.mtimeMs > 86_400_000) await rm(join(folder, name), { force: true }).catch(() => undefined);
  }
  const { mtimeMs, size } = await stat(file);
  const key = createHash('sha1').update(`${file}|${mtimeMs}|${size}`).digest('hex').slice(0, 16);
  const nameOf = (index: number) => `${key}-${index}.mp4`;
  const missing = wanted.filter((entry) => !existsSync(join(folder, nameOf(entry.index))));
  if (missing.length) {
    const outputs = missing.flatMap((entry) => ['-map', `0:a:${entry.index}`, '-c', 'copy', '-vn', '-movflags', '+faststart', join(folder, nameOf(entry.index))]);
    const { code } = await runFfmpeg(['-hide_banner', '-v', 'error', '-y', '-i', file, ...outputs], 60_000);
    if (code !== 0) throw new Error('The sound tracks could not be read.');
  }
  // How far each track is off the mix, so the editor plays them lined up as the export does.
  const lags = new Map<number, number>();
  for (const entry of wanted) if (entry.index !== mixIndex) lags.set(entry.index, await trackLag(file, mixIndex, entry.index, 0, details.duration).catch(() => 0));
  const silent = await silentTracks(file, details);
  return wanted.map((entry) => ({ name: entry.name, url: `icecore-clip://tracks/${nameOf(entry.index)}`, lag: lags.get(entry.index) ?? 0, silent: silent.has(entry.name) }));
}

async function clipResponse(file: string, range: string | null) {
  const { size } = await stat(file);
  const type = file.toLowerCase().endsWith('.webm') ? 'video/webm' : 'video/mp4';
  const wanted = /^bytes=(\d*)-(\d*)$/.exec(range ?? '');
  const body = (start: number, end: number) => Readable.toWeb(createReadStream(file, { start, end })) as unknown as ReadableStream;
  if (!wanted || (!wanted[1] && !wanted[2])) {
    return new Response(size ? body(0, size - 1) : null, { headers: { 'Content-Type': type, 'Content-Length': String(size), 'Accept-Ranges': 'bytes', 'Access-Control-Allow-Origin': '*' } });
  }
  const start = wanted[1] ? Number(wanted[1]) : Math.max(0, size - Number(wanted[2]));
  const end = wanted[1] && wanted[2] ? Math.min(Number(wanted[2]), size - 1) : size - 1;
  if (start >= size || start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  return new Response(body(start, end), { status: 206, headers: { 'Content-Type': type, 'Content-Length': String(end - start + 1), 'Content-Range': `bytes ${start}-${end}/${size}`, 'Accept-Ranges': 'bytes', 'Access-Control-Allow-Origin': '*' } });
}

const fileName = (value: unknown) => (typeof value === 'string' ? value.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '').slice(0, 100) : '');

/** A new name; the extension stays. Answers with the new id. */
async function renameClip(id: unknown, wanted: unknown) {
  const from = clipPath(id);
  const name = fileName(wanted);
  if (!name) throw new Error('Choose a name.');
  const extension = (id as string).slice((id as string).lastIndexOf('.'));
  const next = `${name}${extension}`;
  if (next === id) return next;
  const to = join(clipsFolder(), next);
  if (existsSync(to) && next.toLowerCase() !== (id as string).toLowerCase()) throw new Error('A clip with that name already exists.');
  await rename(from, to);
  return next;
}

/** A free name in the clips folder: "name", "name 2", "name 3"… */
function freeClipName(base: string) {
  const clean = fileName(base) || 'Clip';
  for (let number = 1; number < 1000; number++) {
    const name = `${clean}${number > 1 ? ` ${number}` : ''}.mp4`;
    if (!existsSync(join(clipsFolder(), name))) return name;
  }
  return `${clean} ${Date.now()}.mp4`;
}

/** Makes a new clip from one with the editor's changes; the launcher hears how far it is. */
async function exportOne(id: unknown, value: unknown) {
  const source = clipPath(id);
  const details = await clipDetails(source);
  const edit = checkEdit(value, details);
  const name = freeClipName(edit.name || `${(id as string).replace(/\.(webm|mp4)$/i, '')} (edited)`);
  const target = join(clipsFolder(), name);
  const size = await exportClip(source, target, edit, details, (ratio) => notify('clips:export-progress', { id, ratio }));
  return { id: name, size };
}

/** Links already made this session, so copying the same clip again does not upload it again. */
const sharedLinks = new Map<string, string>();

/** Sends a clip to the Community server: smaller first when it is too big or too long for a post. */
async function clipForCommunity(window: BrowserWindow, id: unknown) {
  return uploadForCommunity(window, clipPath(id), id);
}

async function uploadForCommunity(window: BrowserWindow, source: string, id: unknown) {
  let file = source;
  const details = await clipDetails(file);
  const { size } = await stat(file);
  let temporary: string | undefined;
  if (size > 28 * 1024 * 1024 || details.duration > 120 || !file.toLowerCase().endsWith('.mp4')) {
    temporary = join(app.getPath('temp'), `icecore-community-clip-${Date.now()}.mp4`);
    const edit = checkEdit({ start: 0, end: Math.min(details.duration, 120), megabytes: 24 }, details);
    await exportClip(file, temporary, edit, details, (ratio) => notify('clips:export-progress', { id, ratio: ratio * 0.5 }));
    file = temporary;
  }
  try {
    const shortened = temporary ? await clipDetails(file) : details;
    const frames = await clipFrames(file, shortened.duration);
    notify('clips:export-progress', { id, ratio: 0.6 });
    const video = await readFile(file);
    const uploaded = await uploadCommunityClip(window, frames, video);
    notify('clips:export-progress', { id, ratio: 1 });
    return uploaded;
  } finally {
    if (temporary) await rm(temporary, { force: true }).catch(() => undefined);
  }
}

/** What can be recorded, for the settings: the game, each screen and the open windows, with small pictures. */
async function captureChoices() {
  const [places, sources] = await Promise.all([
    screenPlaces().catch(() => [] as ScreenPlace[]),
    desktopCapturer.getSources({ types: ['screen', 'window'], thumbnailSize: { width: 320, height: 180 }, fetchWindowIcons: false }).catch(() => []),
  ]);
  const displays = screen.getAllDisplays();
  const screens = sources.filter((source) => source.id.startsWith('screen:')).map((source, order) => {
    // The same screen in Desktop Duplication's list, by where it is in real pixels.
    const display = displays.find((item) => String(item.id) === source.display_id);
    const real = display ? screen.dipToScreenRect(null, display.bounds) : undefined;
    const place = real ? places.find((item) => Math.abs(item.left - real.x) < 4 && Math.abs(item.top - real.y) < 4) : places[order];
    return place ? { id: `screen:${place.index}`, name: `Screen ${order + 1} (${place.right - place.left}×${place.bottom - place.top})`, picture: source.thumbnail.toDataURL() } : undefined;
  }).filter(Boolean);
  const windows = sources.filter((source) => source.id.startsWith('window:') && source.name && !/^ICECORE/i.test(source.name))
    .map((source) => ({ id: `window:${source.name}`, name: source.name, picture: source.thumbnail.toDataURL() }));
  return { screens, windows };
}

// ---- Keys and voice --------------------------------------------------------------------------------------------
function updateHotkey() {
  const wanted = recording && settings.enabled ? settings.hotkey : undefined;
  if (wanted === registeredKey) return;
  if (registeredKey) globalShortcut.unregister(registeredKey);
  registeredKey = undefined;
  if (wanted) {
    try {
      if (globalShortcut.register(wanted, () => void takeClip('key'))) registeredKey = wanted;
      else notify('clips:notice', `${wanted} is used by another program, so it cannot save clips.`);
    } catch { /* Not a usable key. */ }
  }
}

/** The phrases the recognizer listens for, all starting with the island's name (or "ICECORE" when it has none). */
function phrases() {
  const name = settings.islandName || 'ICECORE';
  const list: string[] = [];
  if (settings.voiceClip && recording) list.push(`${name} clip that`, `${name} clip it`, `hey ${name} clip that`);
  if (settings.voiceCommands) {
    for (const [words] of VOICE_COMMANDS) list.push(`${name} ${words}`);
    list.push(...wakePhrases());
    // The name alone: only used while a conversation goes on (the launcher decides), so "hey" starts one.
    list.push(name);
  }
  return list;
}
/** "Hey <name>": the island listens for one free sentence after it. */
const wakePhrases = () => { const name = settings.islandName || 'ICECORE'; return [`hey ${name}`, `okay ${name}`, `hi ${name}`, `hello ${name}`, `yo ${name}`]; };
/** Commands for the launcher; the words after the island's name, and what the launcher does. */
const VOICE_COMMANDS: Array<[string, string]> = [
  ['play', 'play'], ['launch the game', 'play'], ['start the game', 'play'],
  ['open mods', 'page:mods'], ['open skins', 'page:skins'], ['open gallery', 'page:gallery'], ['open servers', 'page:servers'],
  ['open settings', 'page:settings'], ['open community', 'page:community'], ['open profile', 'page:profile'], ['go home', 'page:play'],
  ['show my clips', 'clips'], ['take a screenshot', 'screenshot'], ['tell me a joke', 'joke'], ['how are you', 'chat'], ['thank you', 'thanks'],
];

function updateSpeech() {
  const list = phrases();
  const key = list.join('|');
  if (key === speechPhrases && (speech || !list.length)) return;
  speech?.kill();
  speech = undefined;
  speechPhrases = key;
  micSocket?.destroy();
  micSocket = undefined;
  micServer?.close();
  micServer = undefined;
  if (!list.length || process.platform !== 'win32') return;
  // The microphone sound comes from the launcher (the microphone the player chose in Settings), through a named pipe
  // only this listener connects to. Windows' recognizer itself could only use the default microphone.
  const pipe = 'icecore-mic-' + process.pid + '-' + Math.random().toString(16).slice(2, 10);
  const server = createServer((socket) => {
    if (micSocket) { socket.destroy(); return; }
    micSocket = socket;
    socket.on('error', () => undefined);
    socket.on('close', () => { if (micSocket === socket) micSocket = undefined; });
    notify('voice:mic', true);
  });
  server.on('error', () => undefined);
  server.listen('\\\\.\\pipe\\' + pipe);
  micServer = server;
  // Everything goes in as base64, so nothing in it is read as PowerShell.
  const encode = (value: unknown) => Buffer.from(typeof value === 'string' ? value : JSON.stringify(value), 'utf8').toString('base64');
  const decode = (value: string) => "[System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('" + value + "'))";
  const script = [
    'Add-Type -AssemblyName System.Speech',
    'Add-Type -ReferencedAssemblies System.Speech, System.Core -TypeDefinition (' + decode(encode(listenerSource)) + ')',
    // One phrase a line. (Not JSON: Windows PowerShell passes a parsed array on as one item, which made all the
    // phrases one long sentence nobody would ever say.)
    '$phrases = @((' + decode(encode(list.join('\n'))) + ').Split([char]10) | Where-Object { $_ })',
    '$wake = @((' + decode(encode(settings.voiceCommands ? wakePhrases().join('\n') : '')) + ').Split([char]10) | Where-Object { $_ })',
    "[LauncherListener]::Run('" + pipe + "', [string[]]$phrases, [string[]]$wake, " + decode(encode(settings.voiceCommands ? (settings.islandName || 'ICECORE') : '')) + ")",
  ].join('\n');
  const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
  speech = child;
  let buffer = '';
  child.stdout?.on('data', (data: Buffer) => {
    buffer += data.toString('utf8');
    let end: number;
    while ((end = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, end).trim();
      buffer = buffer.slice(end + 1);
      if (line === 'NORECOGNIZER') notify('clips:notice', 'Voice commands need Windows speech recognition (English).');
      if (line === 'WAKE') { notify('voice:command', 'listen'); continue; }
      if (line === 'NAME') { notify('voice:command', 'name'); continue; }
      if (line === 'SLEEP') { notify('voice:command', 'listen-end'); continue; }
      if (line.startsWith('TALK:')) { talk(line.slice(5).trim()); continue; }
      if (!line.startsWith('HEARD:')) continue;
      heard(line.slice(6).trim().toLowerCase());
    }
  });
  child.on('exit', () => {
    if (speech !== child) return;
    speech = undefined;
    speechPhrases = '';
    micSocket?.destroy();
    micSocket = undefined;
    server.close();
    if (micServer === server) micServer = undefined;
  });
}
/** Sound from the chosen microphone (16 kHz, 16-bit mono), from the launcher window. */
export function micSound(bytes: unknown) {
  if (micSocket && bytes instanceof Uint8Array && bytes.length <= 64_000) micSocket.write(bytes);
}
/** Whether something listens for "hey <name>" now (so the window only sends sound when it is used). */
export const micWanted = () => Boolean(speech);

function heard(text: string) {
  const name = (settings.islandName || 'ICECORE').toLowerCase();
  const words = text.replace(/^hey /, '').slice(name.length).trim();
  if (/^clip (that|it)$/.test(words)) { void takeClip('voice'); return; }
  const command = VOICE_COMMANDS.find(([phrase]) => phrase === words);
  if (command) notify('voice:command', command[1]);
}

/** The sentence said after "hey <name>": a known command still works; anything else goes to the island to answer. */
function talk(text: string) {
  const name = (settings.islandName || 'ICECORE').toLowerCase();
  const lower = text.toLowerCase();
  const words = (lower.startsWith(name + ' ') ? text.slice(name.length) : text).replace(/^[\s,.!?]+/, '').trim();
  if (!words) { notify('voice:command', 'talk:'); return; }
  const plain = words.toLowerCase().replace(/[.,!?]/g, '').trim();
  const command = VOICE_COMMANDS.find(([phrase]) => phrase === plain);
  notify('voice:command', command ? command[1] : `talk:${words.slice(0, 200)}`);
}

export async function startClips(send: (channel: string, value: unknown) => void) {
  notify = send;
  onCaptureTrouble((message) => notify('clips:notice', message));
  await loadSettings();
  protocol.handle('icecore-clip', (request) => {
    const url = new URL(request.url);
    const name = decodeURIComponent(url.pathname.replace(/^\//, ''));
    if (url.host === 'tracks') {
      if (!/^[0-9a-f]{16}-\d\.mp4$/.test(name)) return new Response('Not found', { status: 404 });
      const track = join(trackFolder(), name);
      return existsSync(track) ? clipResponse(track, request.headers.get('Range')) : new Response('Not found', { status: 404 });
    }
    let file: string;
    try {
      file = clipPath(name);
    } catch {
      return new Response('Not found', { status: 404 });
    }
    if (!existsSync(file)) return new Response('Not found', { status: 404 });
    return clipResponse(file, request.headers.get('Range'));
  });
  ipcMain.handle('clips:settings', () => getClipSettings());
  ipcMain.handle('clips:set', (_event, change: Partial<ClipSettings>) => setClipSettings(change));
  ipcMain.handle('clips:list', () => listClips());
  ipcMain.handle('clips:take', (_event, reason: unknown) => takeClip(reason === 'island' ? 'island' : 'button'));
  ipcMain.handle('clips:delete', async (_event, id: string) => { await rm(clipPath(id), { force: true }); });
  ipcMain.handle('clips:reveal', (_event, id: string) => { shell.showItemInFolder(clipPath(id)); });
  ipcMain.handle('clips:folder', async () => { await mkdir(clipsFolder(), { recursive: true }); await shell.openPath(clipsFolder()); });
  ipcMain.handle('clips:state', () => ({ recording }));
  ipcMain.on('voice:sound', (_event, bytes: unknown) => micSound(bytes));
  ipcMain.handle('voice:wanted', () => micWanted());
  ipcMain.handle('system:free-memory', () => freemem());
  // From the hidden recorder (only when the sound tracks could not start).
  ipcMain.on('clips:sound-ready', (_event, rate: unknown) => {
    chromiumRate = typeof rate === 'number' ? rate : 0;
    if (chromiumRate !== 48000) console.warn('Clips: the computer plays at', rate, 'Hz; clips stay without sound.');
  });
  ipcMain.on('clips:sound', (_event, bytes: unknown) => { if (bytes instanceof Uint8Array && bytes.length <= 400_000) chromiumToTracks(bytes); });
  ipcMain.on('clips:recorder-error', (_event, message: string) => { console.warn('Clips: no sound:', message); });
  // Editing, sharing and the settings' choices.
  ipcMain.handle('clips:rename', (_event, id: unknown, name: unknown) => renameClip(id, name));
  ipcMain.handle('clips:details', (_event, id: unknown) => clipDetails(clipPath(id)));
  ipcMain.handle('clips:track-files', (_event, id: unknown) => trackFiles(id));
  ipcMain.handle('clips:export', (_event, id: unknown, edit: unknown) => exportOne(id, edit));
  ipcMain.handle('clips:copy', (_event, id: unknown) => copyFileToClipboard(clipPath(id)));
  ipcMain.handle('clips:community-upload', (event, id: unknown) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    if (!window) throw new Error('No window.');
    return clipForCommunity(window, id);
  });
  // A link for Discord and other chats: uploaded like a Community clip, then shown on its own page with an embed.
  // An edited clip goes up from a temporary file: it never becomes another clip in the library.
  // The same clip, edit and title again just copies the link it already has.
  ipcMain.handle('clips:share-link', async (event, id: unknown, title: unknown, edit?: unknown) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    if (!window) throw new Error('No window.');
    const source = clipPath(id);
    const name = typeof title === 'string' && title.trim() ? title.trim().slice(0, 100) : String(id).replace(/\.(webm|mp4)$/i, '');
    const { mtimeMs } = await stat(source);
    const key = createHash('sha256').update(JSON.stringify([id, mtimeMs, name, edit ?? null])).digest('hex');
    const known = sharedLinks.get(key);
    if (known) { clipboard.writeText(known); return known; }
    let file = source;
    let temporary: string | undefined;
    if (edit !== undefined && edit !== null) {
      const original = await clipDetails(source);
      temporary = join(app.getPath('temp'), `icecore-link-clip-${Date.now()}.mp4`);
      await exportClip(source, temporary, checkEdit(edit, original), original, (ratio) => notify('clips:export-progress', { id, ratio: ratio * 0.4 }));
      file = temporary;
    }
    try {
      const details = await clipDetails(file);
      const uploaded = await uploadForCommunity(window, file, id);
      const url = await shareCommunityClip(window, uploaded, name, { width: details.width, height: details.height, seconds: Math.min(details.duration, 120) });
      sharedLinks.set(key, url);
      clipboard.writeText(url);
      return url;
    } finally {
      if (temporary) await rm(temporary, { force: true }).catch(() => undefined);
    }
  });
  ipcMain.handle('clips:microphones', () => microphoneNames().catch(() => []));
  ipcMain.handle('clips:sources', () => captureChoices());
  updateSpeech();
  app.on('will-quit', () => {
    globalShortcut.unregisterAll();
    speech?.kill();
  });
}

/** The hidden recorder must not keep the launcher open after its window closed. */
export function closeClips() {
  stopRecording();
  speech?.kill();
  speech = undefined;
}
