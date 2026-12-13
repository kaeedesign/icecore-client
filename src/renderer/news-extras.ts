/** News → Updates: the dev log of every launcher update. And pictures, GIFs and emoji for news posts. */
import bundled from '../../devlog.json';
import { emojiButton } from './emojis';
import { gifPicker } from './gifs';

type Kind = 'added' | 'improved' | 'fixed' | 'changed' | 'removed';
type Entry = { version: string; date: string; notes: Array<{ kind: Kind; text: string }> };

const GROUPS: Array<[Kind, string]> = [['added', 'New'], ['improved', 'Better'], ['fixed', 'Fixed'], ['changed', 'Changed'], ['removed', 'Gone']];
const number = (version: string) => version.split('.').reduce((sum, part) => sum * 10000 + (Number(part) || 0), 0);

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

function valid(list: unknown): Entry[] {
  if (!Array.isArray(list)) return [];
  return list.filter((entry): entry is Entry => Boolean(entry) && typeof entry.version === 'string' && typeof entry.date === 'string' && Array.isArray(entry.notes))
    .map((entry) => ({ ...entry, notes: entry.notes.filter((note) => note && typeof note.text === 'string' && GROUPS.some(([kind]) => kind === note.kind)) }));
}

/** The server's copy (newest, also for versions this launcher does not have yet), else the one built in. */
let cached: Entry[] | undefined;
async function entries() {
  if (cached) return cached;
  const remote = valid(await (window.launcher?.devlog?.() ?? Promise.resolve(null)).catch(() => null));
  const merged = new Map<string, Entry>();
  for (const entry of [...valid(bundled), ...remote]) merged.set(entry.version, entry);
  cached = [...merged.values()].sort((a, b) => number(b.version) - number(a.version));
  return cached;
}

function card(entry: Entry, appVersion: string, first: boolean) {
  const article = el('article', `devlog-card${first ? ' featured' : ''}`);
  const top = el('div', 'devlog-top');
  const label = el('span', 'devlog-label', 'Dev log');
  const when = new Date(`${entry.date}T12:00:00`);
  const days = Math.round((Date.now() - when.getTime()) / 86_400_000);
  const meta = el('span', 'devlog-meta', `${when.toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' })}${days < 1 ? ' · today' : days === 1 ? ' · yesterday' : days < 14 ? ` · ${days} days ago` : ''}`);
  top.append(label, meta);
  const title = el('h3', 'devlog-title', `Update ${entry.version}`);
  const state = number(entry.version) > number(appVersion) ? el('span', 'devlog-state soon', 'Downloading soon')
    : entry.version === appVersion ? el('span', 'devlog-state now', 'You have this') : undefined;
  if (state) title.append(state);
  article.append(top, title);
  const body = el('div', 'devlog-body');
  for (const [kind, name] of GROUPS) {
    const notes = entry.notes.filter((note) => note.kind === kind);
    if (!notes.length) continue;
    const group = el('section', `devlog-group devlog-${kind}`);
    group.append(el('h4', '', name));
    const list = el('ul');
    for (const note of notes) list.append(el('li', '', note.text));
    group.append(list);
    body.append(group);
  }
  article.append(body);
  // Older updates start folded; the newest is open.
  if (!first && entry.notes.length > 4) {
    body.classList.add('folded');
    const more = el('button', 'news-more', `Show all ${entry.notes.length} changes`);
    more.type = 'button';
    more.addEventListener('click', () => {
      const folded = body.classList.toggle('folded');
      more.textContent = folded ? `Show all ${entry.notes.length} changes` : 'Show less';
    });
    article.append(more);
  }
  return article;
}

export async function renderDevlog(list: HTMLElement, appVersion: string, isShown: () => boolean) {
  list.replaceChildren(el('div', 'news-empty', 'Loading the dev log…'));
  const all = await entries();
  if (!isShown()) return;
  list.replaceChildren(...all.map((entry, index) => card(entry, appVersion, index === 0)));
  if (!all.length) list.append(el('div', 'news-empty', 'No updates written down yet.'));
}

// ---- Pictures, GIFs and emoji in news posts --------------------------------------------------------------------

const MAX_MEDIA = 4;
const MAX_BYTES = 3 * 1024 * 1024;

/** Big photos are made smaller (up to 1600 pixels, WebP) so they fit; GIFs stay as they are. */
async function pictureUrl(file: File): Promise<string> {
  const read = (blob: Blob) => new Promise<string>((done, failed) => {
    const reader = new FileReader();
    reader.onload = () => done(String(reader.result));
    reader.onerror = () => failed(new Error('Could not read that picture.'));
    reader.readAsDataURL(blob);
  });
  if (file.type === 'image/gif') {
    if (file.size > MAX_BYTES) throw new Error('That GIF is over 3 MB.');
    return read(file);
  }
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('That file is not a picture.'); });
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/webp', 0.86));
  if (!blob || blob.size > MAX_BYTES) throw new Error('That picture is too big.');
  return read(blob);
}

export function mediaGrid(media: string[] | undefined) {
  if (!media?.length) return undefined;
  const grid = el('div', `news-media count-${Math.min(media.length, 4)}`);
  for (const source of media) {
    const image = el('img');
    image.src = source;
    image.alt = '';
    image.loading = 'lazy';
    image.addEventListener('click', () => window.open(source, '_blank'));
    grid.append(image);
  }
  return grid;
}

/** The editor's tool row: emoji, GIF and picture buttons, and the picked ones with a remove button. */
export function newsComposer(tools: HTMLElement, preview: HTMLElement, input: HTMLTextAreaElement, say: (text: string) => void) {
  let media: string[] = [];
  const paint = () => {
    preview.replaceChildren(...media.map((source, index) => {
      const item = el('div', 'news-media-item');
      const image = el('img');
      image.src = source;
      image.alt = '';
      const remove = el('button', 'news-media-remove', '×');
      remove.type = 'button';
      remove.title = 'Remove';
      remove.addEventListener('click', () => { media.splice(index, 1); paint(); });
      item.append(image, remove);
      return item;
    }));
    preview.hidden = !media.length;
  };
  const add = (source: string) => {
    if (media.length >= MAX_MEDIA) { say(`Up to ${MAX_MEDIA} pictures or GIFs in one post.`); return; }
    media.push(source);
    paint();
  };
  const file = el('input');
  file.type = 'file';
  file.accept = 'image/png,image/jpeg,image/webp,image/gif';
  file.multiple = true;
  file.hidden = true;
  file.addEventListener('change', async () => {
    for (const picked of [...file.files ?? []]) {
      try { add(await pictureUrl(picked)); } catch (error) { say(error instanceof Error ? error.message : 'Could not add that picture.'); }
    }
    file.value = '';
  });
  const button = (label: string, title: string, action: () => void) => {
    const element = el('button', 'news-tool', label);
    element.type = 'button';
    element.title = title;
    element.addEventListener('click', action);
    return element;
  };
  const gif = button('GIF', 'Add a GIF', () => gifPicker(gif, (picked) => add(`https://media.giphy.com/media/${picked.id}/giphy.webp`), say));
  tools.replaceChildren(emojiButton(input), gif, button('Picture', 'Add pictures', () => file.click()), file);
  // Pasting a picture into the message adds it too.
  input.addEventListener('paste', async (event) => {
    const pictures = [...event.clipboardData?.files ?? []].filter((item) => item.type.startsWith('image/'));
    if (!pictures.length) return;
    event.preventDefault();
    for (const picked of pictures) {
      try { add(await pictureUrl(picked)); } catch (error) { say(error instanceof Error ? error.message : 'Could not add that picture.'); }
    }
  });
  paint();
  return {
    get: () => [...media],
    set: (next: string[] | undefined) => { media = [...next ?? []]; paint(); },
  };
}
