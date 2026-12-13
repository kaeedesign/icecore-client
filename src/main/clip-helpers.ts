// Small Windows helpers for clips, written in C# and compiled by PowerShell when first used:
// - audio-tracks.cs: the sound of the whole computer, the game, the microphone, Discord, music players and web
//   browsers, each on its own track (48 kHz 16-bit PCM, TRACKS stereo tracks interleaved, on standard output).
// - screens.cs: the screens in Desktop Duplication's order with their place, and where a window is, in real pixels.
import { spawn, type ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { app } from 'electron';
import audioSource from './audio-tracks.cs?raw';
import screensSource from './screens.cs?raw';

/** Tracks the audio helper writes, in this order. */
export const AUDIO_TRACKS = ['everything', 'game', 'microphone', 'discord', 'music', 'browser'] as const;
export type AudioTrack = typeof AUDIO_TRACKS[number];

async function sourceFile(name: string, source: string) {
  const folder = join(app.getPath('temp'), 'icecore-helpers');
  const file = join(folder, `${name}-${createHash('sha1').update(source).digest('hex').slice(0, 10)}.cs`);
  if (!existsSync(file)) {
    await mkdir(folder, { recursive: true });
    await writeFile(file, source, 'utf8');
  }
  return file;
}

const quote = (value: string) => `'${value.replace(/'/g, "''")}'`;
async function helper(name: string, source: string, call: string, output: 'pipe' | 'ignore' = 'pipe') {
  const file = await sourceFile(name, source);
  const script = `$ErrorActionPreference = 'Stop'\nAdd-Type -Path ${quote(file)}\n${call}`;
  return spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], { windowsHide: true, stdio: ['ignore', output, 'pipe'] });
}

function lines(child: ChildProcess, timeout: number) {
  return new Promise<string[]>((resolve) => {
    let text = '';
    child.stdout?.on('data', (data: Buffer) => { text += data.toString('utf8'); });
    const timer = setTimeout(() => child.kill(), timeout);
    child.on('error', () => undefined);
    child.on('close', () => { clearTimeout(timer); resolve(text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)); });
  });
}

export type ScreenPlace = { index: number; left: number; top: number; right: number; bottom: number };
let outputsCache: { at: number; list: ScreenPlace[] } | undefined;
/** The screens Desktop Duplication records, with where they are (real pixels). */
export async function screenPlaces(): Promise<ScreenPlace[]> {
  if (outputsCache && Date.now() - outputsCache.at < 30_000) return outputsCache.list;
  if (process.platform !== 'win32') return [];
  const found = await lines(await helper('screens', screensSource, '[IceScreens]::Outputs()'), 15_000);
  const list = found.map((line) => line.split('|').map(Number)).filter((parts) => parts.length === 5 && parts.every(Number.isFinite))
    .map(([index, left, top, right, bottom]) => ({ index, left, top, right, bottom }));
  outputsCache = { at: Date.now(), list };
  return list;
}

export type WindowPlace = { left: number; top: number; right: number; bottom: number } | 'hidden' | 'gone';
/**
 * Follows a window (desktopCapturer's "window:<hwnd>:0"): calls back with its inside whenever it moves or changes
 * size, and once with the id of the program that owns it.
 */
export async function watchWindow(sourceId: string, changed: (place: WindowPlace) => void, owner?: (pid: number) => void) {
  const handle = /^window:(\d+):/.exec(sourceId)?.[1];
  if (!handle || process.platform !== 'win32') { changed('gone'); return () => undefined; }
  const child = await helper('screens', screensSource, `[IceScreens]::Watch(${Number(handle)})`);
  let text = '';
  child.stdout?.on('data', (data: Buffer) => {
    text += data.toString('utf8');
    let end: number;
    while ((end = text.indexOf('\n')) >= 0) {
      const line = text.slice(0, end).trim();
      text = text.slice(end + 1);
      if (line === 'hidden' || line === 'gone') { changed(line); continue; }
      if (line.startsWith('pid ')) { owner?.(Number(line.slice(4))); continue; }
      const [left, top, right, bottom] = line.split('|').map(Number);
      if ([left, top, right, bottom].every(Number.isFinite)) changed({ left, top, right, bottom });
    }
  });
  child.on('error', () => undefined);
  child.on('close', () => changed('gone'));
  return () => { child.kill(); };
}

/**
 * Whether a window of ours can be seen on any screen (not minimized, not fully covered), told whenever it changes.
 * Started again if the helper ever stops; the returned function ends it.
 */
export function watchSeen(window: Electron.BrowserWindow, changed: (seen: boolean) => void) {
  if (process.platform !== 'win32') return () => undefined;
  let child: ChildProcess | undefined;
  let stopped = false;
  const start = async () => {
    if (stopped || window.isDestroyed()) return;
    const handle = window.getNativeWindowHandle();
    const hwnd = handle.length >= 8 ? handle.readBigUInt64LE(0) : BigInt(handle.readUInt32LE(0));
    child = await helper('screens', screensSource, `[IceScreens]::Seeing(${hwnd.toString()})`);
    let text = '';
    child.stdout?.on('data', (data: Buffer) => {
      text += data.toString('utf8');
      let end: number;
      while ((end = text.indexOf('\n')) >= 0) {
        const line = text.slice(0, end).trim();
        text = text.slice(end + 1);
        if (line === 'seen' || line === 'unseen') changed(line === 'seen');
      }
    });
    child.on('error', () => undefined);
    child.on('close', () => { child = undefined; if (!stopped && !window.isDestroyed()) setTimeout(() => void start(), 5000); });
  };
  void start();
  return () => { stopped = true; child?.kill(); };
}

/** The microphones Windows knows, by name. */
export async function microphoneNames() {
  if (process.platform !== 'win32') return [];
  return lines(await helper('audio-tracks', audioSource, '[Console]::OutputEncoding = [Text.Encoding]::UTF8\n[IceAudio]::Microphones()'), 15_000);
}

/**
 * Starts the sound tracks. `game` is the game's process id; `microphone` a name, '' for Windows' default one or '-'
 * for none. Calls `sound` with raw PCM until stopped.
 */
export async function startAudioTracks(game: number, microphone: string, sound: (bytes: Buffer) => void, ended: (log: string) => void) {
  const child = await helper('audio-tracks', audioSource, `[IceAudio]::Run(${Math.max(0, Math.floor(game))}, ${quote(microphone)})`);
  let log = '';
  child.stdout?.on('data', sound);
  child.stderr?.on('data', (data: Buffer) => { log = (log + data.toString()).slice(-2000); });
  child.on('error', () => undefined);
  child.on('close', () => ended(log));
  return () => { child.kill(); };
}
