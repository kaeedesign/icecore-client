import { app, type BrowserWindow } from 'electron';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import electronUpdater from 'electron-updater';
import type { UpdateState } from '../shared/types';
import { isMinecraftRunning } from './game';

const CHECK_EVERY_MS = 30 * 60_000;
const RETRY_MS = 5 * 60_000;

let state: UpdateState = { status: 'none' };
let notify: (state: UpdateState) => void = () => undefined;
let installing = false;
/** Nothing is installed by itself before this time, so a failed download is not repeated at once. */
let nextTry = 0;
/** The version the last automatic install was started for. Seeing it offered again means that install did not work. */
let tried = '';

const triedFile = () => join(app.getPath('userData'), 'update-tried.txt');

function change(next: UpdateState) {
  state = next;
  notify(next);
}

export const getUpdateState = () => state;

/** Every update has to be installed. Without internet, or when the server is down, the game can still be started. */
export function requireNewestVersion() {
  if (state.status !== 'none') throw new Error(`Update ICECORE to ${state.version} before playing.`);
}

async function check() {
  if (state.status !== 'none') return;
  try {
    await electronUpdater.autoUpdater.checkForUpdates();
  } catch (error) {
    console.warn('Checking for updates did not work:', error instanceof Error ? error.message : error);
  }
}

/** Updates need no click. A running game is never interrupted: the update then waits until it is closed. */
function installByItself(getWindow: () => BrowserWindow) {
  if (state.status !== 'available' || installing || isMinecraftRunning() || state.version === tried || Date.now() < nextTry) return;
  nextTry = Date.now() + RETRY_MS;
  // getWindow throws when the window is closed, so it is called inside the promise.
  Promise.resolve().then(() => installUpdate(getWindow())).catch((error: unknown) => console.warn('Automatic update:', error instanceof Error ? error.message : error));
}

export function startUpdates(onChange: (state: UpdateState) => void, getWindow: () => BrowserWindow) {
  notify = onChange;
  if (!app.isPackaged) return;
  const { autoUpdater } = electronUpdater;
  try { tried = readFileSync(triedFile(), 'utf8').trim(); } catch { /* No update was installed yet. */ }
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.disableDifferentialDownload = true;
  autoUpdater.on('update-available', (info) => {
    if (state.status !== 'none') return;
    change({ status: 'available', version: info.version, notes: typeof info.releaseNotes === 'string' ? info.releaseNotes.slice(0, 4000) : '' });
    installByItself(getWindow);
  });
  autoUpdater.on('download-progress', ({ percent }) => {
    if (state.status === 'downloading') change({ ...state, percent: Math.floor(percent) });
  });
  autoUpdater.on('error', (error) => console.warn('Update error:', error.message));
  void check();
  setInterval(() => { void check(); }, CHECK_EVERY_MS);
  setInterval(() => installByItself(getWindow), 10_000);
}

export async function installUpdate(window: BrowserWindow) {
  if (state.status === 'none' || installing) return;
  if (isMinecraftRunning()) throw new Error('Close Minecraft first, then update.');
  installing = true;
  const { version, notes } = state;
  try {
    change({ status: 'downloading', version, notes, percent: 0 });
    await electronUpdater.autoUpdater.downloadUpdate();
    if (isMinecraftRunning()) throw new Error('Close Minecraft first, then update.');
    // Without this note a broken install would restart the launcher again and again.
    writeFileSync(triedFile(), version);
    tried = version;
    window.setProgressBar(-1);
    electronUpdater.autoUpdater.quitAndInstall(true, true);
  } catch (error) {
    change({ status: 'available', version, notes });
    throw error instanceof Error && error.message.startsWith('Close') ? error : new Error('The update could not be downloaded. Check your internet and try again.');
  } finally {
    installing = false;
  }
}
