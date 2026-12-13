// The FPS tab of an instance: one point per session, marked where mods changed, plus the last session minute by minute.
import type { FpsHistory, FpsSession } from '../shared/types';
import { el, type Place } from './extras';

const SVG = 'http://www.w3.org/2000/svg';
const SERIES = '#4f94f0';
const SURFACE = '#101826';

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string | number>) {
  const node = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  return node;
}

const when = (time: number) => new Date(time).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
const minutes = (ms: number) => {
  const total = Math.max(1, Math.round(ms / 60000));
  return total >= 60 ? `${Math.floor(total / 60)} h ${total % 60} min` : `${total} min`;
};
const modName = (file: string) => file.replace(/\.jar$/i, '').replace(/[-_+](mc)?\d.*$/i, '') || file;
const changeText = (session: FpsSession) => [session.added.length ? `+${session.added.length}` : '', session.removed.length ? `−${session.removed.length}` : ''].filter(Boolean).join(' ');

/** A nice round top for the y axis and 4 gridlines under it. */
function scaleTop(max: number) {
  const step = [10, 20, 25, 50, 100, 200, 250, 500].find((candidate) => candidate * 4 >= max) ?? Math.ceil(max / 4 / 100) * 100;
  return { top: step * 4, step };
}

type Point = { x: number; y: number; tip: string[]; label?: string };

/** A single-series line chart with a crosshair tooltip. */
function lineChart(points: Point[], top: number, step: number, axisLabel: (index: number) => string, ticks: number[], description: string) {
  const width = 720;
  const height = 230;
  const left = 44;
  const right = 16;
  const upper = 22;
  const lower = 28;
  const plotWidth = width - left - right;
  const plotHeight = height - upper - lower;
  const xOf = (index: number) => left + (points.length === 1 ? plotWidth / 2 : (index / (points.length - 1)) * plotWidth);
  const yOf = (value: number) => upper + plotHeight - (value / top) * plotHeight;
  const wrap = el('div', 'fps-chart');
  const chart = svg('svg', { viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': description });
  for (let value = 0; value <= top; value += step) {
    chart.append(svg('line', { x1: left, x2: width - right, y1: yOf(value), y2: yOf(value), class: value === 0 ? 'fps-axis' : 'fps-grid' }));
    const text = svg('text', { x: left - 8, y: yOf(value) + 4, 'text-anchor': 'end', class: 'fps-tick' });
    text.textContent = String(value);
    chart.append(text);
  }
  for (const index of ticks) {
    const text = svg('text', { x: xOf(index), y: height - 8, 'text-anchor': 'middle', class: 'fps-tick' });
    text.textContent = axisLabel(index);
    chart.append(text);
  }
  if (points.length > 1) chart.append(svg('path', { d: points.map((point, index) => `${index ? 'L' : 'M'}${xOf(index).toFixed(1)},${yOf(point.y).toFixed(1)}`).join(''), fill: 'none', stroke: SERIES, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
  const markers = points.length <= 40;
  points.forEach((point, index) => {
    if (markers || point.label) chart.append(svg('circle', { cx: xOf(index), cy: yOf(point.y), r: point.label ? 5 : 4, fill: point.label ? SURFACE : SERIES, stroke: point.label ? SERIES : SURFACE, 'stroke-width': 2 }));
    if (point.label) {
      const text = svg('text', { x: xOf(index), y: yOf(point.y) - 11, 'text-anchor': 'middle', class: 'fps-note' });
      text.textContent = point.label;
      chart.append(text);
    }
  });
  const cross = svg('line', { y1: upper, y2: upper + plotHeight, class: 'fps-cross', visibility: 'hidden' });
  const dot = svg('circle', { r: 5, fill: SERIES, stroke: SURFACE, 'stroke-width': 2, visibility: 'hidden' });
  chart.append(cross, dot);
  const tip = el('div', 'fps-tip');
  tip.hidden = true;
  const hit = svg('rect', { x: left, y: 0, width: plotWidth, height, fill: 'transparent' });
  const show = (clientX: number) => {
    const box = chart.getBoundingClientRect();
    const x = ((clientX - box.left) / box.width) * width;
    const index = points.length === 1 ? 0 : Math.max(0, Math.min(points.length - 1, Math.round(((x - left) / plotWidth) * (points.length - 1))));
    const point = points[index];
    cross.setAttribute('x1', String(xOf(index)));
    cross.setAttribute('x2', String(xOf(index)));
    dot.setAttribute('cx', String(xOf(index)));
    dot.setAttribute('cy', String(yOf(point.y)));
    cross.setAttribute('visibility', 'visible');
    dot.setAttribute('visibility', 'visible');
    tip.replaceChildren(...point.tip.map((line, row) => el(row ? 'span' : 'b', '', line)));
    tip.hidden = false;
    const px = (xOf(index) / width) * box.width;
    tip.style.left = `${Math.min(Math.max(px, 90), box.width - 90)}px`;
  };
  hit.addEventListener('pointermove', (event) => show(event.clientX));
  hit.addEventListener('pointerleave', () => {
    tip.hidden = true;
    cross.setAttribute('visibility', 'hidden');
    dot.setAttribute('visibility', 'hidden');
  });
  chart.append(hit);
  wrap.append(chart, tip);
  return wrap;
}

function stat(label: string, value: string, note = '') {
  const tile = el('div', 'fps-stat');
  tile.append(el('small', '', label), el('strong', '', value));
  if (note) tile.append(el('span', '', note));
  return tile;
}

export async function renderFpsHistory(content: HTMLElement, place: Place, stillShowing: () => boolean) {
  content.replaceChildren(el('div', 'file-entry', 'Loading…'));
  let history: FpsHistory;
  try {
    history = await window.launcher.fpsHistory(place);
  } catch (error) {
    content.replaceChildren(el('div', 'file-entry', String(error)));
    return;
  }
  if (!stillShowing()) return;
  const intro = el('div', 'time-machine-intro');
  intro.append(el('strong', '', 'FPS history'), el('p', '', 'The ICECORE client measures your frame rate while you play. Every session is one point, and a ring marks a session where mods changed, so you can see which change made the game slower or faster.'));
  const sessions = history.sessions;
  if (!sessions.length) {
    content.replaceChildren(intro, el('div', 'file-entry', 'No sessions yet. Play for at least a minute and your FPS shows up here after you close the game.'));
    return;
  }
  const last = sessions[sessions.length - 1];
  const before = sessions[sessions.length - 2];
  const change = before ? Math.round(((last.avg - before.avg) / Math.max(1, before.avg)) * 100) : 0;
  const best = sessions.reduce((top, session) => (session.avg > top.avg ? session : top), sessions[0]);
  const stats = el('div', 'fps-stats');
  stats.append(
    stat('Last session', `${last.avg} FPS`, before ? `${change >= 0 ? '+' : '−'}${Math.abs(change)}% vs the session before` : minutes(last.playedMs)),
    stat('Stutters (5% low)', `${last.low} FPS`, 'The frame rate you are above 95% of the time'),
    stat('Best session', `${best.avg} FPS`, when(best.time)),
  );
  const panels: HTMLElement[] = [intro, stats];
  if (before && change <= -15 && last.added.length) {
    panels.push(el('div', 'fps-warning', `FPS dropped ${Math.abs(change)}% after you added ${last.added.slice(0, 3).map(modName).join(', ')}${last.added.length > 3 ? ` and ${last.added.length - 3} more` : ''}.`));
  }
  const top = scaleTop(Math.max(...sessions.map((session) => session.avg)) * 1.1);
  const points: Point[] = sessions.map((session) => {
    const changed = changeText(session);
    return {
      x: session.time,
      y: session.avg,
      ...(changed ? { label: changed } : {}),
      tip: [
        `${session.avg} FPS average`,
        `${when(session.time)} · ${minutes(session.playedMs)}`,
        `5% low: ${session.low} FPS · ${session.mods} mods`,
        ...(session.added.length ? [`Added: ${session.added.slice(0, 4).map(modName).join(', ')}${session.added.length > 4 ? ' …' : ''}`] : []),
        ...(session.removed.length ? [`Removed: ${session.removed.slice(0, 4).map(modName).join(', ')}${session.removed.length > 4 ? ' …' : ''}`] : []),
        ...(session.profile ? [`Profile: ${session.profile}`] : []),
        ...(session.shaders !== undefined ? [`Shaders: ${session.shaders ? 'on' : 'off'}`] : []),
      ],
    };
  });
  const tickCount = Math.min(points.length, 6);
  const ticks = [...new Set(Array.from({ length: tickCount }, (_, index) => Math.round((index / Math.max(1, tickCount - 1)) * (points.length - 1))))];
  const sessionsBox = el('section', 'fps-panel');
  sessionsBox.append(el('h3', '', 'Average FPS per session'), lineChart(points, top.top, top.step, (index) => new Date(sessions[index].time).toLocaleDateString([], { day: 'numeric', month: 'short' }), ticks, `Average FPS for each of the last ${sessions.length} sessions`));
  panels.push(sessionsBox);
  if (history.last.length > 1) {
    const samples = history.last;
    const lastTop = scaleTop(Math.max(...samples.map((sample) => sample[1])) * 1.1);
    const lastPoints: Point[] = samples.map(([second, avg, low]) => ({ x: second, y: avg, tip: [`${avg} FPS`, `${Math.floor(second / 60)}:${String(second % 60).padStart(2, '0')} into the session`, `Lowest: ${low} FPS`] }));
    const lastTicks = [...new Set(Array.from({ length: 6 }, (_, index) => Math.round((index / 5) * (samples.length - 1))))];
    const lastBox = el('section', 'fps-panel');
    lastBox.append(el('h3', '', 'Last session, every 10 seconds'), lineChart(lastPoints, lastTop.top, lastTop.step, (index) => `${Math.round(samples[index][0] / 60)} min`, lastTicks, 'FPS during the last session'));
    panels.push(lastBox);
  }
  // The same numbers as a table, for reading or copying.
  const table = el('details', 'fps-table');
  const grid = el('table');
  const head = el('tr');
  for (const name of ['Session', 'Played', 'Average', '5% low', 'Mods', 'Changes']) head.append(el('th', '', name));
  grid.append(head);
  for (const session of [...sessions].reverse()) {
    const row = el('tr');
    for (const value of [when(session.time), minutes(session.playedMs), `${session.avg}`, `${session.low}`, `${session.mods}`, [...session.added.map((name) => `+${modName(name)}`), ...session.removed.map((name) => `−${modName(name)}`)].join(', ') || '—']) row.append(el('td', '', value));
    grid.append(row);
  }
  table.append(el('summary', '', 'Show as a table'), grid);
  panels.push(table);
  content.replaceChildren(...panels);
}
