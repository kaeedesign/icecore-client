// Clips in the launcher: a Clips tab in Gallery (play, show in folder, delete), the settings for recording, the key
// and the voice, the island saying a clip was saved, and what voice commands do.
import { AppWindow, Copy, Film, Link, FolderOpen, Gamepad2, Monitor, Play, Scissors, Trash, createElement } from 'lucide';
import type { ClipInfo, ClipSettings, ClipSource } from '../shared/types';
import { openClipStudio } from './clip-studio';
import { openCommunityPost, shareClipToCommunity } from './community';
import { islandOwnName, showIsland } from './island';
import { playClipSaved } from './island-sound';
import { heardLocally, inConversation, listenForQuestion } from './island-ear';
import { islandClip } from './island-actions';
import { chosenMic, microphones } from './mic';

export type ClipTools = {
  toast: (text: string) => void;
  setPage: (page: string) => void;
  play: () => void;
  achieve: () => void;
};

const icon = (node: Parameters<typeof createElement>[0], size = 16) => createElement(node, { width: size, height: size, 'aria-hidden': 'true' });
let tools: ClipTools;
let tab: 'shots' | 'clips' = 'shots';
let settings: ClipSettings | undefined;

const ago = (time: number) => {
  const minutes = Math.round((Date.now() - time) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return new Date(time).toLocaleDateString();
};
const megabytes = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/** Screenshots | Clips above the gallery grid. */
function buildTabs() {
  const heading = document.querySelector('#page-gallery .gallery-heading');
  if (!heading || document.getElementById('galleryTabs')) return;
  const tabs = document.createElement('div');
  tabs.className = 'gallery-tabs';
  tabs.id = 'galleryTabs';
  tabs.setAttribute('role', 'tablist');
  for (const [id, label] of [['shots', 'Screenshots'], ['clips', 'Clips']] as const) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.tab = id;
    button.setAttribute('role', 'tab');
    button.textContent = label;
    button.addEventListener('click', () => showTab(id));
    tabs.append(button);
  }
  heading.after(tabs);
  const grid = document.createElement('div');
  grid.className = 'clip-grid';
  grid.id = 'clipGrid';
  grid.hidden = true;
  document.getElementById('screenshotGrid')?.after(grid);
  paintTabs();
}

function paintTabs() {
  document.querySelectorAll<HTMLButtonElement>('#galleryTabs button').forEach((button) => {
    button.classList.toggle('active', button.dataset.tab === tab);
    button.setAttribute('aria-selected', String(button.dataset.tab === tab));
  });
}

export function showTab(next: 'shots' | 'clips') {
  tab = next;
  paintTabs();
  const shots = document.getElementById('screenshotGrid');
  const clips = document.getElementById('clipGrid');
  if (shots) shots.hidden = next !== 'shots';
  if (clips) clips.hidden = next !== 'clips';
  const detail = document.querySelector('#page-gallery .heading-detail');
  if (detail) detail.textContent = next === 'clips' ? 'Moments you clipped while playing.' : 'Screenshots from all your instances.';
  if (next === 'clips') void renderClips();
}

async function renderClips() {
  const grid = document.getElementById('clipGrid');
  if (!grid) return;
  let clips: ClipInfo[] = [];
  try {
    clips = await window.launcher.listClips();
  } catch (error) {
    tools.toast(error instanceof Error ? error.message : 'Clips could not be loaded.');
  }
  grid.replaceChildren();
  if (!clips.length) {
    const empty = document.createElement('div');
    empty.className = 'clip-empty';
    const key = settings?.hotkey ?? 'Alt+C';
    const name = islandOwnName() || 'ICECORE';
    empty.append(icon(Film, 28));
    const title = document.createElement('b');
    title.textContent = 'No clips yet';
    const text = document.createElement('span');
    text.textContent = settings?.enabled === false
      ? 'Clips are turned off. Turn them on in Settings → General.'
      : `While you play, press ${key}${settings?.voiceClip ? ` or say "${name} clip that"` : ''} to save the last moments.`;
    empty.append(title, text);
    grid.append(empty);
    return;
  }
  clips.forEach((clip, order) => {
    // Like a screenshot card: the picture, its name (click to rename) and details over it.
    const card = document.createElement('div');
    card.className = 'screenshot-card clip-card';
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    card.setAttribute('aria-label', `Open clip ${clip.name}`);
    card.style.setProperty('--order', String(Math.min(order, 16)));
    const video = document.createElement('video');
    video.className = 'screenshot-thumb';
    video.src = clip.url;
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    video.loop = true;
    const length = document.createElement('span');
    length.className = 'clip-duration';
    video.addEventListener('loadedmetadata', () => {
      const seconds = Math.round(video.duration);
      if (Number.isFinite(seconds)) length.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
      // The first moment is often black: a little later shows the game.
      if (video.duration > 3) video.currentTime = Math.min(2, video.duration / 3);
    });
    // A preview plays on hover; a click opens the editor.
    card.addEventListener('mouseenter', () => { void video.play().catch(() => undefined); });
    card.addEventListener('mouseleave', () => { video.pause(); });
    const zoom = document.createElement('span');
    zoom.className = 'screenshot-zoom';
    zoom.setAttribute('aria-hidden', 'true');
    zoom.append(icon(Play, 15));
    const caption = document.createElement('span');
    caption.className = 'screenshot-caption';
    const name = document.createElement('strong');
    name.className = 'screenshot-name';
    name.textContent = clip.name;
    name.title = 'Click to rename';
    name.addEventListener('click', (event) => { event.stopPropagation(); renameInPlace(clip, name); });
    const meta = document.createElement('small');
    meta.textContent = `${ago(clip.time)} · ${megabytes(clip.size)}`;
    caption.append(name, meta);
    const actions = document.createElement('div');
    actions.className = 'clip-actions';
    const action = (label: string, node: Parameters<typeof createElement>[0], run: () => Promise<unknown> | void, danger = false) => {
      const element = document.createElement('button');
      element.type = 'button';
      element.title = label;
      element.setAttribute('aria-label', label);
      if (danger) element.classList.add('danger');
      element.append(icon(node));
      element.addEventListener('click', (event) => { event.stopPropagation(); void Promise.resolve(run()).catch((error: unknown) => tools.toast(errorText(error))); });
      return element;
    };
    const remove = action('Delete clip', Trash, async () => {
      await window.launcher.deleteClip(clip.id);
      card.remove();
      if (!grid.children.length) void renderClips();
    }, true);
    actions.append(
      action('Edit', Scissors, () => openStudio(clip)),
      action('Copy link for Discord (plays in the chat)', Link, async () => {
        tools.toast('Uploading the clip for the link…');
        await window.launcher.shareClipLink(clip.id, clip.name);
        tools.toast('Link copied! Paste it into Discord with Ctrl+V.');
      }),
      action('Copy file (paste into Discord)', Copy, async () => { await window.launcher.copyClip(clip.id); tools.toast('Copied. Paste it into Discord, a chat or a folder.'); }),
      action('Show in folder', FolderOpen, () => window.launcher.revealClip(clip.id)),
      remove,
    );
    card.append(video, length, zoom, caption, actions);
    const open = (event: Event) => { if (!(event.target as HTMLElement).closest('.screenshot-rename, .clip-actions')) openStudio(clip); };
    card.addEventListener('click', open);
    card.addEventListener('keydown', (event) => {
      if ((event.key === 'Enter' || event.key === ' ') && event.target === card) { event.preventDefault(); open(event); }
    });
    grid.append(card);
  });
}

const errorText = (error: unknown) => (error instanceof Error ? error.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : 'Something went wrong.');

function openStudio(clip: ClipInfo) {
  void openClipStudio(clip, {
    toast: tools.toast,
    changed: () => { if (tab === 'clips') void renderClips(); },
    post: (id, title) => shareClipToCommunity(id, title),
    openPost: (id) => { openCommunityPost(id); tools.setPage('community'); },
  });
}

/** The name turns into a text field, like a screenshot's: Enter keeps it, Escape leaves it. */
function renameInPlace(clip: ClipInfo, title: HTMLElement) {
  const input = document.createElement('input');
  input.className = 'screenshot-rename';
  input.value = clip.name;
  input.maxLength = 100;
  input.setAttribute('aria-label', 'New name');
  title.replaceWith(input);
  input.focus();
  input.select();
  let done = false;
  const finish = async (keep: boolean) => {
    if (done) return;
    done = true;
    const wanted = input.value.trim();
    if (!keep || !wanted || wanted === clip.name) { input.replaceWith(title); return; }
    input.disabled = true;
    try {
      await window.launcher.renameClip(clip.id, wanted);
      tools.toast('Clip renamed.');
      await renderClips();
    } catch (error) {
      tools.toast(errorText(error));
      input.replaceWith(title);
    }
  };
  input.addEventListener('click', (event) => event.stopPropagation());
  input.addEventListener('keydown', (event) => {
    event.stopPropagation();
    if (event.key === 'Enter') void finish(true);
    if (event.key === 'Escape') void finish(false);
  });
  input.addEventListener('blur', () => void finish(true));
}

// ---- Settings --------------------------------------------------------------------------------------------------
function settingRow(label: string, help: string, control: HTMLElement) {
  const row = document.createElement('div');
  row.className = 'setting-row clip-setting';
  row.innerHTML = '<div><div class="setting-label"></div><div class="setting-help"></div></div><div class="setting-control"></div>';
  row.querySelector('.setting-label')!.textContent = label;
  row.querySelector('.setting-help')!.textContent = help;
  row.querySelector('.setting-control')!.append(control);
  return row;
}
function switchFor(label: string, value: () => boolean, change: (on: boolean) => Promise<void>) {
  const holder = document.createElement('label');
  holder.className = 'skin-username-toggle';
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.checked = value();
  input.addEventListener('change', async () => {
    input.disabled = true;
    try { await change(input.checked); } catch (error) { input.checked = !input.checked; tools.toast(error instanceof Error ? error.message : 'Not saved.'); }
    input.disabled = false;
  });
  const text = document.createElement('span');
  text.textContent = label;
  holder.append(input, text);
  return holder;
}
async function change(next: Partial<ClipSettings>) {
  settings = await window.launcher.setClipSettings(next);
}

function selectFor<T extends string | number>(options: Array<[T, string]>, value: () => T, set: (value: T) => Promise<void>) {
  const select = document.createElement('select');
  select.className = 'clip-select';
  for (const [id, label] of options) {
    const option = document.createElement('option');
    option.value = String(id);
    option.textContent = label;
    select.append(option);
  }
  select.value = String(value());
  select.addEventListener('change', async () => {
    const chosen = options.find(([id]) => String(id) === select.value);
    if (!chosen) return;
    try { await set(chosen[0]); } catch (error) { tools.toast(errorText(error)); select.value = String(value()); }
  });
  return select;
}

/** A volume from 0 to 200%, saved when let go. */
function volumeFor(label: string, value: () => number, set: (value: number) => Promise<void>) {
  const holder = document.createElement('label');
  holder.className = 'clip-volume';
  const input = document.createElement('input');
  input.type = 'range';
  input.min = '0';
  input.max = '2';
  input.step = '0.05';
  input.value = String(value());
  input.setAttribute('aria-label', `${label} volume`);
  const out = document.createElement('output');
  const paint = () => { out.textContent = `${Math.round(Number(input.value) * 100)}%`; };
  paint();
  input.addEventListener('input', paint);
  input.addEventListener('change', () => void set(Number(input.value)).catch((error: unknown) => tools.toast(errorText(error))));
  holder.append(input, out);
  return holder;
}

function soundControls(label: string, on: () => boolean, setOn: (on: boolean) => Promise<void>, level: () => number, setLevel: (value: number) => Promise<void>) {
  const group = document.createElement('div');
  group.className = 'clip-control-group';
  group.append(switchFor(label, on, setOn), volumeFor(label, level, setLevel));
  return group;
}

function microphoneControls() {
  const group = soundControls('Microphone', () => settings?.microphone ?? false, (on) => change({ microphone: on }), () => settings?.microphoneVolume ?? 1, (value) => change({ microphoneVolume: value }));
  // The same list as the island's microphone: the real devices by name, and a bar that moves while you talk.
  const holder = document.createElement('div');
  holder.className = 'soul-mic';
  const select = document.createElement('select');
  select.className = 'clip-select';
  select.setAttribute('aria-label', 'Microphone for clips');
  const meter = document.createElement('span');
  meter.className = 'soul-mic-meter';
  meter.title = 'Talk: the bar moves when this microphone hears you';
  meter.append(document.createElement('i'));
  holder.append(select, meter);
  let devices: Array<{ id: string; label: string; windows: string }> = [];
  const fill = async () => {
    const [found, windowsNames] = await Promise.all([microphones().catch(() => []), window.launcher.clipMicrophones().catch(() => [] as string[])]);
    // The recorder opens a microphone by its Windows name; the browser's name is the same without the USB ids.
    devices = found.map((device) => ({ id: device.id, label: device.label, windows: windowsNames.find((name) => name.toLowerCase() === device.label.toLowerCase()) ?? windowsNames.find((name) => device.label.toLowerCase().includes(name.toLowerCase()) || name.toLowerCase().includes(device.label.toLowerCase())) ?? device.label }));
    const saved = settings?.microphoneName ?? '';
    const island = found.find((device) => device.id === chosenMic());
    select.replaceChildren(new Option('Windows default', ''), ...devices.map((device) => new Option(device.label + (island?.id === device.id ? ' (the island\'s)' : ''), device.windows)));
    if (saved && devices.some((device) => device.windows === saved)) select.value = saved;
    else if (saved) { select.append(new Option(saved, saved)); select.value = saved; }
    else select.value = '';
    // Nothing picked for clips yet: the island's microphone, which already works.
    if (!saved && island) {
      const match = devices.find((device) => device.id === island.id);
      if (match) { select.value = match.windows; void change({ microphoneName: match.windows, microphone: true }).catch(() => undefined); }
    }
    void listen();
  };
  // The meter: listens to the picked microphone only while this setting is on screen.
  let stream: MediaStream | undefined;
  let context: AudioContext | undefined;
  let frame = 0;
  const stopListening = () => { cancelAnimationFrame(frame); stream?.getTracks().forEach((track) => track.stop()); stream = undefined; void context?.close().catch(() => undefined); context = undefined; };
  const listen = async () => {
    stopListening();
    if (!holder.isConnected) return;
    if (!holder.offsetParent || document.body.classList.contains('resting')) { setTimeout(() => void listen(), 1000); return; }
    const device = devices.find((item) => item.windows === select.value);
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { ...(device ? { deviceId: { exact: device.id } } : {}), echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    } catch { return; }
    context = new AudioContext();
    const analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    context.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    let level = 0;
    const paint = () => {
      if (!holder.isConnected) { stopListening(); return; }
      // Not on screen (another page, or the launcher hidden): let the microphone go and look again in a while.
      if (!holder.offsetParent || document.body.classList.contains('resting')) { stopListening(); setTimeout(() => void listen(), 1000); return; }
      analyser.getFloatTimeDomainData(samples);
      let sum = 0;
      for (const value of samples) sum += value * value;
      level = Math.max(Math.min(1, Math.sqrt(sum / samples.length) * 6), level * 0.9);
      (meter.firstElementChild as HTMLElement).style.width = `${Math.round(level * 100)}%`;
      frame = requestAnimationFrame(paint);
    };
    frame = requestAnimationFrame(paint);
  };
  select.addEventListener('change', () => {
    // Picking one means you want it in clips.
    void change({ microphoneName: select.value, microphone: true }).catch((error: unknown) => tools.toast(errorText(error)));
    void listen();
  });
  navigator.mediaDevices.addEventListener('devicechange', () => { if (holder.isConnected) void fill(); });
  // Filled once it is on screen.
  requestAnimationFrame(() => void fill());
  group.append(holder);
  return group;
}

const captureLabel = (value: string) => (value === 'game' ? 'The game\'s screen' : value === 'game-window' ? 'Game window only' : value.startsWith('screen:') ? `Screen ${Number(value.slice(7)) + 1}` : value.startsWith('window:') ? value.slice(7) : value);

/** A button showing what is recorded; it opens the choice with pictures of each screen and window. */
function captureButton() {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = 'tiny-action clip-capture-button';
  const paint = () => { element.replaceChildren(icon(Monitor, 15), document.createTextNode(captureLabel(settings?.capture ?? 'game'))); element.title = captureLabel(settings?.capture ?? 'game'); };
  paint();
  element.addEventListener('click', () => void chooseCapture(paint));
  return element;
}

async function chooseCapture(done: () => void) {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop open';
  const box = document.createElement('section');
  box.className = 'modal clip-capture-modal';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', 'What to record');
  const top = document.createElement('div');
  top.className = 'modal-top';
  const heading = document.createElement('h2');
  heading.textContent = 'What to record';
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'modal-close';
  close.textContent = '×';
  close.setAttribute('aria-label', 'Close');
  top.append(heading, close);
  const content = document.createElement('div');
  content.className = 'clip-capture-content';
  content.textContent = 'Looking for screens and windows…';
  box.append(top, content);
  backdrop.append(box);
  document.body.append(backdrop);
  const shut = () => { backdrop.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') shut(); };
  document.addEventListener('keydown', onKey);
  close.addEventListener('click', shut);
  backdrop.addEventListener('click', (event) => { if (event.target === backdrop) shut(); });

  const pick = async (value: string) => {
    try { await change({ capture: value }); done(); shut(); } catch (error) { tools.toast(errorText(error)); }
  };
  const tile = (value: string, name: string, node: Parameters<typeof createElement>[0], picture?: string) => {
    const element = document.createElement('button');
    element.type = 'button';
    element.className = 'clip-capture-tile';
    if ((settings?.capture ?? 'game') === value) element.classList.add('active');
    const art = document.createElement('span');
    art.className = 'clip-capture-art';
    if (picture) { const image = document.createElement('img'); image.src = picture; image.alt = ''; art.append(image); } else art.append(icon(node, 30));
    const label = document.createElement('b');
    label.textContent = name;
    label.title = name;
    element.append(art, label);
    element.addEventListener('click', () => void pick(value));
    return element;
  };
  const group = (title: string, tiles: HTMLElement[]) => {
    const part = document.createElement('div');
    part.className = 'clip-capture-group';
    const label = document.createElement('h4');
    label.textContent = title;
    const grid = document.createElement('div');
    grid.className = 'clip-capture-grid';
    grid.append(...tiles);
    part.append(label, grid);
    return part;
  };
  let sources: { screens: ClipSource[]; windows: ClipSource[] } = { screens: [], windows: [] };
  try { sources = await window.launcher.clipSources(); } catch { /* Only the game choices. */ }
  content.replaceChildren(
    group('Minecraft', [tile('game', 'The game\'s screen', Gamepad2), tile('game-window', 'Game window only', AppWindow)]),
    group('Screens', sources.screens.map((item) => tile(item.id, item.name, Monitor, item.picture))),
    group('Windows', sources.windows.map((item) => tile(item.id, item.name, AppWindow, item.picture))),
  );
}

/** Turns a key press into an Electron accelerator ("Alt+C"); undefined for a lone modifier. */
function accelerator(event: KeyboardEvent) {
  const key = event.key.length === 1 ? event.key.toUpperCase() : /^F\d{1,2}$/.test(event.key) ? event.key : { Insert: 'Insert', Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown', Pause: 'Pause' }[event.key];
  if (!key || !/^[A-Z0-9]$|^F\d{1,2}$|^(Insert|Home|End|PageUp|PageDown|Pause)$/.test(key)) return undefined;
  const parts = [event.ctrlKey && 'Ctrl', event.altKey && 'Alt', event.shiftKey && 'Shift'].filter(Boolean) as string[];
  // A letter alone would fire while typing in the game chat.
  if (!parts.length && !/^F\d|^(Insert|Home|End|PageUp|PageDown|Pause)$/.test(key)) return undefined;
  return [...parts, key].join('+');
}

function renderSettings(after: HTMLElement) {
  if (!settings) return;
  const current = settings;
  const keyButton = document.createElement('button');
  keyButton.type = 'button';
  keyButton.className = 'tiny-action clip-key';
  keyButton.textContent = current.hotkey;
  keyButton.addEventListener('click', () => {
    keyButton.textContent = 'Press keys…';
    keyButton.classList.add('listening');
    const listen = async (event: KeyboardEvent) => {
      event.preventDefault();
      if (event.key === 'Escape') { finish(); return; }
      const value = accelerator(event);
      if (!value) return;
      try { await change({ hotkey: value }); } catch (error) { tools.toast(error instanceof Error ? error.message : 'That key cannot be used.'); }
      finish();
    };
    const finish = () => {
      document.removeEventListener('keydown', listen, true);
      keyButton.classList.remove('listening');
      keyButton.textContent = settings?.hotkey ?? current.hotkey;
    };
    document.addEventListener('keydown', listen, true);
  });
  const name = () => islandOwnName() || 'ICECORE';
  const rows = [
    settingRow('Clips', 'Records the game while you play, so you can save the last 30–60 seconds. It can also be turned off in the game: ICECORE menu → Preferences → Clips.', switchFor('Record clips', () => current.enabled, (on) => change({ enabled: on }))),
    settingRow('Clip key', 'Press it in the game to save a clip. Click to choose another (with Alt, Ctrl or Shift, or an F-key).', keyButton),
    settingRow('Say "clip that"', `Say "${name()} clip that" while playing. Uses Windows speech recognition (English), only while the game runs. Your voice stays on this computer.`, switchFor('Voice clips', () => current.voiceClip, (on) => change({ voiceClip: on, islandName: islandOwnName() }))),
    settingRow('What to record', 'Like Medal: the screen the game is on, only the game window, one screen, or any window you choose.', captureButton()),
    settingRow('Clip length', 'How much a clip keeps from before you pressed the key.', selectFor([[15, '15 seconds'], [30, '30 seconds'], [60, '1 minute'], [90, '1.5 minutes'], [120, '2 minutes']], () => current.seconds, (value) => change({ seconds: value }))),
    settingRow('Frames per second', '60 is smoother; 30 makes clips half the size.', selectFor([[30, '30 FPS'], [60, '60 FPS']], () => current.fps, (value) => change({ fps: value }))),
    settingRow('Quality', 'Small files look good and are easy to send. About how much one minute takes:', selectFor([['small', 'Small files (~20 MB/min)'], ['balanced', 'Balanced (~40 MB/min)'], ['high', 'High (~75 MB/min)']], () => current.quality, (value) => change({ quality: value }))),
    settingRow('Computer sound', 'The game, Discord, music: everything your computer plays.', soundControls('Computer sound', () => current.sound, (on) => change({ sound: on }), () => current.soundVolume, (value) => change({ soundVolume: value }))),
    settingRow('Microphone', 'Your voice in clips.', microphoneControls()),
    settingRow('Separate sound tracks', 'Also keeps the game, microphone, Discord, music and browser each on its own track, so you can change them in the clip editor. Clips get a little bigger.', switchFor('Separate tracks', () => current.separateTracks, (on) => change({ separateTracks: on }))),
  ];
  let tray = { closeToTray: false, startWithWindows: false };
  // The tray and starting with Windows are about the launcher: they go to General.
  const launcherRows: HTMLElement[] = [];
  const traySwitch = switchFor('Keep in tray', () => tray.closeToTray, async (on) => { tray = await window.launcher.setCloseToTray(on); });
  launcherRows.push(settingRow('Keep running in the tray', 'Closing the window keeps ICECORE next to the clock. Click the icon for a mini panel: Play, friends online and clips.', traySwitch));
  const bootSwitch = switchFor('Start with Windows', () => tray.startWithWindows, async (on) => { tray = await window.launcher.setStartWithWindows(on); (traySwitch.querySelector('input') as HTMLInputElement).checked = tray.closeToTray; });
  launcherRows.push(settingRow('Start in the background', 'ICECORE starts quietly with Windows and waits in the tray, already loaded, so Play is instant when you want it.', bootSwitch));
  void window.launcher.traySettings().then((value) => { tray = value; (traySwitch.querySelector('input') as HTMLInputElement).checked = value.closeToTray; (bootSwitch.querySelector('input') as HTMLInputElement).checked = value.startWithWindows; }).catch(() => undefined);
  // Voice is still new: "clip that" lives in Settings > Experimental Features with the island's talking.
  const experimental = document.getElementById('experimentalSettings');
  const voice = rows.find((element) => element.querySelector('.setting-label')?.textContent === 'Say "clip that"');
  after.after(...rows.filter((element) => element !== voice || !experimental));
  const launcher = document.getElementById('launcherSettingsTitle');
  if (launcher) launcher.after(...launcherRows); else rows[rows.length - 1]?.after(...launcherRows);
  if (voice && experimental) experimental.append(voice);
}

const JOKES: Array<[string, string]> = [
  ['Why did the creeper cross the road?', 'To get to the other ssssside.'],
  ['What is a skeleton\'s favourite instrument?', 'The trom-BONE.'],
  ['Why are Endermen bad at hide and seek?', 'They always teleport into view.'],
  ['What does Steve use to keep his pants up?', 'A bedrock belt.'],
  ['Why did the pig get a job?', 'It wanted to bring home the bacon.'],
];

export async function startClipsUi(next: ClipTools) {
  tools = next;
  buildTabs();
  try { settings = await window.launcher.clipSettings(); } catch { /* No clips here. */ }
  // Clips have their own tab in Settings.
  const anchor = document.getElementById('clipSettingsPanel')?.querySelector<HTMLElement>('.panel-description') ?? document.getElementById('clipSettingsTitle');
  if (anchor) renderSettings(anchor);
  // The island's name is what the voice listens for.
  const syncName = () => { if (settings && (settings.voiceClip || settings.voiceCommands)) void change({ islandName: islandOwnName() }).catch(() => undefined); };
  document.getElementById('islandNameInput')?.addEventListener('change', syncName);
  if (settings && settings.islandName !== islandOwnName()) syncName();
  window.launcher.onClipSaved((clip) => {
    playClipSaved();
    tools.achieve();
    showIsland({ kind: 'info', title: 'Clip saved!', text: 'Open Gallery → Clips to watch it.', icon: Film, action: () => { tools.setPage('gallery'); showTab('clips'); } });
    if (tab === 'clips') void renderClips();
    void clip;
  });
  window.launcher.onClipNotice((message) => showIsland({ kind: 'info', title: 'Clips', text: message }));
  window.launcher.onVoiceCommand((command) => {
    if (command === 'listen') { void listenForQuestion(); return; }
    // Only its name: a question that carries the conversation on ("hey" starts one).
    if (command === 'name') { if (inConversation()) void listenForQuestion(); return; }
    if (command === 'listen-end') return;
    if (command.startsWith('talk:')) { heardLocally(command.slice(5)); return; }
    if (command === 'play') { showIsland({ kind: 'info', title: 'On it!', text: 'Starting the game.' }); tools.play(); return; }
    if (command.startsWith('page:')) { tools.setPage(command.slice(5)); return; }
    if (command === 'clips') { tools.setPage('gallery'); showTab('clips'); return; }
    if (command === 'clip') { void islandClip(false).then((text) => showIsland({ kind: 'ai', title: 'Clips', text, asked: true })); return; }
    if (command === 'screenshot') { showIsland({ kind: 'ai', title: 'Screenshot', text: 'Press F2 in the game and it shows up in Gallery.' }); return; }
    if (command === 'joke') { const [title, text] = JOKES[Math.floor(Math.random() * JOKES.length)]; showIsland({ kind: 'ai', title, text }); return; }
    if (command === 'chat') { showIsland({ kind: 'ai', title: 'I\'m great!', text: 'Even better now that you talked to me.' }); return; }
    if (command === 'thanks') showIsland({ kind: 'ai', title: 'Anytime!', text: 'That\'s what islands are for.' });
  });
  window.launcher.onTrayCommand((command) => {
    if (command === 'play') tools.play();
    else { tools.setPage('gallery'); showTab('clips'); }
  });
  // Opening Gallery shows the last tab used.
  document.addEventListener('click', (event) => {
    if (event.target instanceof Element && event.target.closest('[data-page="gallery"]') && tab === 'clips') void renderClips();
  });
}
