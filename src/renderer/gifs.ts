// The GIF library (like Discord's): trending GIFs, search, favourites (the star on a GIF) and the ones sent lately.
// Two columns that load more while scrolling. The server asks GIPHY, so the key never reaches the launcher;
// favourites and recent GIFs are kept on this computer and show even without a connection.
import { Clock, Flame, Search, Star, X, createElement, type IconNode } from 'lucide';

export type Gif = { id: string; title: string; preview: string; width: number; height: number };
type Tab = 'trending' | 'favorites' | 'recent';

const FAVORITES_KEY = 'gifFavorites';
const RECENT_KEY = 'gifRecent';
const GIF_URL = /^https:\/\/media\.giphy\.com\/media\/([A-Za-z0-9]{5,40})\//;

function make<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}
const icon = (node: IconNode, size = 14) => createElement(node, { width: size, height: size, 'aria-hidden': 'true' });

function saved(key: string): Gif[] {
  try {
    const list = JSON.parse(localStorage.getItem(key) ?? '[]') as Gif[];
    return Array.isArray(list) ? list.filter((gif) => gif && typeof gif.id === 'string' && typeof gif.preview === 'string') : [];
  } catch {
    return [];
  }
}
const save = (key: string, list: Gif[]) => localStorage.setItem(key, JSON.stringify(list));

export const isFavorite = (id: string) => saved(FAVORITES_KEY).some((gif) => gif.id === id);
export function toggleFavorite(gif: Gif) {
  const list = saved(FAVORITES_KEY);
  const at = list.findIndex((entry) => entry.id === gif.id);
  if (at >= 0) list.splice(at, 1);
  else list.unshift(gif);
  save(FAVORITES_KEY, list.slice(0, 200));
  return at < 0;
}
function remember(gif: Gif) {
  save(RECENT_KEY, [gif, ...saved(RECENT_KEY).filter((entry) => entry.id !== gif.id)].slice(0, 30));
}

/** The GIPHY id of a GIF shown in a chat, so it can be starred from there too. */
export function gifFromUrl(url: string): Gif | undefined {
  const id = GIF_URL.exec(url)?.[1];
  return id ? { id, title: 'GIF', preview: `https://media.giphy.com/media/${id}/200w.webp`, width: 0, height: 0 } : undefined;
}

/** A small star that adds the GIF to the favourites (or takes it out). */
export function favoriteButton(gif: Gif, className = 'gif-star') {
  const button = make('button', className);
  button.type = 'button';
  const draw = () => {
    const on = isFavorite(gif.id);
    button.classList.toggle('on', on);
    button.title = on ? 'Remove from favourite GIFs' : 'Add to favourite GIFs';
    button.setAttribute('aria-label', button.title);
    button.setAttribute('aria-pressed', String(on));
  };
  button.append(icon(Star, 14));
  draw();
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    toggleFavorite(gif);
    draw();
    button.classList.remove('pop');
    void button.offsetWidth;
    button.classList.add('pop');
    window.dispatchEvent(new CustomEvent('gif-favorites'));
  });
  return button;
}

let openPicker: { element: HTMLElement; close(): void } | undefined;

/** Opens the library above `anchor` (inside its .chat-composer); `choose` gets the GIF clicked. */
export function gifPicker(anchor: HTMLElement, choose: (gif: Gif) => void, failed: (text: string) => void) {
  if (openPicker) { openPicker.close(); return; }
  const element = make('div', 'gif-picker');
  element.setAttribute('role', 'dialog');
  element.setAttribute('aria-label', 'GIFs');
  const top = make('div', 'gif-search');
  top.append(icon(Search, 15));
  const input = make('input');
  input.placeholder = 'Search GIFs';
  input.maxLength = 60;
  input.setAttribute('aria-label', 'Search GIFs');
  const close = make('button', 'gif-close');
  close.type = 'button';
  close.setAttribute('aria-label', 'Close');
  close.append(icon(X, 14));
  top.append(input, close);
  const tabs = make('div', 'gif-tabs');
  const tabButtons = new Map<Tab, HTMLButtonElement>();
  for (const [tab, label, node] of [['trending', 'Trending', Flame], ['favorites', 'Favourites', Star], ['recent', 'Recent', Clock]] as const) {
    const button = make('button', 'gif-tab');
    button.type = 'button';
    button.append(icon(node, 13), make('span', '', label));
    button.addEventListener('click', () => { input.value = ''; query = ''; show(tab); });
    tabButtons.set(tab, button);
    tabs.append(button);
  }
  const label = make('div', 'gif-label');
  const grid = make('div', 'gif-grid');
  const columns = [make('div', 'gif-column'), make('div', 'gif-column')];
  grid.append(...columns);
  const status = make('p', 'gif-status');
  const credit = make('div', 'gif-credit', 'Powered by GIPHY');
  const scroller = make('div', 'gif-scroll');
  scroller.append(label, grid, status);
  element.append(top, tabs, scroller, credit);

  let tab: Tab = saved(FAVORITES_KEY).length ? 'favorites' : 'trending';
  let query = '';
  let next: number | null = 0;
  let loading = false;
  let version = 0;
  const heights = [0, 0];
  const add = (gif: Gif) => {
    // Into the shorter column, so the two stay even.
    const ratio = gif.width && gif.height ? gif.height / gif.width : 1;
    const column = heights[0] <= heights[1] ? 0 : 1;
    heights[column] += ratio;
    const item = make('div', 'gif-item');
    item.tabIndex = 0;
    item.setAttribute('role', 'button');
    item.title = gif.title || 'GIF';
    if (gif.width && gif.height) item.style.aspectRatio = `${gif.width} / ${gif.height}`;
    const image = make('img');
    image.src = gif.preview;
    image.alt = gif.title || 'GIF';
    image.loading = 'lazy';
    image.addEventListener('load', () => item.classList.add('ready'), { once: true });
    image.addEventListener('error', () => item.remove(), { once: true });
    const pick = () => { remember(gif); shut(); choose(gif); };
    item.addEventListener('click', pick);
    item.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); pick(); } });
    item.append(image, favoriteButton(gif));
    columns[column].append(item);
  };
  const load = async () => {
    if (tab !== 'trending' || loading || next === null) return;
    loading = true;
    const mine = version;
    try {
      const answer = await window.launcher.communityRequest('GET', `/v1/gifs?q=${encodeURIComponent(query)}&offset=${next}`) as { gifs: Gif[]; next: number | null };
      if (mine !== version) return;
      answer.gifs.forEach(add);
      next = answer.next;
      status.textContent = next === null && !columns[0].childElementCount ? 'No GIFs found.' : '';
    } catch (error) {
      if (mine !== version) return;
      const text = error instanceof Error ? error.message : String(error);
      status.textContent = /not set up|not found|404/i.test(text)
        ? 'The GIF library is not online yet. Your favourites and recent GIFs still work.'
        : 'GIFs could not be loaded. Check your connection.';
      failed(text);
      next = null;
    } finally {
      if (mine === version) loading = false;
    }
  };
  const show = (nextTab: Tab) => {
    tab = nextTab;
    version += 1;
    loading = false;
    next = 0;
    heights[0] = heights[1] = 0;
    for (const column of columns) column.replaceChildren();
    for (const [key, button] of tabButtons) button.setAttribute('aria-pressed', String(key === tab && !query));
    scroller.scrollTop = 0;
    if (tab === 'trending') {
      label.textContent = query ? `Results for “${query}”` : 'Trending';
      status.textContent = 'Loading…';
      void load();
      return;
    }
    const list = saved(tab === 'favorites' ? FAVORITES_KEY : RECENT_KEY);
    label.textContent = tab === 'favorites' ? 'Favourite GIFs' : 'Sent lately';
    list.forEach(add);
    status.textContent = list.length ? '' : tab === 'favorites' ? 'No favourites yet. Press the star on any GIF to keep it here.' : 'GIFs you send show up here.';
  };
  let typing: ReturnType<typeof setTimeout>;
  input.addEventListener('input', () => {
    clearTimeout(typing);
    typing = setTimeout(() => { query = input.value.trim(); show('trending'); }, 350);
  });
  scroller.addEventListener('scroll', () => { if (scroller.scrollTop + scroller.clientHeight > scroller.scrollHeight - 300) void load(); });
  // Taking a favourite out while looking at the favourites removes it from the list.
  const favoritesChanged = () => { if (tab === 'favorites') show('favorites'); };
  window.addEventListener('gif-favorites', favoritesChanged);

  const outside = (event: MouseEvent) => { if (!element.contains(event.target as Node) && !anchor.contains(event.target as Node)) shut(); };
  const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.stopPropagation(); shut(); } };
  const shut = () => {
    if (openPicker?.element !== element) return;
    openPicker = undefined;
    document.removeEventListener('mousedown', outside, true);
    document.removeEventListener('keydown', escape, true);
    window.removeEventListener('gif-favorites', favoritesChanged);
    element.classList.remove('open');
    anchor.classList.remove('active');
    setTimeout(() => element.remove(), 200);
  };
  close.addEventListener('click', shut);
  document.addEventListener('mousedown', outside, true);
  document.addEventListener('keydown', escape, true);
  openPicker = { element, close: shut };

  (anchor.closest('.chat-composer') ?? anchor.parentElement)?.append(element);
  anchor.classList.add('active');
  requestAnimationFrame(() => element.classList.add('open'));
  input.focus();
  show(tab);
}
