/** A nicer way to dress up an instance: pick a picture from your game screenshots, Minecraft's own art, a made
 * one (gradient, letter or emoji) or a file, then move and zoom it into place. Gives a PNG of the exact size. */
import type { GameScreenshot } from '../shared/types';

type Kind = 'avatar' | 'banner';
const SIZE: Record<Kind, [number, number]> = { avatar: [520, 520], banner: [1040, 360] };

const GRADIENTS: Array<[string, string, string]> = [
  ['Frost', '#1a5864', '#193c54'], ['Night', '#141e30', '#243b55'], ['Ember', '#ff5f6d', '#ffc371'], ['Moss', '#134e5e', '#71b280'],
  ['Nether', '#3a0d0d', '#b0302a'], ['End', '#1d1135', '#7b4bd1'], ['Ocean', '#0f2027', '#2c86a3'], ['Sunset', '#ee0979', '#ff6a00'],
  ['Lush', '#0b3d2e', '#2fb67c'], ['Gold', '#8a6d1d', '#f6d365'], ['Ice', '#83a4d4', '#b6fbff'], ['Stone', '#232526', '#5c6068'],
];
const EMOJI = ['⛏️', '🗡️', '🏹', '🛡️', '🧱', '🌲', '🔥', '💎', '🐉', '🧪', '🏰', '🌙', '⚡', '❄️', '🌋', '🍄', '🐺', '🐝', '🚀', '👑'];

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}
function button(label: string, className: string, action: () => unknown) {
  const element = el('button', className, label);
  element.type = 'button';
  element.addEventListener('click', () => { void action(); });
  return element;
}

async function loadBitmap(source: string | Blob) {
  const blob = typeof source === 'string' ? await (await fetch(source)).blob() : source;
  if (blob.size > 25 * 1024 * 1024) throw new Error('That picture is too big.');
  return createImageBitmap(blob);
}

/** A gradient, optionally with a letter or emoji in the middle, drawn at the right size. */
function madeImage(kind: Kind, from: string, to: string, mark: string) {
  const [width, height] = SIZE[kind];
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d')!;
  const gradient = context.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, from);
  gradient.addColorStop(1, to);
  context.fillStyle = gradient;
  context.fillRect(0, 0, width, height);
  // A soft light in one corner so it does not look flat.
  const glow = context.createRadialGradient(width * .2, height * .1, 0, width * .2, height * .1, Math.max(width, height) * .8);
  glow.addColorStop(0, '#ffffff2e');
  glow.addColorStop(1, '#ffffff00');
  context.fillStyle = glow;
  context.fillRect(0, 0, width, height);
  if (mark) {
    const size = Math.min(width, height) * (/\p{Extended_Pictographic}/u.test(mark) ? .5 : .56);
    context.font = `800 ${size}px "Segoe UI Emoji", "Segoe UI", sans-serif`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillStyle = '#ffffffee';
    context.shadowColor = '#0006';
    context.shadowBlur = size * .12;
    context.shadowOffsetY = size * .04;
    context.fillText(mark, width / 2, height / 2 + size * .04);
  }
  return canvas;
}

/** Opens the picker; resolves with a PNG data URL of the right size, or null when closed. */
export function pickInstanceImage(kind: Kind, options: { name: string; art: string[]; readScreenshot: (shot: GameScreenshot) => Promise<string> }): Promise<string | null> {
  return new Promise((resolve) => {
    const [width, height] = SIZE[kind];
    const dialog = el('dialog', `look-picker look-${kind}`);
    dialog.addEventListener('keydown', (event) => event.stopPropagation());
    dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
    let result: string | null = null;
    dialog.addEventListener('close', () => { dialog.remove(); resolve(result); });

    const head = el('div', 'look-head');
    head.append(el('h3', '', kind === 'avatar' ? 'Profile picture' : 'Banner'), button('×', 'look-close', () => dialog.close()));
    const tabs = el('div', 'look-tabs');
    const body = el('div', 'look-body');
    dialog.append(head, tabs, body);
    document.body.append(dialog);
    dialog.showModal();

    // ---- Step 2: move and zoom.
    const crop = async (source: string | Blob | HTMLCanvasElement) => {
      let bitmap: ImageBitmap | HTMLCanvasElement;
      try { bitmap = source instanceof HTMLCanvasElement ? source : await loadBitmap(source); } catch { body.replaceChildren(el('p', 'look-empty', 'Could not open that picture.')); return; }
      const canvas = el('canvas', 'look-canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d')!;
      context.imageSmoothingQuality = 'high';
      const cover = Math.max(width / bitmap.width, height / bitmap.height);
      let zoom = 1;
      let x = 0;
      let y = 0;
      const clamp = () => {
        const scale = cover * zoom;
        const spareX = Math.max(0, (bitmap.width * scale - width) / 2);
        const spareY = Math.max(0, (bitmap.height * scale - height) / 2);
        x = Math.min(spareX, Math.max(-spareX, x));
        y = Math.min(spareY, Math.max(-spareY, y));
      };
      const draw = () => {
        clamp();
        const scale = cover * zoom;
        const drawWidth = bitmap.width * scale;
        const drawHeight = bitmap.height * scale;
        context.clearRect(0, 0, width, height);
        context.drawImage(bitmap, (width - drawWidth) / 2 + x, (height - drawHeight) / 2 + y, drawWidth, drawHeight);
      };
      let drag: { x: number; y: number; startX: number; startY: number } | undefined;
      canvas.addEventListener('pointerdown', (event) => { drag = { x: event.clientX, y: event.clientY, startX: x, startY: y }; canvas.setPointerCapture(event.pointerId); });
      canvas.addEventListener('pointermove', (event) => {
        if (!drag) return;
        const ratio = width / canvas.getBoundingClientRect().width;
        x = drag.startX + (event.clientX - drag.x) * ratio;
        y = drag.startY + (event.clientY - drag.y) * ratio;
        draw();
      });
      canvas.addEventListener('pointerup', () => { drag = undefined; });
      const slider = el('input', 'look-zoom');
      slider.type = 'range';
      slider.min = '1';
      slider.max = '4';
      slider.step = '0.01';
      slider.value = '1';
      slider.setAttribute('aria-label', 'Zoom');
      slider.addEventListener('input', () => { zoom = Number(slider.value); draw(); });
      canvas.addEventListener('wheel', (event) => {
        event.preventDefault();
        zoom = Math.min(4, Math.max(1, zoom * (event.deltaY < 0 ? 1.08 : 1 / 1.08)));
        slider.value = String(zoom);
        draw();
      }, { passive: false });
      draw();
      const frame = el('div', `look-frame look-frame-${kind}`);
      frame.append(canvas);
      const zoomRow = el('label', 'look-zoom-row');
      zoomRow.append(el('span', '', 'Zoom'), slider);
      const actions = el('div', 'look-actions');
      actions.append(button('Back', 'tiny-action', () => showTab(current)), button('Use picture', 'primary-small', () => { result = canvas.toDataURL('image/png'); dialog.close(); }));
      tabs.hidden = true;
      body.replaceChildren(frame, el('small', 'look-hint', 'Drag to move it. Scroll or use the slider to zoom.'), zoomRow, actions);
    };

    // ---- Step 1: where the picture comes from.
    type Tab = 'screens' | 'art' | 'make' | 'file';
    let current: Tab = 'screens';
    const tabButtons = new Map<Tab, HTMLButtonElement>();
    const showTab = async (tab: Tab) => {
      current = tab;
      tabs.hidden = false;
      for (const [key, element] of tabButtons) element.setAttribute('aria-selected', String(key === tab));
      body.replaceChildren();
      if (tab === 'screens') {
        const grid = el('div', 'look-grid look-grid-wide');
        body.append(grid);
        const shots = (await window.launcher.listGameScreenshots().catch(() => [] as GameScreenshot[])).sort((a, b) => b.modifiedAt - a.modifiedAt).slice(0, 60);
        if (current !== 'screens') return;
        if (!shots.length) { body.replaceChildren(el('p', 'look-empty', 'No screenshots yet. Press F2 in the game and they show up here.')); return; }
        for (const shot of shots) {
          const tile = button('', 'look-tile', async () => crop(await options.readScreenshot(shot)));
          const image = el('img');
          image.alt = shot.name;
          image.loading = 'lazy';
          tile.title = shot.place ? `${shot.name} · ${shot.place}` : shot.name;
          tile.append(image);
          grid.append(tile);
          void options.readScreenshot(shot).then((source) => { image.src = source; }).catch(() => tile.remove());
        }
      }
      if (tab === 'art') {
        const grid = el('div', 'look-grid');
        for (const source of [...new Set(options.art)].slice(0, 48)) {
          const tile = button('', 'look-tile', () => crop(source));
          const image = el('img');
          image.src = source;
          image.alt = '';
          image.loading = 'lazy';
          tile.append(image);
          grid.append(tile);
        }
        body.append(options.art.length ? grid : el('p', 'look-empty', 'Minecraft art shows up after the versions load.'));
      }
      if (tab === 'make') {
        let colors = GRADIENTS[0];
        let mark = kind === 'avatar' ? (options.name.trim()[0] ?? 'M').toUpperCase() : '';
        const preview = el('div', `look-frame look-frame-${kind}`);
        const paint = () => preview.replaceChildren(madeImage(kind, colors[1], colors[2], mark));
        const swatches = el('div', 'look-swatches');
        for (const gradient of GRADIENTS) {
          const swatch = button('', 'look-swatch', () => { colors = gradient; paint(); });
          swatch.style.background = `linear-gradient(135deg, ${gradient[1]}, ${gradient[2]})`;
          swatch.title = gradient[0];
          swatches.append(swatch);
        }
        const marks = el('div', 'look-marks');
        const letter = (options.name.trim()[0] ?? 'M').toUpperCase();
        for (const choice of ['', letter, ...EMOJI]) marks.append(button(choice || 'None', 'look-mark', () => { mark = choice; paint(); }));
        paint();
        const actions = el('div', 'look-actions');
        actions.append(button('Move and zoom', 'tiny-action', () => crop(madeImage(kind, colors[1], colors[2], mark))), button('Use this', 'primary-small', () => { result = madeImage(kind, colors[1], colors[2], mark).toDataURL('image/png'); dialog.close(); }));
        body.append(preview, el('span', 'look-label', 'Colors'), swatches, el('span', 'look-label', kind === 'avatar' ? 'Letter or emoji' : 'Emoji (optional)'), marks, actions);
      }
      if (tab === 'file') {
        const input = el('input');
        input.type = 'file';
        input.accept = 'image/png,image/jpeg,image/webp,image/gif';
        input.hidden = true;
        input.addEventListener('change', () => { const file = input.files?.[0]; if (file) void crop(file); });
        const drop = button('', 'look-drop', () => input.click());
        drop.append(el('b', '', 'Choose a picture'), el('small', '', 'or drop it here · PNG, JPEG, WebP, GIF'));
        drop.addEventListener('dragover', (event) => { event.preventDefault(); drop.classList.add('over'); });
        drop.addEventListener('dragleave', () => drop.classList.remove('over'));
        drop.addEventListener('drop', (event) => {
          event.preventDefault();
          drop.classList.remove('over');
          const file = event.dataTransfer?.files[0];
          if (file?.type.startsWith('image/')) void crop(file);
        });
        body.append(drop, input);
      }
    };
    for (const [key, label] of [['screens', 'Your screenshots'], ['art', 'Minecraft art'], ['make', 'Make one'], ['file', 'From computer']] as Array<[Tab, string]>) {
      const tab = button(label, 'look-tab', () => showTab(key));
      tab.setAttribute('role', 'tab');
      tabButtons.set(key, tab);
      tabs.append(tab);
    }
    void showTab('screens');
  });
}
