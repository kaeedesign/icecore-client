// The world map: a world from above, drawn by the launcher from the save files. Drag to move, scroll or the buttons to zoom.
import { House, LocateFixed, Minus, Plus, Skull, createElement } from 'lucide';
import type { IconNode } from 'lucide';
import type { MapDimension, MapWorld } from '../shared/types';
import { el, errorText, type Place } from './extras';

type MarkerKind = 'spawn' | 'player' | 'death';
const MARKER_ICONS: Record<Exclude<MarkerKind, 'player'>, IconNode> = { spawn: House, death: Skull };

const svgIcon = (node: IconNode, size: number) => {
  const svg = createElement(node);
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  return svg;
};

function iconButton(node: IconNode, label: string) {
  const button = el('button', 'map-control');
  button.type = 'button';
  button.title = label;
  button.setAttribute('aria-label', label);
  button.append(svgIcon(node, 16));
  return button;
}

/** A round number of blocks for the scale bar, about 90 pixels long. */
function scaleBar(scale: number) {
  const target = 90 * scale;
  const nice = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find((value) => value >= target * 0.6) ?? 5000;
  return { blocks: nice, pixels: nice / scale };
}

export async function renderWorldMap(content: HTMLElement, place: Place, stillShowing: () => boolean, options: { face?: string } = {}) {
  const holder = el('div', 'map-holder');
  holder.append(el('div', 'file-entry', 'Loading worlds…'));
  content.append(holder);
  let worlds: MapWorld[];
  try {
    worlds = await window.launcher.mapWorlds(place);
  } catch (error) {
    holder.replaceChildren(el('div', 'file-entry', errorText(error)));
    return;
  }
  if (!stillShowing()) return;
  if (!worlds.length) {
    holder.replaceChildren(el('div', 'file-entry', 'No worlds yet. Play a world and its map shows up here.'));
    return;
  }
  const view = el('div', 'map-view');
  const layer = el('div', 'map-layer');
  const pins = el('div', 'map-pins');
  // The bar floats over the map, like the controls of a map app.
  const bar = el('div', 'map-bar');
  const picker = document.createElement('select');
  picker.className = 'map-select';
  picker.setAttribute('aria-label', 'World');
  for (const world of worlds) picker.append(new Option(world.name, world.folder));
  const dimensions = el('div', 'map-segment');
  const overworld = el('button', '', 'Overworld');
  const end = el('button', '', 'The End');
  for (const node of [overworld, end]) node.type = 'button';
  dimensions.append(overworld, end);
  bar.append(picker, dimensions);
  const controls = el('div', 'map-controls');
  const zoomIn = iconButton(Plus, 'Zoom in');
  const zoomOut = iconButton(Minus, 'Zoom out');
  const locate = iconButton(LocateFixed, 'Go to me');
  controls.append(zoomIn, zoomOut, locate);
  const compass = el('div', 'map-compass', 'N');
  const scaleBox = el('div', 'map-scale');
  const scaleLine = el('i');
  const scaleText = el('span');
  scaleBox.append(scaleLine, scaleText);
  const coords = el('div', 'map-coords', '');
  const status = el('div', 'map-status', '');
  status.hidden = true;
  view.append(layer, pins, bar, controls, compass, scaleBox, coords, status);
  holder.replaceChildren(view);

  let world = worlds[0];
  let dimension: MapDimension = 'overworld';
  // The block at the view's top-left corner and blocks per screen pixel.
  let originX = 0;
  let originZ = 0;
  let scale = 0.5;
  let token = 0;
  const tiles = new Map<string, HTMLElement>();
  const queue: Array<[number, number]> = [];
  let loading = 0;

  const say = (text: string) => {
    status.textContent = text;
    status.hidden = !text;
  };

  const markers = () => {
    const dimensionId = dimension === 'end' ? 'minecraft:the_end' : 'minecraft:overworld';
    const list: Array<{ kind: MarkerKind; label: string; x: number; z: number }> = [];
    if (dimension === 'overworld' && world.spawn) list.push({ kind: 'spawn', label: 'Spawn', ...world.spawn });
    if (world.death?.dimension === dimensionId) list.push({ kind: 'death', label: 'Last death', x: world.death.x, z: world.death.z });
    if (world.player?.dimension === dimensionId) list.push({ kind: 'player', label: 'You', x: world.player.x, z: world.player.z });
    return list;
  };

  const drawPins = () => {
    pins.replaceChildren(...markers().map((marker) => {
      const pin = el('div', `map-pin ${marker.kind}`);
      pin.style.left = `${(marker.x - originX) / scale}px`;
      pin.style.top = `${(marker.z - originZ) / scale}px`;
      const dot = el('span', 'map-pin-dot');
      if (marker.kind === 'player' && options.face) {
        const face = document.createElement('img');
        face.src = options.face;
        face.alt = '';
        dot.append(face);
      } else if (marker.kind !== 'player') dot.append(svgIcon(MARKER_ICONS[marker.kind], 14));
      pin.append(dot, el('span', 'map-pin-label', `${marker.label} · ${marker.x}, ${marker.z}`));
      return pin;
    }));
  };

  const update = () => {
    layer.style.transform = `scale(${1 / scale}) translate(${-originX}px, ${-originZ}px)`;
    // Zoomed in, blocks stay crisp squares; zoomed out, the picture is smoothed.
    layer.classList.toggle('crisp', scale < 1);
    drawPins();
    const bar_ = scaleBar(scale);
    scaleLine.style.width = `${bar_.pixels}px`;
    scaleText.textContent = `${bar_.blocks} block${bar_.blocks === 1 ? '' : 's'}`;
    zoomIn.disabled = scale <= 0.125;
    zoomOut.disabled = scale >= 16;
    requestTiles();
  };

  const requestTiles = () => {
    const width = view.clientWidth * scale;
    const height = view.clientHeight * scale;
    const have = new Set(world.regions[dimension].map(([x, z]) => `${x},${z}`));
    const wanted: Array<[number, number]> = [];
    for (let rx = Math.floor(originX / 512); rx <= Math.floor((originX + width) / 512); rx++) {
      for (let rz = Math.floor(originZ / 512); rz <= Math.floor((originZ + height) / 512); rz++) {
        const key = `${rx},${rz}`;
        if (have.has(key) && !tiles.has(key)) wanted.push([rx, rz]);
      }
    }
    const midX = (originX + width / 2) / 512;
    const midZ = (originZ + height / 2) / 512;
    wanted.sort((a, b) => Math.hypot(a[0] + 0.5 - midX, a[1] + 0.5 - midZ) - Math.hypot(b[0] + 0.5 - midX, b[1] + 0.5 - midZ));
    for (const [rx, rz] of wanted) {
      // A soft placeholder until the region is drawn.
      const placeholder = el('div', 'map-tile-loading');
      placeholder.style.left = `${rx * 512}px`;
      placeholder.style.top = `${rz * 512}px`;
      layer.append(placeholder);
      tiles.set(`${rx},${rz}`, placeholder);
      queue.push([rx, rz]);
    }
    pump();
  };

  const pump = () => {
    while (loading < 2 && queue.length) {
      const [rx, rz] = queue.shift() as [number, number];
      const key = `${rx},${rz}`;
      loading++;
      const mine = token;
      say('Drawing the map…');
      void window.launcher.mapTile(place, world.folder, dimension, rx, rz).then((url) => {
        if (mine !== token) return;
        const placeholder = tiles.get(key);
        if (!url) {
          placeholder?.remove();
          return;
        }
        const image = document.createElement('img');
        image.alt = '';
        image.style.left = `${rx * 512}px`;
        image.style.top = `${rz * 512}px`;
        image.addEventListener('load', () => {
          image.classList.add('shown');
          window.setTimeout(() => placeholder?.remove(), 300);
        }, { once: true });
        image.src = url;
        layer.append(image);
        tiles.set(key, image);
      }).catch((error: unknown) => {
        if (mine === token) say(errorText(error));
      }).finally(() => {
        if (mine !== token) return;
        loading--;
        if (!loading && !queue.length && status.textContent === 'Drawing the map…') say('');
        pump();
      });
    }
  };

  const centreOn = (x: number, z: number) => {
    originX = x - (view.clientWidth * scale) / 2;
    originZ = z - (view.clientHeight * scale) / 2;
    update();
  };

  const me = () => markers().find((marker) => marker.kind === 'player') ?? markers()[0];

  const show = () => {
    token++;
    tiles.clear();
    queue.length = 0;
    loading = 0;
    layer.replaceChildren();
    pins.replaceChildren();
    say('');
    overworld.setAttribute('aria-pressed', String(dimension === 'overworld'));
    end.setAttribute('aria-pressed', String(dimension === 'end'));
    end.disabled = !world.regions.end.length;
    locate.disabled = !me();
    if (!world.supported) {
      say('This world is from before Minecraft 1.18. The map draws worlds from 1.18 on.');
      return;
    }
    if (!world.regions[dimension].length) {
      say('Nothing explored here yet.');
      return;
    }
    const first = world.regions[dimension][0];
    const target = me();
    centreOn(target?.x ?? first[0] * 512 + 256, target?.z ?? first[1] * 512 + 256);
  };

  const zoomAt = (factor: number, px = view.clientWidth / 2, pz = view.clientHeight / 2) => {
    const atX = originX + px * scale;
    const atZ = originZ + pz * scale;
    scale = Math.min(16, Math.max(0.125, scale * factor));
    originX = atX - px * scale;
    originZ = atZ - pz * scale;
    update();
  };

  picker.addEventListener('change', () => {
    world = worlds.find((entry) => entry.folder === picker.value) ?? worlds[0];
    dimension = 'overworld';
    show();
  });
  overworld.addEventListener('click', () => { dimension = 'overworld'; show(); });
  end.addEventListener('click', () => { dimension = 'end'; show(); });
  zoomIn.addEventListener('click', () => zoomAt(0.5));
  zoomOut.addEventListener('click', () => zoomAt(2));
  locate.addEventListener('click', () => {
    const target = me();
    if (target) centreOn(target.x, target.z);
  });

  let drag: { x: number; y: number; originX: number; originZ: number } | undefined;
  view.addEventListener('pointerdown', (event) => {
    if ((event.target as HTMLElement).closest('.map-bar, .map-controls')) return;
    drag = { x: event.clientX, y: event.clientY, originX, originZ };
    view.setPointerCapture(event.pointerId);
    view.classList.add('dragging');
  });
  view.addEventListener('pointermove', (event) => {
    const box = view.getBoundingClientRect();
    coords.textContent = `X ${Math.floor(originX + (event.clientX - box.left) * scale)}   Z ${Math.floor(originZ + (event.clientY - box.top) * scale)}`;
    if (!drag) return;
    originX = drag.originX - (event.clientX - drag.x) * scale;
    originZ = drag.originZ - (event.clientY - drag.y) * scale;
    update();
  });
  const stop = () => {
    drag = undefined;
    view.classList.remove('dragging');
  };
  view.addEventListener('pointerup', stop);
  view.addEventListener('pointercancel', stop);
  view.addEventListener('wheel', (event) => {
    event.preventDefault();
    const box = view.getBoundingClientRect();
    zoomAt(event.deltaY > 0 ? 1.25 : 0.8, event.clientX - box.left, event.clientY - box.top);
  }, { passive: false });

  show();
}
