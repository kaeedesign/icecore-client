// The clip editor: watch a clip with a time line that can be dragged, cut it, give it another shape (9:16 for TikTok,
// Reels and Shorts, 1:1, 16:9), put text on it, change its colors, speed and the volume of each sound track, then save
// it as a new clip, small enough for Discord if wanted, copy it, or post it to Community.
import { Link, AArrowDown, AArrowUp, BringToFront, CopyPlus, Pencil, Trash2, Copy, Crop, Download, FolderOpen, Gauge, MousePointer2, Palette, Pause, Pipette, Play, Plus, Redo2, RotateCcw, Scissors, Send, SquareSplitHorizontal, Trash, Type, Undo2, Volume2, VolumeX, createElement } from 'lucide';
import { openColorPicker } from './color-picker';
import { soundPreview } from './clip-sound-preview';
import type { IconNode } from 'lucide';
import type { ClipDetails, ClipEdit, ClipInfo } from '../shared/types';

export type StudioTools = {
  toast: (text: string) => void;
  /** The gallery changed (a new clip, a new name). */
  changed: () => void;
  /** Posts a clip from Gallery to Community; answers with the post's id. */
  post: (clipId: string, title: string) => Promise<number>;
  openPost: (id: number) => void;
};

type Shape = ClipEdit['shape'];
type TextItem = { text: string; x: number; y: number; size: number; color: string; style: 'outline' | 'box' | 'plain'; font: string };
/** A part of the clip between two razor cuts; parts turned off are left out of the new clip. */
type Segment = { start: number; end: number; on: boolean };
type State = Omit<ClipEdit, 'overlay' | 'name' | 'pieces'> & { texts: TextItem[]; segments: Segment[] };

const icon = (node: IconNode, size = 16) => createElement(node, { width: size, height: size, 'aria-hidden': 'true' });
const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') => {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
};
function button(label: string, className: string, action: () => void, node?: IconNode) {
  const element = make('button', className);
  element.type = 'button';
  if (node) element.append(icon(node));
  if (label) element.append(make('span', '', label));
  element.addEventListener('click', action);
  return element;
}
const time = (seconds: number) => {
  const whole = Math.max(0, seconds);
  return `${Math.floor(whole / 60)}:${String(Math.floor(whole % 60)).padStart(2, '0')}.${Math.floor((whole % 1) * 10)}`;
};
const errorText = (error: unknown) => (error instanceof Error ? error.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : 'Something went wrong.');

const SHAPES: Array<{ id: Shape; label: string; hint: string }> = [
  { id: 'original', label: 'Original', hint: 'As recorded' },
  { id: 'vertical', label: '9:16', hint: 'TikTok, Reels, Shorts' },
  { id: 'square', label: '1:1', hint: 'Square' },
  { id: 'wide', label: '16:9', hint: 'YouTube' },
];
const TEXT_COLORS = ['#ffffff', '#ffe14d', '#ff4d6d', '#4dd9ff', '#7dff8a', '#111111'];
const TRACK_NAMES: Record<string, string> = { mix: 'Mix (everything)', game: 'Game', microphone: 'Microphone', discord: 'Discord & voice', music: 'Music', browser: 'Browser' };
const LOOKS: Array<{ label: string; brightness: number; contrast: number; saturation: number }> = [
  { label: 'None', brightness: 0, contrast: 1, saturation: 1 },
  { label: 'Vivid', brightness: 0.02, contrast: 1.12, saturation: 1.45 },
  { label: 'Cinematic', brightness: -0.03, contrast: 1.18, saturation: 0.85 },
  { label: 'Bright', brightness: 0.08, contrast: 1.05, saturation: 1.1 },
  { label: 'Black & white', brightness: 0, contrast: 1.15, saturation: 0 },
];

/** The new clip's size for a shape (the same rule as the launcher's main side). */
function outputSize(state: State, details: ClipDetails) {
  const even = (value: number) => Math.max(2, Math.round(value / 2) * 2);
  const lines = state.height > 0 ? Math.min(state.height, details.height) : details.height;
  if (state.shape === 'vertical') return { width: even(lines * 9 / 16), height: even(lines) };
  if (state.shape === 'square') return { width: even(lines), height: even(lines) };
  if (state.shape === 'wide') return { width: even(lines * 16 / 9), height: even(lines) };
  return { width: even(details.width * lines / details.height), height: even(lines) };
}

const FONTS: Array<{ id: string; label: string; family: string; weight: number }> = [
  { id: 'impact', label: 'Arial Black', family: '"Arial Black", "Segoe UI Black", sans-serif', weight: 900 },
  { id: 'meme', label: 'Impact', family: 'Impact, "Arial Black", sans-serif', weight: 400 },
  { id: 'grotesk', label: 'Space Grotesk', family: '"Space Grotesk", "Segoe UI", sans-serif', weight: 700 },
  { id: 'dm', label: 'DM Sans', family: '"DM Sans", "Segoe UI", sans-serif', weight: 800 },
  { id: 'minecraft', label: 'Minecraft', family: 'Minecraft, monospace', weight: 400 },
  { id: 'pixel', label: 'Pixel', family: '"Press Start 2P", monospace', weight: 400 },
  { id: 'segoe', label: 'Segoe UI', family: '"Segoe UI", sans-serif', weight: 700 },
  { id: 'comic', label: 'Comic Sans', family: '"Comic Sans MS", "Comic Neue", cursive', weight: 700 },
  { id: 'serif', label: 'Georgia', family: 'Georgia, "Times New Roman", serif', weight: 700 },
  { id: 'mono', label: 'Consolas', family: 'Consolas, monospace', weight: 700 },
];
const fontOf = (id: string) => FONTS.find((font) => font.id === id) ?? FONTS[0];
/** Loads a text's font before drawing, so the first frame does not use a stand-in. */
const loadFont = (id: string) => { const font = fontOf(id); return document.fonts.load(`${font.weight} 40px ${font.family}`).catch(() => []); };
/** Black or white, whichever reads better against a color. */
const contrastOf = (hex: string) => {
  const value = parseInt(hex.replace('#', '').slice(0, 6).padEnd(6, '0'), 16);
  const light = 0.2126 * ((value >> 16) & 255) + 0.7152 * ((value >> 8) & 255) + 0.0722 * (value & 255);
  return light > 140 ? '#000000' : '#ffffff';
};
/** Draws one text the same way on the preview's canvas and on the picture put over the new clip. */
function drawText(context: CanvasRenderingContext2D, item: TextItem, width: number, height: number) {
  const size = Math.max(8, item.size * height);
  const font = fontOf(item.font);
  context.font = `${font.weight} ${size}px ${font.family}`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  const lines = item.text.split('\n');
  const step = size * 1.18;
  const x = item.x * width;
  const top = item.y * height - (step * (lines.length - 1)) / 2;
  // Box: one background joined under every line, drawn before any text, so lines never cover each other and a
  // see-through box is not darker where two lines meet.
  if (item.style === 'box') {
    const padX = size * 0.35;
    const padY = size * 0.2;
    const r = size * 0.25;
    context.beginPath();
    lines.forEach((line, index) => {
      if (!line.trim()) return;
      const w = context.measureText(line).width + padX * 2;
      // Each box reaches the next line's box, so they always join.
      const h = Math.max(size + padY * 2, step + 1);
      context.roundRect(x - w / 2, top + index * step - h / 2, w, h, r);
    });
    context.fillStyle = contrastOf(item.color) === '#000000' ? '#000000cc' : '#ffffffee';
    context.fill('nonzero');
  }
  lines.forEach((line, index) => {
    const y = top + index * step;
    if (item.style === 'outline') {
      context.lineJoin = 'round';
      context.lineWidth = size * 0.16;
      context.strokeStyle = contrastOf(item.color);
      context.strokeText(line, x, y);
    }
    if (item.style === 'plain') { context.shadowColor = '#000000aa'; context.shadowBlur = size * 0.15; }
    context.fillStyle = item.color;
    context.fillText(line, x, y);
    context.shadowBlur = 0;
  });
}

async function overlayPng(state: State, details: ClipDetails) {
  const texts = state.texts.filter((item) => item.text.trim());
  if (!texts.length) return undefined;
  await Promise.all(texts.map((item) => loadFont(item.font)));
  const { width, height } = outputSize(state, details);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d')!;
  for (const item of texts) drawText(context, item, width, height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  return blob ? new Uint8Array(await blob.arrayBuffer()) : undefined;
}

/** The parts that stay in the new clip, inside the start and end handles. */
function keptPieces(state: State) {
  return state.segments
    .filter((segment) => segment.on)
    .map((segment) => ({ start: Math.max(segment.start, state.start), end: Math.min(segment.end, state.end) }))
    .filter((piece) => piece.end - piece.start >= 0.1);
}
const keptLength = (state: State) => keptPieces(state).reduce((sum, piece) => sum + piece.end - piece.start, 0);

/** Whether anything would change: otherwise the clip itself is used. */
function edited(state: State, details: ClipDetails) {
  return state.segments.some((segment) => !segment.on) || state.start > 0.05 || state.end < details.duration - 0.05 || state.shape !== 'original' || state.texts.some((item) => item.text.trim())
    || state.brightness !== 0 || state.contrast !== 1 || state.saturation !== 1 || state.speed !== 1 || state.height > 0 || state.megabytes > 0
    || Object.values(state.volumes).some((value) => Math.abs(value - 1) > 0.01);
}

export async function openClipStudio(clip: ClipInfo, tools: StudioTools) {
  let details: ClipDetails;
  try {
    details = await window.launcher.clipDetails(clip.id);
  } catch (error) {
    tools.toast(errorText(error));
    return;
  }
  if (!details.duration || !details.width) { tools.toast('This clip could not be read.'); return; }
  let current = clip;
  const state: State = {
    start: 0, end: details.duration, shape: 'original', fit: 'crop', focus: 0.5, brightness: 0, contrast: 1, saturation: 1, speed: 1,
    volumes: Object.fromEntries(details.tracks.map((name) => [name, 1])), texts: [], height: 0, megabytes: 0,
    segments: [{ start: 0, end: details.duration, on: true }],
  };
  let selected = -1;
  const recentColors = (): string[] => { try { const list = JSON.parse(localStorage.getItem('clipTextColors') ?? '[]'); return Array.isArray(list) ? list.filter((item) => typeof item === 'string').slice(0, 6) : []; } catch { return []; } };
  const rememberColor = (color: string) => localStorage.setItem('clipTextColors', JSON.stringify([color, ...recentColors().filter((item) => item !== color)].slice(0, 6)));

  const backdrop = make('div', 'modal-backdrop open clip-viewer-backdrop');
  const box = make('section', 'modal clip-studio');
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', `Edit ${clip.name}`);
  const top = make('div', 'modal-top');
  const title = make('h2', 'clip-studio-title', clip.name);
  title.title = 'Click to rename';
  const close = button('', 'modal-close', () => shut());
  close.textContent = '×';
  close.setAttribute('aria-label', 'Close');
  top.append(title, close);

  // ---- The picture ----
  const stage = make('div', 'clip-stage');
  const backVideo = make('video', 'clip-stage-back');
  const video = make('video', 'clip-stage-video');
  for (const item of [video, backVideo]) { item.src = clip.url; item.preload = 'auto'; item.playsInline = true; }
  backVideo.muted = true;
  // Separate tracks with their own volumes, heard while editing (the video's own sound is the mix).
  const sound = soundPreview(video, () => current.id, () => state.volumes, () => state.speed);
  let trackList: Array<{ name: string; silent: boolean }> | undefined;
  void sound.tracks().then((tracks) => { trackList = tracks; try { if (backdrop.isConnected && sections[shown][2] === soundPanel) paintPanel(); } catch { /* the studio is still being built */ } });
  const texts = make('div', 'clip-stage-texts');
  const textCanvas = make('canvas', 'clip-stage-canvas');
  // Lines that show up while a text is dragged onto the middle of the picture.
  const guideX = make('i', 'clip-guide clip-guide-x');
  const guideY = make('i', 'clip-guide clip-guide-y');
  stage.append(backVideo, video, textCanvas, texts, guideX, guideY);
  const stageWrap = make('div', 'clip-stage-wrap');
  stageWrap.append(stage);

  const playButton = button('', 'clip-play', () => toggle(), Play);
  playButton.setAttribute('aria-label', 'Play');
  const clock = make('span', 'clip-clock');
  const lengthLabel = make('span', 'clip-length');
  const controls = make('div', 'clip-controls');
  controls.append(playButton, clock, lengthLabel);

  const timeline = make('div', 'clip-timeline');
  timeline.setAttribute('role', 'slider');
  timeline.setAttribute('aria-label', 'Time line');
  timeline.tabIndex = 0;
  const strip = make('div', 'clip-strip');
  const shadeLeft = make('div', 'clip-shade');
  const shadeRight = make('div', 'clip-shade');
  const kept = make('div', 'clip-kept');
  const startHandle = make('div', 'clip-handle start');
  const endHandle = make('div', 'clip-handle end');
  const head = make('div', 'clip-head');
  const segLayer = make('div', 'clip-segments');
  startHandle.title = 'Drag to choose where the clip starts';
  endHandle.title = 'Drag to choose where the clip ends';
  timeline.append(strip, segLayer, shadeLeft, shadeRight, kept, startHandle, endHandle, head);

  const left = make('div', 'clip-studio-main');
  const razorLine = make('div', 'clip-razor-line');
  timeline.append(razorLine);
  timeline.addEventListener('pointermove', (event) => {
    if (!timeline.classList.contains('razor')) return;
    const rect = timeline.getBoundingClientRect();
    razorLine.style.left = `${event.clientX - rect.left}px`;
  });

  // ---- The panel ----
  const panel = make('aside', 'clip-panel');
  const tabs = make('div', 'clip-tabs');
  tabs.setAttribute('role', 'tablist');
  const body = make('div', 'clip-panel-body');
  const sections: Array<[string, IconNode, () => HTMLElement]> = [
    ['Cut', Scissors, cutPanel], ['Format', Crop, formatPanel], ['Text', Type, textPanel],
    ['Look', Palette, lookPanel], ['Sound', Volume2, soundPanel], ['Save & share', Send, sharePanel],
  ];
  let shown = 0;
  sections.forEach(([label, node], index) => {
    const tab = button(label, 'clip-tab', () => { shown = index; paintPanel(); }, node);
    tab.setAttribute('role', 'tab');
    tabs.append(tab);
  });
  panel.append(tabs, body);

  const layout = make('div', 'clip-studio-body');
  layout.append(left, panel);
  box.append(top, layout);
  backdrop.append(box);
  document.body.append(backdrop);

  // ---- Playing and the time line ----
  let frame = 0;
  const playing = () => !video.paused && !video.ended;
  function syncBack() {
    if (state.fit !== 'blur' || state.shape === 'original') return;
    if (Math.abs(backVideo.currentTime - video.currentTime) > 0.25) backVideo.currentTime = video.currentTime;
    if (playing() && backVideo.paused) void backVideo.play().catch(() => undefined);
    if (!playing() && !backVideo.paused) backVideo.pause();
  }
  /** Where playing goes on from a moment: the same moment, the next kept part, or the first one again. */
  function nextKept(at: number) {
    const pieces = keptPieces(state);
    if (!pieces.length) return state.start;
    if (pieces.some((piece) => at >= piece.start - 0.01 && at < piece.end - 0.02)) return at;
    return (pieces.find((piece) => piece.start > at) ?? pieces[0]).start;
  }
  function tick() {
    sound.check();
    const goTo = nextKept(video.currentTime);
    if (Math.abs(goTo - video.currentTime) > 0.03) video.currentTime = goTo;
    paintTime();
    syncBack();
    if (playing()) frame = requestAnimationFrame(tick);
  }
  function toggle() {
    if (playing()) { video.pause(); return; }
    const goTo = nextKept(video.currentTime);
    if (goTo !== video.currentTime) video.currentTime = goTo;
    void video.play().catch(() => undefined);
  }
  video.addEventListener('play', () => { playButton.replaceChildren(icon(Pause)); playButton.setAttribute('aria-label', 'Pause'); cancelAnimationFrame(frame); frame = requestAnimationFrame(tick); });
  video.addEventListener('pause', () => { playButton.replaceChildren(icon(Play)); playButton.setAttribute('aria-label', 'Play'); paintTime(); syncBack(); });
  video.addEventListener('seeked', () => { paintTime(); syncBack(); });
  video.addEventListener('click', () => toggle());

  const percent = (seconds: number) => `${(seconds / details.duration) * 100}%`;
  function paintTime() {
    head.style.left = percent(video.currentTime);
    const before = keptPieces(state).reduce((sum, piece) => sum + Math.max(0, Math.min(video.currentTime, piece.end) - piece.start), 0);
    clock.textContent = `${time(before / state.speed)} / ${time(keptLength(state) / state.speed)}`;
    timeline.setAttribute('aria-valuenow', String(Math.round(video.currentTime)));
  }
  function paintTrim() {
    shadeLeft.style.left = '0';
    shadeLeft.style.width = percent(state.start);
    shadeRight.style.left = percent(state.end);
    shadeRight.style.right = '0';
    kept.style.left = percent(state.start);
    kept.style.width = percent(state.end - state.start);
    startHandle.style.left = percent(state.start);
    endHandle.style.left = percent(state.end);
    lengthLabel.textContent = `Clip length ${time(keptLength(state) / state.speed)}`;
    paintSegments();
    paintTime();
  }
  function paintSegments() {
    paintToolbar();
    const many = state.segments.length > 1;
    segLayer.replaceChildren();
    if (!many) return;
    state.segments.forEach((segment, index) => {
      const part = make('div', `clip-seg${segment.on ? '' : ' off'}${index === selected ? ' selected' : ''}`);
      part.dataset.seg = String(index);
      part.style.left = percent(segment.start);
      part.style.width = percent(segment.end - segment.start);
      part.title = segment.on ? 'Click to choose this part (Delete removes it)' : 'Removed part: click it and press Delete to bring it back';
      segLayer.append(part);
      if (index > 0) {
        const edge = make('div', 'clip-split');
        edge.dataset.split = String(index);
        edge.style.left = percent(segment.start);
        edge.title = 'Drag to move this cut';
        segLayer.append(edge);
      }
    });
  }
  /** Cuts the part under the play head in two, like the razor in an editor. */
  function splitHere() { splitAt(video.currentTime); }
  function splitAt(at: number) {
    const index = state.segments.findIndex((segment) => at > segment.start + 0.15 && at < segment.end - 0.15);
    if (index < 0) { tools.toast('Too close to a cut or an end: move a little and cut again.'); return; }
    const segment = state.segments[index];
    state.segments.splice(index, 1, { ...segment, end: at }, { start: at, end: segment.end, on: segment.on });
    selected = index + 1;
    paintTrim();
    if (shown === 0) paintPanel();
    remember();
  }
  function toggleSelected() {
    const segment = state.segments[selected];
    if (!segment) { tools.toast('Click a part on the time line first.'); return; }
    if (segment.on && state.segments.filter((item) => item.on).length < 2) { tools.toast('At least one part has to stay.'); return; }
    segment.on = !segment.on;
    paintTrim();
    if (shown === 0) paintPanel();
    remember();
  }
  function joinAll() {
    state.segments = [{ start: 0, end: details.duration, on: true }];
    selected = -1;
    paintTrim();
    if (shown === 0) paintPanel();
    remember();
  }

  // ---- Undo and redo: a copy of the edit after every change ----
  const history: string[] = [];
  let historyAt = -1;
  function remember() {
    const now = JSON.stringify(state);
    if (history[historyAt] === now) return;
    history.splice(historyAt + 1);
    history.push(now);
    if (history.length > 150) history.shift();
    historyAt = history.length - 1;
    paintToolbar();
  }
  let rememberLater: ReturnType<typeof setTimeout> | undefined;
  const rememberSoon = (wait = 0) => { clearTimeout(rememberLater); rememberLater = setTimeout(remember, wait); };
  function goBack(step: number) {
    const next = historyAt + step;
    if (next < 0 || next >= history.length) { tools.toast(step < 0 ? 'Nothing to undo.' : 'Nothing to redo.'); return; }
    historyAt = next;
    Object.assign(state, JSON.parse(history[historyAt]) as State);
    if (selected >= state.segments.length) selected = -1;
    paintTrim();
    paintStage();
    paintPanel();
    paintToolbar();
  }

  // ---- The tools above the time line, like an editor's ----
  let tool: 'select' | 'razor' = 'select';
  function toolButton(label: string, key: string, node: IconNode, hint: string, action: () => void) {
    const element = button('', 'clip-tool', action, node);
    element.append(make('span', '', label), make('kbd', '', key));
    element.title = `${hint} (${key})`;
    element.setAttribute('aria-label', `${label} (${key})`);
    return element;
  }
  const selectTool = toolButton('Select', 'V', MousePointer2, 'Click parts to choose them, drag cuts and handles', () => useTool('select'));
  const razorTool = toolButton('Razor', 'C', Scissors, 'Click the time line where the clip should be cut', () => useTool('razor'));
  const cutButton = toolButton('Cut at play head', 'S', SquareSplitHorizontal, 'Cut the clip where the play head is', () => splitHere());
  const removeButton = toolButton('Remove part', 'Del', Trash, 'Leave the chosen part out of the clip, or bring it back', () => toggleSelected());
  const undoButton = toolButton('Undo', 'Ctrl+Z', Undo2, 'Undo the last change', () => goBack(-1));
  const redoButton = toolButton('Redo', 'Ctrl+Y', Redo2, 'Redo what was undone', () => goBack(1));
  const toolHint = make('span', 'clip-tool-hint');
  const toolbar = make('div', 'clip-toolbar');
  toolbar.setAttribute('role', 'toolbar');
  toolbar.setAttribute('aria-label', 'Editing tools');
  const toolGroup = make('div', 'clip-tool-group');
  toolGroup.append(selectTool, razorTool);
  const editGroup = make('div', 'clip-tool-group');
  editGroup.append(cutButton, removeButton);
  const historyGroup = make('div', 'clip-tool-group');
  historyGroup.append(undoButton, redoButton);
  toolbar.append(toolGroup, editGroup, historyGroup, toolHint);
  left.append(stageWrap, controls, toolbar, timeline);
  function useTool(next: typeof tool) {
    tool = next;
    paintToolbar();
  }
  function paintToolbar() {
    selectTool.classList.toggle('active', tool === 'select');
    razorTool.classList.toggle('active', tool === 'razor');
    selectTool.setAttribute('aria-pressed', String(tool === 'select'));
    razorTool.setAttribute('aria-pressed', String(tool === 'razor'));
    timeline.classList.toggle('razor', tool === 'razor');
    const piece = state.segments[selected];
    removeButton.querySelector('span')!.textContent = piece && !piece.on ? 'Bring back' : 'Remove part';
    removeButton.disabled = !piece;
    undoButton.disabled = historyAt <= 0;
    redoButton.disabled = historyAt >= history.length - 1;
    toolHint.textContent = tool === 'razor' ? 'Click the time line to cut there · V or Esc to stop' : piece ? (piece.on ? 'Part chosen: Delete removes it' : 'Removed part chosen: Delete brings it back') : 'Click a part of the time line to choose it';
  }
  const secondsAt = (event: PointerEvent) => {
    const rect = timeline.getBoundingClientRect();
    return Math.min(details.duration, Math.max(0, ((event.clientX - rect.left) / rect.width) * details.duration));
  };
  timeline.addEventListener('pointerdown', (event) => {
    const target = event.target as HTMLElement;
    const split = target.dataset.split ? Number(target.dataset.split) : -1;
    const handle = target === startHandle ? 'start' : target === endHandle ? 'end' : split > 0 ? 'split' : 'head';
    // The razor cuts where it is clicked.
    if (tool === 'razor' && handle === 'head') { event.preventDefault(); splitAt(secondsAt(event)); return; }
    if (target.dataset.seg) { selected = Number(target.dataset.seg); paintSegments(); paintToolbar(); if (shown === 0) paintPanel(); }
    timeline.setPointerCapture(event.pointerId);
    const wasPlaying = playing();
    if (handle === 'head') video.pause();
    const move = (next: PointerEvent) => {
      const at = secondsAt(next);
      if (handle === 'start') { state.start = Math.min(at, state.end - 0.5); video.currentTime = state.start; paintTrim(); }
      else if (handle === 'end') { state.end = Math.max(at, state.start + 0.5); video.currentTime = Math.max(state.start, state.end - 0.05); paintTrim(); }
      else if (handle === 'split') {
        const before = state.segments[split - 1];
        const after = state.segments[split];
        const place = Math.min(after.end - 0.2, Math.max(before.start + 0.2, at));
        before.end = place;
        after.start = place;
        video.currentTime = place;
        paintTrim();
      } else { video.currentTime = at; paintTime(); }
    };
    move(event);
    const up = () => {
      timeline.removeEventListener('pointermove', move);
      timeline.removeEventListener('pointerup', up);
      timeline.removeEventListener('pointercancel', up);
      if (handle === 'head' && wasPlaying) void video.play().catch(() => undefined);
    };
    timeline.addEventListener('pointermove', move);
    timeline.addEventListener('pointerup', up);
    timeline.addEventListener('pointercancel', up);
  });

  // A strip of small pictures along the time line, taken from a second copy of the clip.
  void (async () => {
    const pictures = 12;
    const copy = make('video');
    // Read into a canvas: the clip's address is another origin, allowed by its header.
    copy.crossOrigin = 'anonymous';
    copy.src = clip.url;
    copy.muted = true;
    copy.preload = 'auto';
    await new Promise((resolve) => { copy.addEventListener('loadeddata', resolve, { once: true }); copy.addEventListener('error', resolve, { once: true }); });
    const canvas = make('canvas');
    canvas.height = 54;
    canvas.width = Math.round(54 * details.width / details.height);
    const context = canvas.getContext('2d');
    for (let index = 0; index < pictures && context && backdrop.isConnected; index++) {
      copy.currentTime = Math.min(details.duration - 0.1, (index + 0.5) * details.duration / pictures);
      await new Promise((resolve) => { copy.addEventListener('seeked', resolve, { once: true }); setTimeout(resolve, 1500); });
      context.drawImage(copy, 0, 0, canvas.width, canvas.height);
      const picture = make('img');
      picture.src = canvas.toDataURL('image/jpeg', 0.6);
      picture.alt = '';
      strip.append(picture);
    }
    copy.removeAttribute('src');
    copy.load();
  })();

  // ---- The picture's shape, look and text on the preview ----
  function paintStage() {
    const size = outputSize({ ...state, height: 0 }, details);
    stage.style.aspectRatio = `${size.width} / ${size.height}`;
    const blur = state.shape !== 'original' && state.fit === 'blur';
    stage.classList.toggle('blur', blur);
    backVideo.hidden = !blur;
    video.style.objectFit = state.shape === 'original' ? 'contain' : blur ? 'contain' : 'cover';
    video.style.objectPosition = `${state.focus * 100}% 50%`;
    const look = `brightness(${(1 + state.brightness * 1.6).toFixed(3)}) contrast(${state.contrast.toFixed(3)}) saturate(${state.saturation.toFixed(3)})`;
    video.style.filter = look;
    backVideo.style.filter = `${look} blur(18px)`;
    video.playbackRate = state.speed;
    backVideo.playbackRate = state.speed;
    sound.refresh();
    paintTexts();
    syncBack();
  }
  /** Draws the texts on the preview; cheap enough for every frame of a drag. */
  function drawTexts() {
    const rect = stage.getBoundingClientRect();
    const scale = window.devicePixelRatio || 1;
    const width = Math.max(1, Math.round(rect.width * scale));
    const height = Math.max(1, Math.round(rect.height * scale));
    if (textCanvas.width !== width || textCanvas.height !== height) { textCanvas.width = width; textCanvas.height = height; }
    const context = textCanvas.getContext('2d');
    if (!context) return;
    context.clearRect(0, 0, width, height);
    for (const item of state.texts) if (item.text.trim()) drawText(context, item, width, height);
  }
  let dragging = false;
  function placeHandle(handle: HTMLElement, item: TextItem) {
    handle.style.left = `${item.x * 100}%`;
    handle.style.top = `${item.y * 100}%`;
    handle.style.width = `${Math.max(12, Math.min(90, item.text.length * item.size * 60))}%`;
    handle.style.height = `${item.size * 100 * 1.4 * Math.max(1, item.text.split('\n').length)}%`;
  }
  // ---- The chosen text: a small bar of icons over it (edit, color, size, style, copy, to the front, delete) ----
  let chosenText = -1;
  let editing: HTMLTextAreaElement | undefined;
  let finishEditing = () => undefined as void;
  const textBar = make('div', 'clip-text-bar');
  textBar.setAttribute('role', 'toolbar');
  textBar.setAttribute('aria-label', 'Text tools');
  textBar.hidden = true;
  textBar.addEventListener('pointerdown', (event) => event.stopPropagation());
  stage.append(textBar);
  const chosen = () => state.texts[chosenText];
  function barButton(label: string, node: IconNode, action: () => void, className = '') {
    const element = button('', `clip-text-bar-button ${className}`.trim(), () => { action(); remember(); }, node);
    element.title = label;
    element.setAttribute('aria-label', label);
    return element;
  }
  const STYLES: TextItem['style'][] = ['outline', 'box', 'plain'];
  const STYLE_NAMES: Record<TextItem['style'], string> = { outline: 'Outline', box: 'Box', plain: 'Shadow' };
  const colorDot = make('i', 'clip-text-bar-dot');
  const colorButton = barButton('Color', Palette, () => {
    const item = chosen();
    if (!item) return;
    openColorPicker(colorButton, item.color, (color) => { item.color = color; colorDot.style.background = color; drawTexts(); }, (color) => { item.color = color; rememberColor(color); paintTexts(); if (shown === 2) paintPanel(); remember(); });
  });
  colorButton.append(colorDot);
  const styleButton = barButton('Style: outline, box or shadow', Type, () => {
    const item = chosen();
    if (!item) return;
    item.style = STYLES[(STYLES.indexOf(item.style) + 1) % STYLES.length];
    paintTexts();
    if (shown === 2) paintPanel();
    tools.toast(`Text style: ${STYLE_NAMES[item.style]}`);
  });
  const resizeText = (factor: number) => {
    const item = chosen();
    if (!item) return;
    item.size = Math.min(0.2, Math.max(0.025, item.size * factor));
    paintTexts();
    if (shown === 2) paintPanel();
  };
  textBar.append(
    barButton('Edit text (double-click)', Pencil, () => editText()),
    colorButton,
    barButton('Smaller', AArrowDown, () => resizeText(1 / 1.15)),
    barButton('Bigger', AArrowUp, () => resizeText(1.15)),
    styleButton,
    barButton('Duplicate (Ctrl+D)', CopyPlus, () => duplicateText()),
    barButton('Bring to front', BringToFront, () => {
      const item = chosen();
      if (!item) return;
      state.texts.splice(chosenText, 1);
      state.texts.push(item);
      paintTexts();
      chooseText(state.texts.length - 1);
    }),
    barButton('Delete text (Delete)', Trash2, () => deleteText(), 'danger'),
  );
  function chooseText(index: number) {
    if (editing && index !== chosenText) finishEditing();
    chosenText = index;
    // Only the marks change: the handles stay, so a drag can start on the same click.
    [...texts.children].forEach((handle, at) => handle.classList.toggle('selected', at === index));
    placeTextBar();
    if (shown === 2) paintPanel();
  }
  function deleteText() {
    if (!chosen()) return;
    state.texts.splice(chosenText, 1);
    chosenText = -1;
    paintTexts();
    if (shown === 2) paintPanel();
    remember();
  }
  function duplicateText() {
    const item = chosen();
    if (!item) return;
    state.texts.push({ ...item, x: Math.min(0.95, item.x + 0.04), y: Math.min(0.95, item.y + 0.05) });
    paintTexts();
    chooseText(state.texts.length - 1);
    remember();
  }
  /** Writing straight on the picture: a box over the text, the picture changes while typing. */
  function editText() {
    const item = chosen();
    const handle = texts.children[chosenText] as HTMLElement | undefined;
    if (!item || !handle || editing) return;
    const field = make('textarea', 'clip-text-editor');
    field.value = item.text;
    field.maxLength = 200;
    field.rows = Math.max(1, item.text.split('\n').length);
    field.style.left = handle.style.left;
    field.style.top = handle.style.top;
    const stageHeight = stage.getBoundingClientRect().height;
    field.style.fontSize = `${Math.max(12, Math.min(40, item.size * stageHeight * 0.7))}px`;
    field.style.fontFamily = fontOf(item.font).family;
    editing = field;
    textBar.hidden = true;
    stage.append(field);
    field.focus();
    field.select();
    field.addEventListener('pointerdown', (event) => event.stopPropagation());
    field.addEventListener('input', () => { item.text = field.value; field.rows = Math.max(1, field.value.split('\n').length); drawTexts(); });
    field.addEventListener('keydown', (event) => {
      event.stopPropagation();
      if ((event.key === 'Enter' && !event.shiftKey) || event.key === 'Escape') { event.preventDefault(); finishEditing(); }
    });
    let finished = false;
    finishEditing = () => {
      if (finished) return;
      finished = true;
      finishEditing = () => undefined;
      field.remove();
      editing = undefined;
      if (!item.text.trim()) { const at = state.texts.indexOf(item); if (at >= 0) state.texts.splice(at, 1); chosenText = -1; }
      paintTexts();
      if (shown === 2) paintPanel();
      remember();
    };
    field.addEventListener('blur', () => finishEditing());
  }
  function placeTextBar() {
    const item = chosen();
    const handle = texts.children[chosenText] as HTMLElement | undefined;
    if (!item || !handle || editing) { textBar.hidden = true; return; }
    textBar.hidden = false;
    colorDot.style.background = item.color;
    const area = stage.getBoundingClientRect();
    const spot = handle.getBoundingClientRect();
    const barWidth = textBar.offsetWidth;
    const barHeight = textBar.offsetHeight;
    const left = Math.min(area.width - barWidth - 6, Math.max(6, spot.left - area.left + spot.width / 2 - barWidth / 2));
    const above = spot.top - area.top - barHeight - 8;
    const top = above >= 6 ? above : Math.min(area.height - barHeight - 6, spot.bottom - area.top + 8);
    textBar.style.left = `${left}px`;
    textBar.style.top = `${top}px`;
  }
  // A click on the picture outside the texts lets go of the chosen one.
  stage.addEventListener('pointerdown', (event) => {
    const target = event.target as HTMLElement;
    if (editing && !target.closest('.clip-text-editor')) finishEditing();
    if (chosenText >= 0 && !target.closest('.clip-text-handle, .clip-text-bar, .clip-text-editor')) chooseText(-1);
  }, true);

  function paintTexts() {
    drawTexts();
    if (chosenText >= state.texts.length) chosenText = -1;
    // While a text is dragged its handle stays the same element, so the pointer is not lost.
    if (dragging) { placeTextBar(); return; }
    texts.replaceChildren(...state.texts.map((item, index) => {
      const handle = make('div', `clip-text-handle${index === chosenText ? ' selected' : ''}`);
      placeHandle(handle, item);
      handle.title = 'Click to choose, drag to move, double-click to edit';
      handle.addEventListener('dblclick', (event) => { event.stopPropagation(); chooseText(state.texts.indexOf(item)); editText(); });
      handle.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (state.texts.indexOf(item) !== chosenText) chooseText(state.texts.indexOf(item));
        handle.setPointerCapture(event.pointerId);
        dragging = true;
        handle.classList.add('dragging');
        // Where in the text it was grabbed: the text moves with the pointer instead of jumping to it.
        const box = stage.getBoundingClientRect();
        const grabX = (event.clientX - box.left) / box.width - item.x;
        const grabY = (event.clientY - box.top) / box.height - item.y;
        let queued = 0;
        const move = (next: PointerEvent) => {
          const now = stage.getBoundingClientRect();
          item.x = Math.min(0.98, Math.max(0.02, (next.clientX - now.left) / now.width - grabX));
          item.y = Math.min(0.98, Math.max(0.02, (next.clientY - now.top) / now.height - grabY));
          // Sticks to the middle when it gets close (about 8 px), and the guide line shows it.
          const centerX = Math.abs(item.x - 0.5) * now.width < 8, centerY = Math.abs(item.y - 0.5) * now.height < 8;
          if (centerX) item.x = 0.5;
          if (centerY) item.y = 0.5;
          guideX.classList.toggle('show', centerX);
          guideY.classList.toggle('show', centerY);
          placeHandle(handle, item);
          if (!queued) queued = requestAnimationFrame(() => { queued = 0; drawTexts(); placeTextBar(); });
        };
        const up = () => {
          handle.removeEventListener('pointermove', move);
          handle.removeEventListener('pointerup', up);
          handle.removeEventListener('pointercancel', up);
          handle.classList.remove('dragging');
          guideX.classList.remove('show');
          guideY.classList.remove('show');
          dragging = false;
          drawTexts();
          remember();
        };
        handle.addEventListener('pointermove', move);
        handle.addEventListener('pointerup', up);
        handle.addEventListener('pointercancel', up);
      });
      return handle;
    }));
    placeTextBar();
  }
  const resize = new ResizeObserver(() => paintTexts());
  resize.observe(stage);

  // ---- Panels ----
  /** A slider; with `middle` it shows a mark where the middle (or the normal value) is, sticks to it when you get
   * close, and lights up while it is exactly there. */
  function slider(label: string, value: number, min: number, max: number, step: number, change: (value: number) => void, shown = (v: number) => v.toFixed(2), middle?: number) {
    const row = make('label', 'clip-slider');
    const name = make('span', '', label);
    const out = make('output', '', shown(value));
    const input = make('input');
    input.type = 'range';
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(value);
    const track = make('span', 'clip-range');
    track.append(input);
    const mark = () => row.classList.toggle('at-middle', middle !== undefined && Math.abs(Number(input.value) - middle) < step / 2);
    if (middle !== undefined) {
      const tick = make('i', 'clip-range-middle');
      // The thumb (18 px) travels 18 px less than the track is wide.
      tick.style.left = `calc(9px + (100% - 18px) * ${(middle - min) / (max - min)})`;
      track.append(tick);
    }
    input.addEventListener('input', () => {
      if (middle !== undefined && Math.abs(Number(input.value) - middle) < (max - min) * .035) input.value = String(middle);
      out.textContent = shown(Number(input.value));
      mark();
      change(Number(input.value));
    });
    mark();
    row.append(name, out, track);
    return row;
  }
  function choice<T extends string | number>(options: Array<{ id: T; label: string; hint?: string }>, value: () => T, change: (value: T) => void) {
    const row = make('div', 'clip-choices');
    const paint = () => row.querySelectorAll<HTMLButtonElement>('button').forEach((item, index) => item.classList.toggle('active', options[index].id === value()));
    for (const option of options) {
      const item = button('', 'clip-choice', () => { change(option.id); paint(); });
      item.append(make('b', '', option.label));
      if (option.hint) item.append(make('small', '', option.hint));
      row.append(item);
    }
    paint();
    return row;
  }
  const note = (text: string) => make('p', 'clip-note', text);

  function cutPanel() {
    const part = make('div', 'clip-section');
    const setStart = button('Start here', 'tiny-action', () => { state.start = Math.min(video.currentTime, state.end - 0.5); paintTrim(); }, Scissors);
    const setEnd = button('End here', 'tiny-action', () => { state.end = Math.max(video.currentTime, state.start + 0.5); paintTrim(); }, Scissors);
    const reset = button('Whole clip', 'tiny-action', () => { state.start = 0; state.end = details.duration; paintTrim(); });
    const row = make('div', 'clip-row');
    row.append(setStart, setEnd, reset);
    const piece = state.segments[selected];
    const razor = make('div', 'clip-row');
    razor.append(
      button('Cut at play head (S)', 'tiny-action', () => splitHere(), Scissors),
      button(piece && !piece.on ? 'Bring part back (Del)' : 'Remove part (Del)', 'tiny-action', () => toggleSelected(), piece && !piece.on ? Undo2 : Trash),
      button('Join all parts', 'tiny-action', () => joinAll(), RotateCcw),
    );
    const speeds = [0.5, 0.75, 1, 1.25, 1.5, 2].map((value) => ({ id: value, label: `${value}×` }));
    const keys = make('dl', 'clip-keys');
    for (const [key, what] of [
      ['Space / K', 'Play or pause'], ['S / Ctrl+K', 'Cut at the play head'], ['C', 'Razor: click the time line to cut'], ['V', 'Select tool'],
      ['Delete', 'Remove or bring back the chosen part'], ['I / O', 'Start / end here'], ['Ctrl+Z', 'Undo'], ['Ctrl+Y', 'Redo'],
      ['← / →', '1 second (Shift: 5)'], [', / .', 'One frame'], ['J / L', '5 seconds back / on'], ['Home / End', 'Start / end'],
    ]) keys.append(make('dt', '', key), make('dd', '', what));
    part.append(
      note('Drag the white handles on the time line to trim the start and end, or play to the moment and press a button (I / O).'),
      row,
      make('h4', '', 'Cut out parts'),
      note(state.segments.length > 1
        ? `${state.segments.length} parts, ${state.segments.filter((item) => !item.on).length} removed. Drag a cut to move it; removed parts are skipped when playing and left out of the new clip.`
        : 'Cut the clip at the play head (S), click a part and remove it (Delete), like in Premiere. The rest is joined together.'),
      razor,
      make('h4', '', 'Speed'),
      choice(speeds, () => state.speed, (value) => { state.speed = value; paintStage(); paintTrim(); }),
      make('h4', '', 'Shortcuts'),
      keys,
    );
    return part;
  }
  function formatPanel() {
    const part = make('div', 'clip-section');
    part.append(choice(SHAPES, () => state.shape, (value) => { state.shape = value; paintStage(); paintPanel(); }));
    if (state.shape !== 'original') {
      part.append(
        make('h4', '', 'Fit'),
        choice([{ id: 'crop', label: 'Fill', hint: 'Cuts the sides' }, { id: 'blur', label: 'Fit', hint: 'Whole picture, blurred behind' }] as Array<{ id: ClipEdit['fit']; label: string; hint: string }>, () => state.fit, (value) => { state.fit = value; paintStage(); paintPanel(); }),
      );
      if (state.fit === 'crop') part.append(slider('Position', state.focus, 0, 1, 0.01, (value) => { state.focus = value; paintStage(); }, (value) => (value === 0.5 ? 'middle' : value < 0.5 ? 'left' : 'right'), 0.5));
    }
    return part;
  }
  function textPanel() {
    const part = make('div', 'clip-section');
    const add = button('Add text', 'tiny-action', () => {
      state.texts.push({ text: 'Your text', x: 0.5, y: state.texts.length ? 0.5 : 0.2, size: 0.07, color: '#ffffff', style: 'outline', font: state.texts[state.texts.length - 1]?.font ?? 'impact' });
      paintTexts();
      chooseText(state.texts.length - 1);
      paintPanel();
    }, Plus);
    part.append(note('Text like on TikTok. Click a text on the picture for its tools (edit, color, size, copy, delete), drag it to move it, double-click to write.'), add);
    state.texts.forEach((item, index) => {
      const card = make('div', `clip-text-card${index === chosenText ? ' chosen' : ''}`);
      card.addEventListener('focusin', () => { if (chosenText !== index) { chosenText = index; [...texts.children].forEach((handle, at) => handle.classList.toggle('selected', at === index)); placeTextBar(); card.parentElement?.querySelectorAll('.clip-text-card').forEach((other) => other.classList.toggle('chosen', other === card)); } });
      const input = make('textarea', 'clip-text-input');
      input.value = item.text;
      input.rows = 2;
      input.maxLength = 200;
      input.addEventListener('input', () => { item.text = input.value; paintTexts(); });
      input.addEventListener('keydown', (event) => event.stopPropagation());
      const colors = make('div', 'clip-colors');
      const swatches = [...new Set([...TEXT_COLORS, ...recentColors()])];
      if (!swatches.includes(item.color)) swatches.push(item.color);
      for (const color of swatches) {
        const swatch = button('', `clip-swatch${color === item.color ? ' active' : ''}`, () => { item.color = color; paintTexts(); paintPanel(); });
        swatch.style.background = color;
        swatch.setAttribute('aria-label', `Color ${color}`);
        colors.append(swatch);
      }
      const any = button('', 'clip-swatch clip-swatch-any', () => {
        openColorPicker(any, item.color, (color) => { item.color = color; paintTexts(); }, (color) => { item.color = color; rememberColor(color); paintTexts(); paintPanel(); remember(); });
      }, Pipette);
      any.setAttribute('aria-label', 'Any color');
      any.title = 'Any color';
      colors.append(any);
      const fonts = make('select', 'clip-font-select');
      fonts.setAttribute('aria-label', 'Font');
      for (const font of FONTS) {
        const option = make('option', '', font.label);
        option.value = font.id;
        option.style.fontFamily = font.family;
        fonts.append(option);
      }
      fonts.value = item.font;
      fonts.style.fontFamily = fontOf(item.font).family;
      fonts.addEventListener('change', () => {
        item.font = fonts.value;
        fonts.style.fontFamily = fontOf(item.font).family;
        void loadFont(item.font).then(() => paintTexts());
      });
      fonts.addEventListener('keydown', (event) => event.stopPropagation());
      const styles = choice([{ id: 'outline', label: 'Outline' }, { id: 'box', label: 'Box' }, { id: 'plain', label: 'Shadow' }] as Array<{ id: TextItem['style']; label: string }>, () => item.style, (value) => { item.style = value; paintTexts(); });
      const remove = button('Remove', 'tiny-action danger', () => { state.texts.splice(index, 1); chosenText = -1; paintTexts(); paintPanel(); }, Trash);
      card.append(input, fonts, slider('Size', item.size, 0.03, 0.16, 0.005, (value) => { item.size = value; paintTexts(); }, (value) => `${Math.round(value * 100)}`), colors, styles, remove);
      part.append(card);
    });
    return part;
  }
  function lookPanel() {
    const part = make('div', 'clip-section');
    part.append(choice(LOOKS.map((look, index) => ({ id: index, label: look.label })), () => LOOKS.findIndex((look) => look.brightness === state.brightness && look.contrast === state.contrast && look.saturation === state.saturation), (index) => {
      Object.assign(state, { brightness: LOOKS[index].brightness, contrast: LOOKS[index].contrast, saturation: LOOKS[index].saturation });
      paintStage();
      paintPanel();
    }));
    part.append(
      slider('Brightness', state.brightness, -0.3, 0.3, 0.01, (value) => { state.brightness = value; paintStage(); }, undefined, 0),
      slider('Contrast', state.contrast, 0.6, 1.6, 0.01, (value) => { state.contrast = value; paintStage(); }, undefined, 1),
      slider('Colors', state.saturation, 0, 2, 0.01, (value) => { state.saturation = value; paintStage(); }, undefined, 1),
    );
    return part;
  }
  function soundPanel() {
    const part = make('div', 'clip-section');
    if (!details.tracks.length) { part.append(note('This clip has no sound.')); return part; }
    const separate = details.tracks.filter((name) => name !== 'mix');
    // With separate tracks the mix is not shown: each source is turned up, down or off on its own. Empty tracks are left
    // out once known; an empty game track stands for the game and every other sound (clips from before it worked).
    const empty = new Set(trackList?.filter((track) => track.silent).map((track) => track.name) ?? []);
    const gameFromMix = empty.has('game') || !separate.includes('game');
    const shown = separate.length ? separate.filter((name) => name === 'game' || !empty.has(name)) : details.tracks;
    for (const name of shown) {
      const label = name === 'game' && gameFromMix ? 'Game & other sounds' : TRACK_NAMES[name] ?? name;
      const row = make('div', 'clip-track');
      const mute = button('', 'clip-mute', () => { state.volumes[name] = state.volumes[name] ? 0 : 1; paintStage(); paintPanel(); }, state.volumes[name] ? Volume2 : VolumeX);
      mute.setAttribute('aria-label', `Mute ${label}`);
      row.append(mute, slider(label, state.volumes[name], 0, 2, 0.05, (value) => { state.volumes[name] = value; paintStage(); }, (value) => `${Math.round(value * 100)}%`, 1));
      part.append(row);
    }
    if (separate.length && !trackList) part.append(note('Checking which tracks have sound…'));
    part.append(note(separate.length
      ? gameFromMix
        ? 'Each source has its own track: muting one takes it out, in the preview and in the export. This clip has no separate game track yet, so the game slider covers the game and all other sounds.'
        : 'Each source has its own track: muting one takes it out, in the preview and in the export. Tracks with nothing on them are not shown.'
      : 'This clip was recorded with one sound track. Turn on "Separate sound tracks" in Settings → Clips to change the game, microphone, Discord and music on their own.'));
    return part;
  }
  function sharePanel() {
    const part = make('div', 'clip-section');
    const name = make('input', 'clip-name-input');
    name.value = `${current.name}${edited(state, details) ? ' (edited)' : ''}`;
    name.maxLength = 100;
    name.addEventListener('keydown', (event) => event.stopPropagation());
    const sizes = [{ id: 0, label: 'Best', hint: 'No limit' }, { id: 10, label: '10 MB', hint: 'Discord' }, { id: 25, label: '25 MB', hint: 'Small' }, { id: 50, label: '50 MB', hint: 'Medium' }];
    const heights = [{ id: 0, label: 'Same' }, { id: 1080, label: '1080p' }, { id: 720, label: '720p' }, { id: 480, label: '480p' }];
    const progress = make('div', 'clip-progress');
    const bar = make('i');
    progress.append(bar);
    progress.hidden = true;
    const save = button('Save as new clip', 'primary-action clip-save', () => void saveNew(), Download);
    const discord = button('Compress for Discord & copy', 'tiny-action', () => void compressForDiscord(), Gauge);
    const linkButton = button('Copy link for Discord', 'primary-action clip-link', () => void copyLink(), Link);
    const copy = button('Copy file', 'tiny-action', () => void copyFile(current.id), Copy);
    const reveal = button('Show in folder', 'tiny-action', () => void window.launcher.revealClip(current.id), FolderOpen);
    const postTitle = make('input', 'clip-name-input');
    postTitle.placeholder = 'Title for Community';
    postTitle.maxLength = 120;
    postTitle.addEventListener('keydown', (event) => event.stopPropagation());
    const postButton = button('Post to Community', 'tiny-action', () => void postIt(), Send);
    const shareRow = make('div', 'clip-row');
    shareRow.append(discord, copy, reveal);
    const postRow = make('div', 'clip-row');
    postRow.append(postTitle, postButton);
    part.append(
      make('h4', '', 'Name'), name,
      make('h4', '', 'Size'), choice(sizes, () => state.megabytes, (value) => { state.megabytes = value; }),
      make('h4', '', 'Picture'), choice(heights, () => state.height, (value) => { state.height = value; }),
      save, progress,
      make('h4', '', 'Share'),
      linkButton,
      note('A link that plays the clip right in the Discord chat, with its picture and title, like Medal. Works in other chats and browsers too.'),
      shareRow,
      note('Copy file puts the clip on the clipboard: paste it into Discord, a chat or a folder.'),
      postRow,
    );
    const busy = (on: boolean) => { for (const item of [save, discord, copy, postButton, linkButton]) item.disabled = on; progress.hidden = !on; bar.style.width = '0%'; };
    const stopProgress = window.launcher.onClipProgress((value) => { if (value.id === current.id) bar.style.width = `${Math.round(value.ratio * 100)}%`; });
    detach.push(stopProgress);

    /** The edit as the exporter wants it. */
    async function editFor(overrides: Partial<State> = {}) {
      const merged = { ...state, ...overrides };
      const overlay = await overlayPng(merged, details);
      const { texts: _texts, segments, ...edit } = merged;
      void _texts;
      const pieces = segments.length > 1 ? keptPieces(merged) : undefined;
      if (pieces && !pieces.length) throw new Error('Every part was removed.');
      return { ...edit, pieces, overlay };
    }
    async function makeNew(overrides: Partial<State> = {}, wantedName = name.value) {
      return window.launcher.exportClip(current.id, { ...(await editFor(overrides)), name: wantedName });
    }
    async function saveNew() {
      busy(true);
      try {
        const made = await makeNew();
        tools.toast(`Saved "${made.id.replace(/\.mp4$/i, '')}" (${(made.size / 1024 / 1024).toFixed(1)} MB).`);
        tools.changed();
      } catch (error) { tools.toast(errorText(error)); }
      busy(false);
    }
    async function compressForDiscord() {
      busy(true);
      try {
        const made = await makeNew({ megabytes: 10 }, `${current.name} (Discord)`);
        await window.launcher.copyClip(made.id);
        tools.toast(`Copied (${(made.size / 1024 / 1024).toFixed(1)} MB). Paste it into Discord with Ctrl+V.`);
        tools.changed();
      } catch (error) { tools.toast(errorText(error)); }
      busy(false);
    }
    async function copyLink() {
      busy(true);
      try {
        // The link shows the clip as edited here, without saving another clip.
        const edit = edited(state, details) ? await editFor() : undefined;
        const url = await window.launcher.shareClipLink(current.id, postTitle.value.trim() || name.value.trim() || current.name, edit);
        tools.toast('Link copied! Paste it into Discord with Ctrl+V.');
        linkButton.querySelector('span')!.textContent = 'Link copied ✓';
        linkButton.title = url;
      } catch (error) { tools.toast(errorText(error)); }
      busy(false);
    }
    async function postIt() {
      const wanted = postTitle.value.trim() || current.name;
      if (wanted.length < 3) { tools.toast('Write a title of at least 3 letters.'); return; }
      busy(true);
      try {
        // The post shows the clip as edited here.
        let id = current.id;
        if (edited(state, details)) id = (await makeNew()).id;
        const post = await tools.post(id, wanted);
        tools.toast('Posted to Community!');
        tools.changed();
        tools.openPost(post);
      } catch (error) { tools.toast(errorText(error)); }
      busy(false);
    }
    return part;
  }
  async function copyFile(id: string) {
    try { await window.launcher.copyClip(id); tools.toast('Copied. Paste it into Discord, a chat or a folder.'); } catch (error) { tools.toast(errorText(error)); }
  }

  let detach: Array<() => void> = [];
  function paintPanel() {
    for (const stop of detach) stop();
    detach = [];
    tabs.querySelectorAll<HTMLButtonElement>('.clip-tab').forEach((tab, index) => { tab.classList.toggle('active', index === shown); tab.setAttribute('aria-selected', String(index === shown)); });
    body.replaceChildren(sections[shown][2]());
  }

  // ---- Renaming, closing ----
  title.addEventListener('click', () => {
    const input = make('input', 'screenshot-rename');
    input.value = current.name;
    input.maxLength = 100;
    title.replaceWith(input);
    input.focus();
    input.select();
    let done = false;
    const finish = async (keep: boolean) => {
      if (done) return;
      done = true;
      const wanted = input.value.trim();
      if (keep && wanted && wanted !== current.name) {
        try {
          const id = await window.launcher.renameClip(current.id, wanted);
          current = { ...current, id, name: id.replace(/\.(webm|mp4)$/i, ''), url: `icecore-clip://clips/${encodeURIComponent(id)}` };
          title.textContent = current.name;
          tools.toast('Clip renamed.');
          tools.changed();
        } catch (error) { tools.toast(errorText(error)); }
      }
      input.replaceWith(title);
    };
    input.addEventListener('keydown', (event) => {
      event.stopPropagation();
      if (event.key === 'Enter') void finish(true);
      if (event.key === 'Escape') void finish(false);
    });
    input.addEventListener('blur', () => void finish(true));
  });

  const onKey = (event: KeyboardEvent) => {
    // Typing in a field keeps the field's own keys (Ctrl+Z there undoes the typing).
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement) return;
    if (document.querySelector('.color-picker')) return;
    const key = event.key.toLowerCase();
    const control = event.ctrlKey || event.metaKey;
    const done = () => event.preventDefault();
    if (control && !event.altKey) {
      if (key === 'z' && !event.shiftKey) { done(); goBack(-1); }
      else if (key === 'y' || (key === 'z' && event.shiftKey)) { done(); goBack(1); }
      else if (key === 'k') { done(); splitHere(); }
      else if (key === 'd' && chosenText >= 0) { done(); duplicateText(); }
      return;
    }
    if (event.altKey) return;
    const seek = (seconds: number) => { video.currentTime = Math.min(details.duration, Math.max(0, video.currentTime + seconds)); paintTime(); };
    const frameLength = 1 / Math.max(1, details.fps);
    switch (key) {
      case 'escape': done(); if (chosenText >= 0) chooseText(-1); else if (tool === 'razor') useTool('select'); else shut(); break;
      case 'enter': if (chosenText >= 0) { done(); editText(); } break;
      case ' ': case 'k': done(); toggle(); break;
      case 's': done(); splitHere(); break;
      case 'c': done(); useTool('razor'); break;
      case 'v': done(); useTool('select'); break;
      case 'delete': case 'backspace': done(); if (chosenText >= 0) deleteText(); else toggleSelected(); break;
      case 'i': done(); state.start = Math.min(video.currentTime, state.end - 0.5); paintTrim(); remember(); break;
      case 'o': done(); state.end = Math.max(video.currentTime, state.start + 0.5); paintTrim(); remember(); break;
      case 'arrowleft': done(); seek(event.shiftKey ? -5 : -1); break;
      case 'arrowright': done(); seek(event.shiftKey ? 5 : 1); break;
      case ',': done(); video.pause(); seek(-frameLength); break;
      case '.': done(); video.pause(); seek(frameLength); break;
      case 'j': done(); seek(-5); break;
      case 'l': done(); seek(5); break;
      case 'home': done(); video.currentTime = state.start; break;
      case 'end': done(); video.currentTime = Math.max(state.start, state.end - 0.05); break;
      default: break;
    }
  };
  // Every finished change goes into the history: clicks, slider moves, choices, typing (after a short pause).
  box.addEventListener('click', () => rememberSoon());
  box.addEventListener('change', () => rememberSoon());
  box.addEventListener('pointerup', () => rememberSoon());
  box.addEventListener('input', () => rememberSoon(500));
  function shut() {
    cancelAnimationFrame(frame);
    resize.disconnect();
    for (const stop of detach) stop();
    video.pause();
    backVideo.pause();
    sound.close();
    video.removeAttribute('src');
    backVideo.removeAttribute('src');
    video.load();
    backVideo.load();
    backdrop.remove();
    document.removeEventListener('keydown', onKey);
  }
  backdrop.addEventListener('click', (event) => { if (event.target === backdrop) shut(); });
  document.addEventListener('keydown', onKey);
  paintTrim();
  paintStage();
  paintPanel();
  remember();
  void video.play().catch(() => undefined);
}
