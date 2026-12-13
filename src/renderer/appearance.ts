import { Paintbrush, createElement } from 'lucide';
import { askConfirm } from './dialog';
import { resetDockOrder } from './dock';
/** How the launcher looks. Every choice is kept on this computer and applied as CSS variables and attributes of the page. */
type Appearance = {
  accent: string; glowLeft: string; glowRight: string; background: string;
  glow: number; darkness: number; wallpaperOpacity: number; wallpaperBlur: number;
  panel: number; panelBlur: number; radius: number; scale: number;
  font: string; sidebar: string; cards: string;
  /** The menu at the side, or as a dock at the bottom with icons of dockSize pixels that grow by dockZoom percent under the mouse. */
  nav: string; dockSize: number; dockZoom: number;
  compact: boolean; photos: boolean; motion: boolean; plainText: boolean;
  /** The theme picked last, by name; and whether the window is fully dark with every theme (Midnight always is). */
  theme: string; solid: boolean;
};

const KEY = 'appearance';
const WALLPAPER_KEY = 'appearanceWallpaper';

const defaults: Appearance = {
  accent: '#6fc3ff', glowLeft: '#2a7dff', glowRight: '#a02fe8', background: '#040507',
  glow: 100, darkness: 78, wallpaperOpacity: 60, wallpaperBlur: 0,
  panel: 100, panelBlur: 18, radius: 16, scale: 100,
  font: 'DM Sans', sidebar: 'left', cards: 'medium',
  nav: 'side', dockSize: 46, dockZoom: 60,
  compact: false, photos: true, motion: true, plainText: false,
  theme: 'Ice', solid: false,
};

// A theme sets the colours; Midnight also makes the window fully solid (nothing of the desktop shows through).
type Colors = Pick<Appearance, 'accent' | 'glowLeft' | 'glowRight' | 'background'>;
const themes: Array<[string, Colors]> = [
  ['Ice', { accent: '#6fc3ff', glowLeft: '#2a7dff', glowRight: '#a02fe8', background: '#040507' }],
  ['Midnight', { accent: '#6fc3ff', glowLeft: '#2a7dff', glowRight: '#a02fe8', background: '#030406' }],
  ['Emerald', { accent: '#4ade80', glowLeft: '#0f9d58', glowRight: '#14b8a6', background: '#030805' }],
  ['Sunset', { accent: '#ff9d5c', glowLeft: '#ff4d4d', glowRight: '#ff9d2e', background: '#0a0504' }],
  ['Sakura', { accent: '#ff8fc7', glowLeft: '#e83e8c', glowRight: '#a56bff', background: '#0a0408' }],
  ['Amethyst', { accent: '#b794ff', glowLeft: '#6d3bff', glowRight: '#d13bff', background: '#07040d' }],
  ['Gold', { accent: '#ffd35c', glowLeft: '#b8860b', glowRight: '#ff8c1a', background: '#090703' }],
  ['Nether', { accent: '#ff5f5f', glowLeft: '#c81e1e', glowRight: '#7a0f2b', background: '#0a0303' }],
  ['Ocean', { accent: '#4fe3e3', glowLeft: '#006d8f', glowRight: '#1fb6a6', background: '#02080b' }],
  ['Lime', { accent: '#c4f042', glowLeft: '#5c8f00', glowRight: '#2fae5a', background: '#060802' }],
  ['Mono', { accent: '#e6e6e6', glowLeft: '#555555', glowRight: '#777777', background: '#050505' }],
];
const fonts: Record<string, string> = {
  'DM Sans': '"DM Sans", sans-serif', 'Space Grotesk': '"Space Grotesk", sans-serif', Minecraft: '"Minecraft", "DM Sans", sans-serif',
  'Segoe UI': '"Segoe UI", sans-serif', Bahnschrift: 'Bahnschrift, sans-serif', Georgia: 'Georgia, serif', Consolas: 'Consolas, monospace',
};

let current = read();

function read(): Appearance {
  const result: Record<string, unknown> = { ...defaults };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>;
    for (const [key, value] of Object.entries(defaults)) {
      if (typeof saved[key] !== typeof value) continue;
      if (typeof value === 'string' && value.startsWith('#') && !/^#[0-9a-f]{6}$/i.test(String(saved[key]))) continue;
      result[key] = saved[key];
    }
    if (typeof saved.theme !== 'string') {
      const same = themes.filter(([, colors]) => (Object.keys(colors) as Array<keyof Colors>).every((key) => colors[key] === result[key]));
      result.theme = same.length ? (result.darkness === 100 && same.some(([name]) => name === 'Midnight') ? 'Midnight' : same[0][0]) : 'Custom';
      if (result.theme === 'Midnight') result.darkness = defaults.darkness;
    }
  } catch { /* Damaged settings: the normal look. */ }
  return result as Appearance;
}

/** Midnight is always the fully dark window; the other themes are when "Dark background" is on. */
const dark = () => current.theme === 'Midnight' || current.solid;
const alpha = (value: number) => Math.round(Math.min(255, Math.max(0, value))).toString(16).padStart(2, '0');

function apply() {
  const root = document.documentElement;
  const set = (name: string, value: string) => root.style.setProperty(name, value);
  set('--accent', current.accent);
  set('--glow-left', current.glowLeft);
  set('--glow-right', current.glowRight);
  set('--window', current.background);
  set('--glow', String(current.glow / 100));
  set('--darkness', `${dark() ? 100 : current.darkness}%`);
  set('--wallpaper-opacity', String(current.wallpaperOpacity / 100));
  set('--wallpaper-blur', `${current.wallpaperBlur}px`);
  set('--panel-blur', `${current.panelBlur}px`);
  set('--radius', `${current.radius}px`);
  set('--ui-scale', String(current.scale / 100));
  const strength = current.panel / 100;
  set('--glass', `linear-gradient(160deg, #ffffff${alpha(18 * strength)}, #ffffff${alpha(5 * strength)} 55%, #ffffff${alpha(8 * strength)})`);
  const font = fonts[current.font] ?? fonts['DM Sans'];
  set('--sans', font);
  set('--mono', font);
  set('--display', current.font === 'DM Sans' ? fonts['Space Grotesk'] : font);
  set('--dock-size', `${current.dockSize}px`);
  set('--dock-zoom', String(current.dockZoom / 100));
  root.dataset.nav = current.nav === 'dock' ? 'dock' : 'side';
  root.dataset.sidebar = current.sidebar;
  root.dataset.cards = current.cards;
  root.toggleAttribute('data-compact', current.compact);
  root.toggleAttribute('data-no-photos', !current.photos);
  root.toggleAttribute('data-still', !current.motion);
  root.toggleAttribute('data-bright-text', current.plainText);
}

function applyWallpaper() {
  const saved = localStorage.getItem(WALLPAPER_KEY);
  const shown = saved && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(saved) ? saved : '';
  document.documentElement.style.setProperty('--wallpaper', shown ? `url("${shown}")` : 'none');
  return Boolean(shown);
}

function change(update: Partial<Appearance>) {
  current = { ...current, ...update };
  apply();
  localStorage.setItem(KEY, JSON.stringify(current));
}

/** Made small enough to be kept with the other settings. */
async function saveWallpaper(file: File) {
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('That file is not a picture.'); });
  try {
    const scale = Math.min(1, 1920 / bitmap.width, 1200 / bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    let data = '';
    for (const quality of [.85, .7, .5, .3]) {
      data = canvas.toDataURL('image/jpeg', quality);
      if (data.length < 2_000_000) break;
    }
    localStorage.setItem(WALLPAPER_KEY, data);
  } finally {
    bitmap.close();
  }
  applyWallpaper();
}

/** Before the launcher is drawn, so the normal look is never seen first. */
export function applyAppearance() {
  apply();
  applyWallpaper();
}

/** The "Appearance" part of the settings page. */
export function renderAppearance(root: HTMLElement, notify: (text: string) => void) {
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') => {
    const element = document.createElement(tag);
    element.className = className;
    element.textContent = text;
    return element;
  };
  const redraw = () => renderAppearance(root, notify);
  const row = (label: string, help: string, ...controls: HTMLElement[]) => {
    const element = make('div', 'setting-row');
    const text = make('div');
    text.append(make('div', 'setting-label', label));
    if (help) text.append(make('div', 'setting-help', help));
    const box = make('div', 'setting-control');
    for (const control of controls) {
      if (!control.hasAttribute('aria-label') && /^(INPUT|SELECT)$/.test(control.tagName)) control.setAttribute('aria-label', label);
      box.append(control);
    }
    element.append(text, box);
    return element;
  };
  const button = (label: string, action: () => void) => {
    const element = make('button', 'tiny-action', label);
    element.type = 'button';
    element.addEventListener('click', action);
    return element;
  };
  // A round swatch with a brush, like the colours in Community; the browser's colour window opens from it.
  const color = (key: 'accent' | 'glowLeft' | 'glowRight' | 'background') => {
    const holder = make('span', 'look-color');
    const input = make('input', 'look-color-native');
    input.type = 'color';
    input.tabIndex = -1;
    input.setAttribute('aria-hidden', 'true');
    input.value = current[key];
    const brush = make('button', 'look-color-brush');
    brush.type = 'button';
    brush.title = 'Pick a colour';
    brush.setAttribute('aria-label', 'Pick a colour');
    brush.style.setProperty('--swatch', current[key]);
    brush.append(createElement(Paintbrush, { width: 15, height: 15, strokeWidth: 2.2, 'aria-hidden': 'true' }));
    brush.addEventListener('click', () => input.click());
    input.addEventListener('input', () => {
      brush.style.setProperty('--swatch', input.value);
      change({ [key]: input.value, theme: 'Custom' });
    });
    input.addEventListener('change', redraw);
    holder.append(input, brush);
    return holder;
  };
  type Numbers = { [K in keyof Appearance]: Appearance[K] extends number ? K : never }[keyof Appearance];
  const slider = (key: Numbers, minimum: number, maximum: number, step: number, unit: string) => {
    const input = make('input');
    input.type = 'range';
    input.min = String(minimum);
    input.max = String(maximum);
    input.step = String(step);
    input.value = String(current[key]);
    const output = make('output', 'range-value');
    const show = () => {
      output.textContent = `${input.value}${unit}`;
      input.style.setProperty('--range-progress', `${(Number(input.value) - minimum) / (maximum - minimum) * 100}%`);
    };
    show();
    // The size of the page changes under the mouse, so it waits until the slider is let go.
    input.addEventListener('input', () => { show(); if (key !== 'scale') change({ [key]: Number(input.value) }); });
    input.addEventListener('change', () => change({ [key]: Number(input.value) }));
    return [input, output];
  };
  const choice = (key: 'font' | 'sidebar' | 'cards', options: Array<[string, string]>) => {
    const select = make('select');
    for (const [value, label] of options) {
      const option = make('option', '', label);
      option.value = value;
      select.append(option);
    }
    select.value = current[key];
    select.addEventListener('change', () => change({ [key]: select.value }));
    return select;
  };
  const toggle = (key: 'compact' | 'photos' | 'motion' | 'plainText', label: string) => {
    const wrapper = make('label', 'skin-username-toggle');
    const input = make('input');
    input.type = 'checkbox';
    input.checked = current[key];
    input.addEventListener('change', () => change({ [key]: input.checked }));
    wrapper.append(input, make('span', '', label));
    return wrapper;
  };

  // Glass: the window is see-through and Windows blurs the desktop behind it. Dark: a solid dark window.
  const windowMode = make('div', 'look-mode');
  windowMode.setAttribute('role', 'group');
  windowMode.setAttribute('aria-label', 'Window background');
  for (const [solid, label] of [[false, 'Glass'], [true, 'Dark']] as const) {
    const option = make('button', 'look-mode-option', label);
    option.type = 'button';
    option.setAttribute('aria-pressed', String(dark() === solid));
    option.disabled = current.theme === 'Midnight';
    // Glass with a window left almost fully dark would not show the blur, so it goes back to the normal amount.
    option.addEventListener('click', () => { change({ solid, ...(!solid && current.darkness >= 90 ? { darkness: defaults.darkness } : {}) }); redraw(); });
    windowMode.append(option);
  }
  const menuMode = make('div', 'look-mode');
  menuMode.setAttribute('role', 'group');
  menuMode.setAttribute('aria-label', 'Menu');
  const docked = current.nav === 'dock';
  for (const [nav, label] of [['side', 'Side'], ['dock', 'Dock']] as const) {
    const option = make('button', 'look-mode-option', label);
    option.type = 'button';
    option.setAttribute('aria-pressed', String(docked === (nav === 'dock')));
    option.addEventListener('click', () => { change({ nav }); redraw(); });
    menuMode.append(option);
  }
  const themeList = make('div', 'look-themes');
  for (const [name, colors] of themes) {
    const tile = make('button', 'look-theme');
    tile.type = 'button';
    tile.style.setProperty('--a', colors.accent);
    tile.style.setProperty('--l', colors.glowLeft);
    tile.style.setProperty('--r', colors.glowRight);
    tile.style.setProperty('--b', colors.background);
    tile.setAttribute('aria-pressed', String(current.theme === name));
    tile.append(make('span', 'look-theme-dot'), make('span', '', name), make('span', 'look-theme-check'));
    // Ice always comes with the see-through glass window; the other themes keep the window chosen below.
    tile.addEventListener('click', () => {
      const glass = name === 'Ice' || !current.solid;
      change({ ...colors, theme: name, ...(name === 'Ice' ? { solid: false } : {}), ...(glass && current.darkness >= 90 ? { darkness: defaults.darkness } : {}) });
      redraw();
    });
    themeList.append(tile);
  }

  const picker = make('input');
  picker.type = 'file';
  picker.accept = 'image/png,image/jpeg,image/webp';
  picker.hidden = true;
  picker.addEventListener('change', () => {
    const file = picker.files?.[0];
    if (!file) return;
    saveWallpaper(file).then(redraw, (error: unknown) => notify(error instanceof Error ? error.message : 'That picture could not be used.'));
  });
  const hasWallpaper = applyWallpaper();
  const wallpaper = [button(hasWallpaper ? 'Change' : 'Choose picture', () => picker.click()), picker];
  if (hasWallpaper) wallpaper.push(button('Remove', () => { localStorage.removeItem(WALLPAPER_KEY); redraw(); }));

  // The simple part first; every fine control waits behind "More options".
  const more = make('details', 'look-more');
  more.open = moreOpen;
  more.addEventListener('toggle', () => { moreOpen = more.open; });
  const summary = make('summary', 'look-more-summary');
  summary.append(make('span', '', 'More options'), make('small', '', 'Colours, glow, panels, layout'));
  more.append(summary,
    make('div', 'look-heading', 'Colors'),
    row('Main color', 'Buttons, sliders and selected things.', color('accent')),
    row('Left glow', '', color('glowLeft')),
    row('Right glow', '', color('glowRight')),
    row('Glow strength', '', ...slider('glow', 0, 250, 10, '%')),
    row('Window color', '', color('background')),
    ...(dark() ? [] : [row('Window darkness', 'Lower shows more of your desktop (Windows 11).', ...slider('darkness', 0, 100, 2, '%'))]),
    row('Brighter text', '', toggle('plainText', 'Make gray text white')),
    ...(hasWallpaper ? [row('Picture visibility', '', ...slider('wallpaperOpacity', 10, 100, 5, '%')), row('Picture blur', '', ...slider('wallpaperBlur', 0, 40, 1, ' px'))] : []),
    make('div', 'look-heading', 'Panels'),
    row('Panel brightness', '', ...slider('panel', 0, 300, 10, '%')),
    row('Panel blur', '', ...slider('panelBlur', 0, 40, 1, ' px')),
    row('Rounded corners', '', ...slider('radius', 0, 28, 1, ' px')),
    make('div', 'look-heading', 'Layout'),
    ...(docked ? [] : [row('Menu side', '', choice('sidebar', [['left', 'Left'], ['right', 'Right']])), row('Small menu', '', toggle('compact', 'Show only icons'))]),
    row('Tile size', 'Instances and versions.', choice('cards', [['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']])),
    row('Minecraft pictures', '', toggle('photos', 'Show pictures on tiles')),
    row('Start over', 'Back to the normal ICECORE look.', button('Reset appearance', async () => {
      if (!await askConfirm('Reset all appearance settings?', 'Reset', true)) return;
      localStorage.removeItem(WALLPAPER_KEY);
      change(defaults);
      resetDockOrder();
      redraw();
    })),
  );
  root.replaceChildren(
    make('div', 'panel-title', 'Look'),
    make('p', 'panel-description', 'Pick a theme. Changes show at once.'),
    themeList,
    row('Window background', current.theme === 'Midnight' ? 'Midnight is always the dark window.' : 'Glass shows your desktop blurred behind the launcher (Windows 11). Dark is solid.', windowMode),
    row('Menu', docked ? 'Drag the icons in the dock to change their order.' : 'Dock puts the menu at the bottom, as a row of icons.', menuMode),
    ...(docked ? [
      row('Dock icon size', '', ...slider('dockSize', 36, 64, 2, ' px')),
      row('Dock zoom', 'How much icons grow under the mouse.', ...slider('dockZoom', 0, 100, 10, '%')),
      row('Dock order', '', button('Reset order', resetDockOrder)),
    ] : []),
    row('Background picture', 'Your own picture behind the launcher.', ...wallpaper),
    row('Font', '', choice('font', Object.keys(fonts).map((name) => [name, name]))),
    row('Page size', 'Makes everything bigger or smaller.', ...slider('scale', 80, 130, 5, '%')),
    row('Animations', '', toggle('motion', 'Enable animations')),
    more,
  );
}
/** "More options" stays open while the colours are being changed. */
let moreOpen = false;
