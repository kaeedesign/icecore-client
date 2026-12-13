// The launcher's own colour picker, used everywhere a colour is chosen: a field to pick shade and brightness, a hue
// slider, the colour's code, a dropper to take a colour from the screen, nice ready colours and the last ones used.
// Every <input type="color"> opens it instead of the browser's plain window, so nothing else has to change.
import { Pipette, createElement } from 'lucide';

const PRESETS = ['#ffffff', '#c7d2de', '#6b7a8c', '#111418', '#ff4d6d', '#ff8a3d', '#ffd23f', '#7dff8a', '#2ee6a6', '#38d6ff', '#4d8dff', '#8b5cff', '#d65cff', '#ff5ca8', '#a0522d', '#ffcf9e'];
const RECENT_KEY = 'colorPickerRecent';

type Hsv = { h: number; s: number; v: number };
const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));

export function normalHex(value: string): string | undefined {
  const text = value.trim().replace(/^#?/, '#').toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(text)) return text;
  if (/^#[0-9a-f]{3}$/.test(text)) return `#${text[1]}${text[1]}${text[2]}${text[2]}${text[3]}${text[3]}`;
  return undefined;
}
function hexToHsv(hex: string): Hsv {
  const value = normalHex(hex) ?? '#ffffff';
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(value.slice(at, at + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  let h = 0;
  if (delta) h = max === r ? ((g - b) / delta) % 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
  return { h: ((h * 60) + 360) % 360, s: max ? delta / max : 0, v: max };
}
function hsvToHex({ h, s, v }: Hsv) {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return `#${[f(5), f(3), f(1)].map((part) => Math.round(part * 255).toString(16).padStart(2, '0')).join('')}`;
}

function recent(): string[] {
  try { return (JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]') as unknown[]).filter((item): item is string => typeof item === 'string' && Boolean(normalHex(item))).slice(0, 8); } catch { return []; }
}
function remember(hex: string) {
  try { localStorage.setItem(RECENT_KEY, JSON.stringify([hex, ...recent().filter((item) => item !== hex)].slice(0, 8))); } catch { /* Not kept. */ }
}

let openPicker: (() => void) | undefined;

/**
 * Opens the picker next to `anchor`. `input` is called while the colour changes, `done` once when it closes with the
 * colour that was chosen.
 */
export function openColorPicker(anchor: Element, value: string, input: (hex: string) => void, done?: (hex: string) => void) {
  openPicker?.();
  let hsv = hexToHsv(value);
  let hex = normalHex(value) ?? '#ffffff';
  const start = hex;

  const box = document.createElement('div');
  box.className = 'color-picker';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', 'Choose a colour');
  const field = document.createElement('div');
  field.className = 'color-picker-field';
  field.tabIndex = 0;
  field.setAttribute('aria-label', 'Shade and brightness (arrow keys move)');
  const fieldKnob = document.createElement('i');
  field.append(fieldKnob);
  const hue = document.createElement('div');
  hue.className = 'color-picker-hue';
  hue.tabIndex = 0;
  hue.setAttribute('role', 'slider');
  hue.setAttribute('aria-label', 'Hue');
  const hueKnob = document.createElement('i');
  hue.append(hueKnob);

  const row = document.createElement('div');
  row.className = 'color-picker-row';
  const preview = document.createElement('span');
  preview.className = 'color-picker-preview';
  preview.title = 'Click to go back to the colour before';
  const code = document.createElement('input');
  code.className = 'color-picker-code';
  code.maxLength = 7;
  code.spellcheck = false;
  code.setAttribute('aria-label', 'Colour code');
  row.append(preview, code);
  if ('EyeDropper' in window) {
    const dropper = document.createElement('button');
    dropper.type = 'button';
    dropper.className = 'color-picker-dropper';
    dropper.title = 'Take a colour from the screen';
    dropper.setAttribute('aria-label', 'Take a colour from the screen');
    dropper.append(createElement(Pipette, { width: 16, height: 16, 'aria-hidden': 'true' }));
    dropper.addEventListener('click', async () => {
      try {
        const picked = await new (window as unknown as { EyeDropper: new () => { open: () => Promise<{ sRGBHex: string }> } }).EyeDropper().open();
        const found = normalHex(picked.sRGBHex);
        if (found) set(found);
      } catch { /* Cancelled. */ }
    });
    row.prepend(dropper);
  }

  const swatches = (title: string, colors: string[]) => {
    const part = document.createElement('div');
    part.className = 'color-picker-swatches';
    if (!colors.length) return part;
    const label = document.createElement('small');
    label.textContent = title;
    const grid = document.createElement('div');
    for (const color of colors) {
      const swatch = document.createElement('button');
      swatch.type = 'button';
      swatch.style.background = color;
      swatch.title = color;
      swatch.setAttribute('aria-label', `Colour ${color}`);
      swatch.addEventListener('click', () => set(color));
      grid.append(swatch);
    }
    part.append(label, grid);
    return part;
  };
  box.append(field, hue, row, swatches('Colours', PRESETS), swatches('Recent', recent()));
  document.body.append(box);

  function paint(fromCode = false) {
    const pure = hsvToHex({ h: hsv.h, s: 1, v: 1 });
    field.style.setProperty('--hue', pure);
    fieldKnob.style.left = `${hsv.s * 100}%`;
    fieldKnob.style.top = `${(1 - hsv.v) * 100}%`;
    fieldKnob.style.background = hex;
    hueKnob.style.left = `${(hsv.h / 360) * 100}%`;
    hueKnob.style.background = pure;
    hue.setAttribute('aria-valuenow', String(Math.round(hsv.h)));
    preview.style.background = hex;
    if (!fromCode) code.value = hex.toUpperCase();
  }
  function changed(fromCode = false) {
    hex = hsvToHex(hsv);
    paint(fromCode);
    input(hex);
  }
  function set(color: string) {
    hsv = hexToHsv(color);
    hex = normalHex(color) ?? hex;
    paint();
    input(hex);
  }
  const drag = (element: HTMLElement, move: (x: number, y: number) => void) => {
    element.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      element.setPointerCapture(event.pointerId);
      element.focus();
      const at = (next: PointerEvent) => {
        const rect = element.getBoundingClientRect();
        move(clamp((next.clientX - rect.left) / rect.width), clamp((next.clientY - rect.top) / rect.height));
      };
      at(event);
      const up = () => { element.removeEventListener('pointermove', at); element.removeEventListener('pointerup', up); };
      element.addEventListener('pointermove', at);
      element.addEventListener('pointerup', up);
    });
  };
  drag(field, (x, y) => { hsv = { ...hsv, s: x, v: 1 - y }; changed(); });
  drag(hue, (x) => { hsv = { ...hsv, h: x * 359.9 }; changed(); });
  field.addEventListener('keydown', (event) => {
    const step = event.shiftKey ? 0.1 : 0.02;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    hsv = { ...hsv, s: clamp(hsv.s + move[0]), v: clamp(hsv.v + move[1]) };
    changed();
  });
  hue.addEventListener('keydown', (event) => {
    const step = event.shiftKey ? 15 : 3;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    hsv = { ...hsv, h: (hsv.h + (event.key === 'ArrowLeft' ? -step : step) + 360) % 360 };
    changed();
  });
  code.addEventListener('input', () => {
    const found = normalHex(code.value);
    if (!found) return;
    hsv = hexToHsv(found);
    changed(true);
  });
  code.addEventListener('keydown', (event) => { event.stopPropagation(); if (event.key === 'Enter') close(); if (event.key === 'Escape') close(); });
  preview.addEventListener('click', () => set(start));

  // Next to what opened it, inside the window.
  const place = () => {
    const rect = anchor.getBoundingClientRect();
    const width = box.offsetWidth;
    const height = box.offsetHeight;
    let left = rect.left + rect.width / 2 - width / 2;
    let top = rect.bottom + 8;
    if (top + height > window.innerHeight - 8) top = rect.top - height - 8;
    left = clamp(left, 8, window.innerWidth - width - 8);
    top = clamp(top, 8, window.innerHeight - height - 8);
    box.style.left = `${left}px`;
    box.style.top = `${top}px`;
  };
  place();
  paint();
  requestAnimationFrame(() => box.classList.add('open'));

  const outside = (event: PointerEvent) => { if (!box.contains(event.target as Node) && !anchor.contains(event.target as Node)) close(); };
  const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.stopPropagation(); close(); } };
  setTimeout(() => document.addEventListener('pointerdown', outside, true));
  document.addEventListener('keydown', onKey, true);
  window.addEventListener('resize', place);
  let closed = false;
  function close() {
    if (closed) return;
    closed = true;
    openPicker = undefined;
    document.removeEventListener('pointerdown', outside, true);
    document.removeEventListener('keydown', onKey, true);
    window.removeEventListener('resize', place);
    box.remove();
    if (hex !== start) remember(hex);
    done?.(hex);
  }
  openPicker = close;
  field.focus();
}

/** For an <input type="color">: the picker opens next to what was clicked and the field gets input and change events. */
function openForInput(field: HTMLInputElement) {
  const active = document.activeElement;
  const anchor = active instanceof HTMLElement && active !== document.body && active !== field && active.offsetParent !== null ? active
    : field.offsetParent !== null ? field : field.parentElement ?? document.body;
  openColorPicker(anchor, field.value, (hex) => {
    field.value = hex;
    field.dispatchEvent(new Event('input', { bubbles: true }));
  }, () => field.dispatchEvent(new Event('change', { bubbles: true })));
}

/** Makes every colour field in the launcher open this picker. */
export function installColorPicker() {
  const click = HTMLInputElement.prototype.click;
  HTMLInputElement.prototype.click = function (this: HTMLInputElement) {
    if (this.type === 'color' && !this.disabled) { openForInput(this); return; }
    click.call(this);
  };
  const showPicker = HTMLInputElement.prototype.showPicker;
  if (showPicker) {
    HTMLInputElement.prototype.showPicker = function (this: HTMLInputElement) {
      if (this.type === 'color' && !this.disabled) { openForInput(this); return; }
      showPicker.call(this);
    };
  }
  // A colour field clicked directly.
  document.addEventListener('click', (event) => {
    const target = event.target;
    if (target instanceof HTMLInputElement && target.type === 'color' && !target.disabled && event.isTrusted) {
      event.preventDefault();
      openForInput(target);
    }
  }, true);
}
