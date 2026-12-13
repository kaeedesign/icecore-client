// Zoom, move and draw on a screenshot in the big view, then copy it or save a copy next to the original.
import { ArrowUpRight, Copy, Eraser, Hand, Highlighter, Maximize, Minus, Pencil, Plus, Save, Trash, Undo2, createElement } from 'lucide';
import type { IconNode } from 'lucide';

type Tool = 'move' | 'pen' | 'marker' | 'arrow' | 'eraser';
type Stroke = { tool: Exclude<Tool, 'move'>; color: string; size: number; points: Array<[number, number]> };

const COLORS = ['#ffffff', '#ff4d5e', '#ffcf3d', '#4dff9a', '#5ec8ff', '#b77bff', '#111111'];
const SIZES = [{ label: 'S', value: 4 }, { label: 'M', value: 9 }, { label: 'L', value: 18 }];
const MIN_ZOOM = 1;
const MAX_ZOOM = 8;

export type ScreenshotEditor = {
  /** Starts again for a new picture: no drawing, whole picture in view. */
  reset: () => void;
  /** The picture with the drawing on it, or undefined when nothing is drawn. */
  editedPng: () => Promise<Blob | undefined>;
  hasEdits: () => boolean;
};

function icon(node: IconNode) {
  const svg = createElement(node);
  svg.setAttribute('width', '16');
  svg.setAttribute('height', '16');
  svg.setAttribute('aria-hidden', 'true');
  return svg;
}

function toolButton(node: IconNode, label: string) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'shot-tool';
  button.title = label;
  button.setAttribute('aria-label', label);
  button.append(icon(node));
  return button;
}

/** Wraps the viewer's image in a stage that can be zoomed, moved and drawn on, and adds a tool bar above it. */
export function startScreenshotEditor(image: HTMLImageElement, actions: {
  toast: (text: string) => void;
  save: (png: Blob) => Promise<void>;
}): ScreenshotEditor {
  const stage = document.createElement('div');
  stage.className = 'shot-stage';
  const layer = document.createElement('div');
  layer.className = 'shot-layer';
  const canvas = document.createElement('canvas');
  canvas.className = 'shot-canvas';
  image.replaceWith(stage);
  layer.append(image, canvas);
  stage.append(layer);
  image.draggable = false;

  const bar = document.createElement('div');
  bar.className = 'shot-bar';
  bar.setAttribute('role', 'toolbar');
  bar.setAttribute('aria-label', 'Screenshot tools');
  stage.before(bar);

  let tool: Tool = 'move';
  let color = COLORS[1];
  let size = SIZES[1].value;
  let zoom = 1;
  let panX = 0;
  let panY = 0;
  let strokes: Stroke[] = [];
  let drawing: Stroke | undefined;
  let dragging: { x: number; y: number; panX: number; panY: number } | undefined;

  const tools = new Map<Tool, HTMLButtonElement>();
  const group = (...items: HTMLElement[]) => {
    const box = document.createElement('div');
    box.className = 'shot-group';
    box.append(...items);
    bar.append(box);
    return box;
  };
  for (const [id, node, label] of [
    ['move', Hand, 'Move (zoomed in)'],
    ['pen', Pencil, 'Pen'],
    ['marker', Highlighter, 'Marker'],
    ['arrow', ArrowUpRight, 'Arrow'],
    ['eraser', Eraser, 'Eraser'],
  ] as Array<[Tool, IconNode, string]>) {
    const button = toolButton(node, label);
    button.addEventListener('click', () => setTool(id));
    tools.set(id, button);
  }
  group(...tools.values());

  const swatches = COLORS.map((value) => {
    const swatch = document.createElement('button');
    swatch.type = 'button';
    swatch.className = 'shot-swatch';
    swatch.style.setProperty('--swatch', value);
    swatch.title = 'Colour';
    swatch.setAttribute('aria-label', `Colour ${value}`);
    swatch.addEventListener('click', () => {
      color = value;
      if (tool === 'move' || tool === 'eraser') setTool('pen');
      paintChoices();
    });
    return swatch;
  });
  group(...swatches);

  const sizeButtons = SIZES.map((entry) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'shot-tool shot-size';
    button.textContent = entry.label;
    button.title = `Line ${entry.label}`;
    button.addEventListener('click', () => {
      size = entry.value;
      paintChoices();
    });
    return button;
  });
  group(...sizeButtons);

  const undo = toolButton(Undo2, 'Undo (Ctrl+Z)');
  undo.addEventListener('click', () => {
    strokes.pop();
    redraw();
  });
  const clear = toolButton(Trash, 'Clear drawing');
  clear.addEventListener('click', () => {
    strokes = [];
    redraw();
  });
  group(undo, clear);

  const zoomOut = toolButton(Minus, 'Zoom out');
  const zoomLabel = document.createElement('button');
  zoomLabel.type = 'button';
  zoomLabel.className = 'shot-zoom';
  zoomLabel.title = 'Fit to view';
  const zoomIn = toolButton(Plus, 'Zoom in');
  const fit = toolButton(Maximize, 'Fit to view');
  zoomOut.addEventListener('click', () => zoomAt(zoom / 1.4));
  zoomIn.addEventListener('click', () => zoomAt(zoom * 1.4));
  zoomLabel.addEventListener('click', () => zoomAt(1));
  fit.addEventListener('click', () => zoomAt(1));
  group(zoomOut, zoomLabel, zoomIn, fit);

  const copy = toolButton(Copy, 'Copy picture');
  copy.classList.add('labelled');
  copy.append(' Copy');
  copy.addEventListener('click', async () => {
    try {
      const blob = await render();
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      actions.toast(strokes.length ? 'Copied with your drawing.' : 'Copied.');
    } catch {
      actions.toast('The picture could not be copied.');
    }
  });
  const save = toolButton(Save, 'Save a copy with the drawing');
  save.classList.add('labelled');
  save.append(' Save copy');
  save.addEventListener('click', async () => {
    if (!strokes.length) {
      actions.toast('Draw something first: the copy keeps the original as it is.');
      return;
    }
    save.disabled = true;
    try {
      await actions.save(await render());
    } finally {
      save.disabled = false;
    }
  });
  const end = group(copy, save);
  end.classList.add('end');

  function setTool(next: Tool) {
    tool = next;
    stage.dataset.tool = next;
    paintChoices();
  }

  function paintChoices() {
    for (const [id, button] of tools) button.classList.toggle('active', id === tool);
    swatches.forEach((swatch, index) => swatch.classList.toggle('active', COLORS[index] === color && tool !== 'move' && tool !== 'eraser'));
    sizeButtons.forEach((button, index) => button.classList.toggle('active', SIZES[index].value === size));
    undo.disabled = clear.disabled = strokes.length === 0;
  }

  /** Where the picture is drawn inside the stage at zoom 1 (object-fit: contain). */
  function fitted() {
    const box = stage.getBoundingClientRect();
    const width = image.naturalWidth || 1;
    const height = image.naturalHeight || 1;
    const scale = Math.min(box.width / width, box.height / height);
    return { box, scale, width: width * scale, height: height * scale };
  }

  function clampPan() {
    const { box, width, height } = fitted();
    const spareX = Math.max(0, (width * zoom - box.width) / 2);
    const spareY = Math.max(0, (height * zoom - box.height) / 2);
    panX = Math.max(-spareX, Math.min(spareX, panX));
    panY = Math.max(-spareY, Math.min(spareY, panY));
  }

  function place() {
    clampPan();
    layer.style.transform = `translate(${panX}px, ${panY}px) scale(${zoom})`;
    zoomLabel.textContent = `${Math.round(zoom * 100)}%`;
    zoomOut.disabled = zoom <= MIN_ZOOM;
    zoomIn.disabled = zoom >= MAX_ZOOM;
    stage.classList.toggle('zoomed', zoom > 1);
  }

  /** Zooms keeping the point under the cursor (or the middle) where it is. */
  function zoomAt(next: number, clientX?: number, clientY?: number) {
    const target = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, next));
    const box = stage.getBoundingClientRect();
    const x = (clientX ?? box.left + box.width / 2) - box.left - box.width / 2;
    const y = (clientY ?? box.top + box.height / 2) - box.top - box.height / 2;
    panX = x - (x - panX) * (target / zoom);
    panY = y - (y - panY) * (target / zoom);
    zoom = target;
    if (zoom === 1) panX = panY = 0;
    place();
  }

  /** A point on the stage in picture pixels. */
  function picturePoint(event: PointerEvent): [number, number] {
    const rect = image.getBoundingClientRect();
    const { scale, width, height } = fitted();
    // The image box is object-fit: contain, so the picture sits in its middle.
    const left = rect.left + (rect.width - width * zoom) / 2;
    const top = rect.top + (rect.height - height * zoom) / 2;
    return [(event.clientX - left) / (scale * zoom), (event.clientY - top) / (scale * zoom)];
  }

  function strokeOn(context: CanvasRenderingContext2D, stroke: Stroke) {
    const base = Math.max(image.naturalWidth, image.naturalHeight) / 1400;
    const width = stroke.size * base * (stroke.tool === 'marker' ? 2.6 : 1);
    context.save();
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.lineWidth = stroke.tool === 'eraser' ? width * 2.4 : width;
    context.strokeStyle = stroke.color;
    context.fillStyle = stroke.color;
    context.globalAlpha = stroke.tool === 'marker' ? 0.38 : 1;
    context.globalCompositeOperation = stroke.tool === 'eraser' ? 'destination-out' : 'source-over';
    const points = stroke.points;
    if (stroke.tool === 'arrow') {
      const [from, to] = [points[0], points[points.length - 1]];
      const angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
      const head = Math.max(width * 4, 14 * base);
      context.beginPath();
      context.moveTo(from[0], from[1]);
      context.lineTo(to[0] - Math.cos(angle) * head * 0.6, to[1] - Math.sin(angle) * head * 0.6);
      context.stroke();
      context.beginPath();
      context.moveTo(to[0], to[1]);
      context.lineTo(to[0] - Math.cos(angle - 0.45) * head, to[1] - Math.sin(angle - 0.45) * head);
      context.lineTo(to[0] - Math.cos(angle + 0.45) * head, to[1] - Math.sin(angle + 0.45) * head);
      context.closePath();
      context.fill();
    } else {
      context.beginPath();
      context.moveTo(points[0][0], points[0][1]);
      if (points.length === 1) context.lineTo(points[0][0] + 0.01, points[0][1]);
      for (let index = 1; index < points.length - 1; index++) {
        const [x, y] = points[index];
        const [nextX, nextY] = points[index + 1];
        context.quadraticCurveTo(x, y, (x + nextX) / 2, (y + nextY) / 2);
      }
      if (points.length > 1) context.lineTo(points[points.length - 1][0], points[points.length - 1][1]);
      context.stroke();
    }
    context.restore();
  }

  function redraw() {
    const context = canvas.getContext('2d');
    if (!context) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    for (const stroke of strokes) strokeOn(context, stroke);
    if (drawing) strokeOn(context, drawing);
    paintChoices();
  }

  /** The picture at full size with the drawing on top. */
  async function render() {
    const out = document.createElement('canvas');
    out.width = image.naturalWidth;
    out.height = image.naturalHeight;
    const context = out.getContext('2d');
    if (!context) throw new Error('No canvas.');
    context.drawImage(image, 0, 0);
    context.drawImage(canvas, 0, 0);
    return new Promise<Blob>((resolve, reject) => out.toBlob((blob) => blob ? resolve(blob) : reject(new Error('No picture.')), 'image/png'));
  }

  image.addEventListener('load', () => {
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    redraw();
    place();
  });

  stage.addEventListener('wheel', (event) => {
    if (!image.naturalWidth) return;
    event.preventDefault();
    zoomAt(zoom * Math.exp(-event.deltaY * 0.0015), event.clientX, event.clientY);
  }, { passive: false });

  stage.addEventListener('dblclick', (event) => {
    if (tool !== 'move') return;
    zoomAt(zoom > 1 ? 1 : 2.5, event.clientX, event.clientY);
  });

  stage.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 && event.button !== 1) return;
    if (!image.naturalWidth) return;
    try { stage.setPointerCapture(event.pointerId); } catch { /* Drawing still works inside the stage. */ }
    // The middle button always moves, whatever tool is on.
    if (tool === 'move' || event.button === 1) {
      dragging = { x: event.clientX, y: event.clientY, panX, panY };
      stage.classList.add('dragging');
      return;
    }
    drawing = { tool, color, size, points: [picturePoint(event)] };
    redraw();
  });
  stage.addEventListener('pointermove', (event) => {
    if (dragging) {
      panX = dragging.panX + event.clientX - dragging.x;
      panY = dragging.panY + event.clientY - dragging.y;
      place();
      return;
    }
    if (!drawing) return;
    const point = picturePoint(event);
    if (drawing.tool === 'arrow') drawing.points = [drawing.points[0], point];
    else drawing.points.push(point);
    redraw();
  });
  const finish = () => {
    if (dragging) {
      dragging = undefined;
      stage.classList.remove('dragging');
    }
    if (drawing) {
      strokes.push(drawing);
      drawing = undefined;
      redraw();
    }
  };
  stage.addEventListener('pointerup', finish);
  stage.addEventListener('pointercancel', finish);

  document.addEventListener('keydown', (event) => {
    if (!stage.isConnected || !stage.offsetParent) return;
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      strokes.pop();
      redraw();
    } else if (event.key === '+' || event.key === '=') zoomAt(zoom * 1.4);
    else if (event.key === '-') zoomAt(zoom / 1.4);
    else if (event.key === '0') zoomAt(1);
  });
  new ResizeObserver(() => place()).observe(stage);

  const reset = () => {
    strokes = [];
    drawing = undefined;
    zoom = 1;
    panX = panY = 0;
    setTool('move');
    redraw();
    place();
  };
  reset();

  return {
    reset,
    hasEdits: () => strokes.length > 0,
    editedPng: async () => strokes.length ? render() : undefined,
  };
}
