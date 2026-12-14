// The launcher in the system tray: an icon that opens a small panel (play, friends online, clips) and, when the
// player wants it, keeps the launcher running there after its window is closed.
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BrowserWindow, Menu, Tray, app, ipcMain, nativeImage, screen } from 'electron';

const here = dirname(fileURLToPath(import.meta.url));
type TraySettings = { closeToTray: boolean; startWithWindows: boolean };
let settings: TraySettings = { closeToTray: false, startWithWindows: false };
/** Started by Windows at sign-in: the launcher waits in the tray, already loaded, so opening it is instant. */
export const startedHidden = () => process.argv.includes('--hidden');
const settingsPath = () => join(app.getPath('userData'), 'tray-settings.json');
let tray: Tray | undefined;
let panel: BrowserWindow | undefined;
let quitting = false;
let hiddenAt = 0;

function panelWindow() {
  if (panel && !panel.isDestroyed()) return panel;
  panel = new BrowserWindow({
    width: 320,
    height: 430,
    show: false,
    frame: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    transparent: true,
    backgroundColor: '#00000000',
    webPreferences: { preload: join(here, '../preload/index.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  const url = process.env.ELECTRON_RENDERER_URL;
  if (url) void panel.loadURL(`${url.replace(/\/$/, '')}/tray.html`);
  else void panel.loadFile(join(here, '../renderer/tray.html'));
  panel.on('blur', () => { hiddenAt = Date.now(); panel?.hide(); });
  panel.on('closed', () => { panel = undefined; });
  return panel;
}

/** Shows the panel just above (or below) the tray icon, inside the screen. */
function togglePanel() {
  const window = panelWindow();
  if (window.isVisible()) { window.hide(); return; }
  // A click on the icon right after the panel hid itself (by losing focus to that click) only closes it.
  if (Date.now() - hiddenAt < 250) return;
  const icon = tray?.getBounds();
  const area = screen.getDisplayNearestPoint(icon ? { x: icon.x, y: icon.y } : screen.getCursorScreenPoint()).workArea;
  const [width, height] = window.getSize();
  let x = icon ? Math.round(icon.x + icon.width / 2 - width / 2) : area.x + area.width - width - 12;
  let y = icon && icon.y > area.y + area.height / 2 ? icon.y - height - 8 : (icon ? icon.y + icon.height + 8 : area.y + area.height - height - 12);
  x = Math.max(area.x + 8, Math.min(area.x + area.width - width - 8, x));
  y = Math.max(area.y + 8, Math.min(area.y + area.height - height - 8, y));
  window.setPosition(x, y, false);
  window.show();
  window.focus();
  window.webContents.send('tray:shown');
}

export async function startTray(getMain: () => BrowserWindow | undefined, iconPath: string) {
  try {
    const saved = JSON.parse(await readFile(settingsPath(), 'utf8'));
    settings = { closeToTray: saved.closeToTray === true, startWithWindows: saved.startWithWindows === true };
  } catch { /* Default. */ }
  const showMain = () => {
    const main = getMain();
    if (!main) return;
    if (main.isMinimized()) main.restore();
    main.show();
    main.focus();
  };
  const image = nativeImage.createFromPath(iconPath);
  // An .ico goes in as a file, so Windows picks its sharp size for the screen (a shrunk picture looks pale and blurry).
  tray = new Tray(image.isEmpty() ? nativeImage.createEmpty() : iconPath.endsWith('.ico') ? iconPath : image.resize({ width: 16, height: 16 }));
  tray.setToolTip('ICECORE');
  tray.on('click', togglePanel);
  tray.on('double-click', showMain);
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open ICECORE', click: showMain },
    { label: 'Play', click: () => getMain()?.webContents.send('tray:play') },
    { type: 'separator' },
    { label: 'Quit', click: () => { quitting = true; app.quit(); } },
  ]));
  ipcMain.handle('tray:action', (_event, action: string) => {
    panel?.hide();
    if (action === 'open') showMain();
    else if (action === 'play') getMain()?.webContents.send('tray:play');
    else if (action === 'clips') { showMain(); getMain()?.webContents.send('tray:clips'); }
    else if (action === 'quit') { quitting = true; app.quit(); }
  });
  ipcMain.handle('tray:settings', () => settings);
  ipcMain.handle('tray:set', async (_event, change: Partial<TraySettings> | boolean) => {
    const next = typeof change === 'boolean' ? { closeToTray: change } : change ?? {};
    settings = { closeToTray: next.closeToTray ?? settings.closeToTray, startWithWindows: next.startWithWindows ?? settings.startWithWindows };
    // Starting with Windows only makes sense when closing keeps it in the tray.
    if (settings.startWithWindows) settings.closeToTray = true;
    if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: settings.startWithWindows, args: ['--hidden'] });
    await writeFile(settingsPath(), JSON.stringify(settings), 'utf8');
    return settings;
  });
  app.on('before-quit', () => { quitting = true; });
}

/** True when closing the window only hides it to the tray. */
export const keptInTray = () => Boolean(tray) && (settings.closeToTray || startedHidden());

/** The main window's close button: hidden to the tray when the player chose that, closed otherwise. */
export function watchMainWindow(main: BrowserWindow) {
  main.on('close', (event) => {
    if (quitting || !(settings.closeToTray || startedHidden()) || !tray) return;
    event.preventDefault();
    main.hide();
  });
  main.on('closed', () => {
    if (panel && !panel.isDestroyed()) panel.destroy();
    panel = undefined;
    tray?.destroy();
    tray = undefined;
  });
}
