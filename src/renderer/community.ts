import { ArrowDown, Ban, Compass, Flag, Globe, Hash, House, ImagePlus, MessageCircle, Paintbrush, SendHorizontal, Sparkles, Trash2, UserX, Users, createElement, type IconNode } from 'lucide';
import { weeklyBuilds } from './social-extras';
import { startSky } from './sky';
import { favoriteButton, gifFromUrl, gifPicker, type Gif } from './gifs';
import { emojiButton } from './emojis';
import { askConfirm } from './dialog';
import { moderatePlayer, moderationPanel, reportPlayer, showNotice, speakThrough, untilText, type Notice } from './moderation';
import { friendlyError } from '../shared/errors';
type Me = { uuid: string; name: string; plus: boolean; plusUntil: number; plusYears?: number | null; plusSince?: number | null; banned: boolean; admin: boolean; billing: boolean; role?: string | null; bannedUntil?: number | null; banReason?: string | null; mutedUntil?: number | null; muteReason?: string | null; notice?: Notice | null };
/** Administrators and moderators: they see reports and act on players. */
const isTeam = () => Boolean(me?.admin || me?.role === 'moderator');
type State = 'owner' | 'member' | 'invited' | 'requested' | null;
type Privacy = 'open' | 'invite' | 'private';
type GroupSummary = { id: string; tag: string; name: string; about: string; privacy: Privacy; state: State; ownerName: string; active: boolean; members: number; posts: number; color: string | null; icon: string | null };
type Power = 'invite' | 'remove' | 'moderate' | 'edit' | 'ranks';
type Rank = { id: string; name: string; color: string; position: number; permissions: Power[] };
type RankShown = { image: string | null; rank: string | null; rankColor: string | null; plusYears?: number | null };
type Person = { uuid: string; name: string; state: string; rank: string | null };
type Group = { id: string; tag: string; name: string; about: string; privacy: Privacy; state?: State; owner: boolean; shown: boolean; canRead: boolean; members: Person[]; waiting: Person[]; ownerName: string; posts: number; color: string | null; icon: string | null; banner: string | null; created: number; ranks: Rank[]; powers: Power[]; position: number };
type Post = { id: number; channel: string; uuid: string; title: string; body: string; created: number; active: number; score: number; replies: number; pinned: boolean; locked: boolean; name: string; vote: number; groupTag: string | null; groupName: string | null; groupColor: string | null; tags?: string[] } & RankShown;
type FullPost = Post & { mine: boolean; canDelete: boolean };
type Comment = { id: number; parent: number | null; uuid: string; body: string; created: number; score: number; deleted: boolean; name: string; vote: number; mine: boolean; canDelete: boolean } & RankShown;
type Message = { id: number; uuid: string; body: string; created: number; name: string; plus: boolean; tag: string | null; mine: boolean; canDelete: boolean } & RankShown;

const CHAT_REFRESH_MS = 4000;
const DEFAULT_COLOR = '#3b8dff';
const EVERYONE_COLOR = '#8f5cff';
const COLORS = ['#3b8dff', '#1f9d7a', '#8f5cff', '#d0574e', '#e08a2e', '#c94f9b', '#5b6b80'];
const privacyLabels: Record<Privacy, string> = { open: 'Open', invite: 'Invite only', private: 'Private' };

let root: HTMLElement | undefined;
let visible = false;
let administrator = false;
let me: Me | undefined;
let channel = 'community';
let newest = 0;
let loadVersion = 0;
let chatTimer: ReturnType<typeof setTimeout> | undefined;
let searchTimer: ReturnType<typeof setTimeout> | undefined;

function make<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

function makeButton(label: string, className: string, action: () => unknown) {
  const button = make('button', className, label);
  button.type = 'button';
  button.addEventListener('click', () => { void run(button, action); });
  return button;
}

const message = friendlyError;

function notify(text: string) {
  const status = root?.querySelector<HTMLElement>('.community-status');
  if (status) status.textContent = text;
}

async function run(control: HTMLButtonElement, action: () => unknown) {
  control.disabled = true;
  notify('');
  try {
    await action();
  } catch (error) {
    notify(message(error));
  } finally {
    control.disabled = false;
  }
}

const get = <T>(path: string) => window.launcher.communityRequest('GET', path) as Promise<T>;
const post = <T = unknown>(path: string, body?: unknown) => window.launcher.communityRequest('POST', path, body) as Promise<T>;

function field(label: string, control: HTMLElement) {
  const wrapper = make('label', 'community-field');
  wrapper.append(make('span', '', label), control);
  return wrapper;
}

function textInput(placeholder: string, maxLength: number, value = '') {
  const input = make('input', 'text-input');
  input.type = 'text';
  input.placeholder = placeholder;
  input.maxLength = maxLength;
  input.value = value;
  return input;
}

const faces = new Map<string, Promise<HTMLImageElement | undefined>>();

function loadFace(uuid: string) {
  let face = faces.get(uuid);
  if (!face) {
    face = window.launcher.getPlayerSkinUrl(uuid).then((url) => url ? new Promise<HTMLImageElement | undefined>((resolve) => {
      const image = new Image();
      // Loaded as CORS so the face can also be copied out (the game asks for it as a PNG).
      image.crossOrigin = 'anonymous';
      image.onload = () => resolve(image);
      image.onerror = () => resolve(undefined);
      image.src = url;
    }) : undefined).catch(() => undefined);
    faces.set(uuid, face);
    // A changed skin or a failed lookup is picked up later.
    setTimeout(() => faces.delete(uuid), 600000);
    void face.then((image) => { if (!image) setTimeout(() => faces.delete(uuid), 60000); });
  }
  return face;
}

/** The face of a player's skin; the first letter until it is loaded. */
function faceOf(uuid: string, name: string) {
  const element = make('span', 'forum-face', name.slice(0, 1).toUpperCase());
  element.setAttribute('aria-hidden', 'true');
  void loadFace(uuid).then((image) => {
    if (!image) return;
    const canvas = make('canvas');
    canvas.width = canvas.height = 32;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.imageSmoothingEnabled = false;
    context.drawImage(image, 8, 8, 8, 8, 0, 0, 32, 32);
    // Old small skins often have a solid black hat that the game does not draw.
    if (image.height >= 64) context.drawImage(image, 40, 8, 8, 8, 0, 0, 32, 32);
    element.replaceChildren(canvas);
  });
  return element;
}

function rankBadge(name: string, color: string) {
  const badge = make('span', 'forum-rank', name);
  badge.style.setProperty('--group', color);
  return badge;
}

/** The IceCore + icon; its plus has another colour for every year without a break. */
function plusIcon(years: number | null | undefined) {
  if (years === null || years === undefined) return undefined;
  const level = Math.max(0, Math.min(6, Math.floor(Number(years) || 0)));
  const icon = make('img', 'plus-icon');
  icon.src = `./plus/icecore-plus-${level}.png`;
  icon.alt = 'IceCore +';
  icon.title = level ? `IceCore + for ${level}+ year${level > 1 ? 's' : ''}` : 'IceCore +';
  return icon;
}

function author(uuid: string, name: string, tag: 'b' | 'span' = 'b', rank?: { rank: string | null; rankColor: string | null; plusYears?: number | null }) {
  const element = make('span', 'forum-author');
  const plus = plusIcon(rank?.plusYears);
  element.append(faceOf(uuid, name), ...(plus ? [plus] : []), make(tag, '', name));
  if (rank?.rank) element.append(rankBadge(rank.rank, rank.rankColor ?? DEFAULT_COLOR));
  return element;
}

function privacySelect(value: Privacy) {
  const select = make('select');
  for (const [key, label] of [['open', 'Open: anyone can join'], ['invite', 'Invite only: ask to join'], ['private', 'Private: hidden, only invited players']]) {
    const option = make('option', '', label);
    option.value = key;
    select.append(option);
  }
  select.value = value;
  return select;
}

let pendingPost: number | undefined;

/** Opens a discussion the next time the page opens, for links from the Play page. */
export function openCommunityPost(id: number) {
  pendingPost = id;
}

/** A few lively discussions for the Play page; nothing when Community cannot be reached. */
export async function communityHighlights(limit = 4): Promise<Post[]> {
  if (!await window.launcher.isCommunityConfigured()) return [];
  const { posts } = await get<{ posts: Post[] }>('/v1/feed?sort=hot&page=0');
  return posts.slice(0, limit);
}

/** Posts a screenshot to Everyone, tagged #screenshots. Pictures need IceCore +, as everywhere in Community. */
export async function shareToCommunity(file: File, title: string) {
  if (!await window.launcher.isCommunityConfigured()) throw new Error('Community is not open yet.');
  const account = await get<Me>('/v1/me');
  if (account.banned) throw new Error('You cannot write in the community.');
  if (!account.plus) throw new Error('Sharing pictures needs IceCore +. You can get it on the Community page.');
  const image = await uploadPicture(file, 1600, 1600, false);
  const { id } = await post<{ id: number }>('/v1/posts/community', { title, body: '', tags: ['screenshots'], image });
  return id;
}

/** Posts a clip from Gallery to Everyone, tagged #clips. Clips need IceCore +, like pictures. */
export async function shareClipToCommunity(clipId: string, title: string) {
  if (!await window.launcher.isCommunityConfigured()) throw new Error('Community is not open yet.');
  const account = await get<Me>('/v1/me');
  if (account.banned) throw new Error('You cannot write in the community.');
  if (!account.plus && !account.admin) throw new Error('Sharing clips needs IceCore +. You can get it on the Community page.');
  const image = await window.launcher.uploadClipToCommunity(clipId);
  const { id } = await post<{ id: number }>('/v1/posts/community', { title, body: '', tags: ['clips'], image });
  return id;
}

/** How many years of IceCore + the player has and since when, or undefined without it (or without Community). */
export async function myPlus(): Promise<{ years: number; since?: number } | undefined> {
  if (!await window.launcher.isCommunityConfigured()) return undefined;
  const account = await get<Me>('/v1/me');
  if (!account.plus) return undefined;
  return { years: account.plusYears ?? 0, ...(account.plusSince ? { since: account.plusSince } : {}) };
}

export { plusIcon, faceOf, ago, loadFace };
export type { Post as CommunityPost };

/** Called when the player opens or leaves the page. Nothing runs while it is closed. */
export function setCommunityVisible(shown: boolean, isAdministrator: boolean) {
  visible = shown;
  administrator = isAdministrator;
  clearTimeout(chatTimer);
  if (!shown) { liveChat = undefined; void window.launcher?.communityLive?.(undefined).catch(() => undefined); }
  if (shown) void start();
}

async function start() {
  root = document.getElementById('communityRoot') ?? undefined;
  if (!root) return;
  const version = ++loadVersion;
  root.replaceChildren(make('p', 'community-empty', 'Loading…'));
  try {
    if (!await window.launcher.isCommunityConfigured()) {
      renderUnavailable(administrator ? 'The Community server is not running yet. Set it up once: the steps are in community-server/README.md.' : 'Community is not open yet. Come back soon!');
      return;
    }
    const account = await get<Me>('/v1/me');
    if (version !== loadVersion || !visible) return;
    me = account;
    speakThrough(notify);
    showNotice(account.notice);
    renderPage();
    await loadGroups();
    const asked = pendingPost;
    pendingPost = undefined;
    if (version === loadVersion && visible) await (asked ? showPost(asked) : showFeed());
  } catch (error) {
    if (version === loadVersion) renderUnavailable(message(error));
  }
}

function renderUnavailable(text: string) {
  if (!root) return;
  const panel = make('section', 'content-panel community-unavailable');
  panel.append(make('p', '', text), makeButton('Try again', 'tiny-action', start));
  root.replaceChildren(panel);
  if (administrator) root.append(serverPanel());
}

function serverPanel() {
  const panel = make('details', 'content-panel community-server');
  const address = textInput('https://icecore-community.example.workers.dev', 512);
  const save = makeButton('Save', 'tiny-action', async () => {
    await window.launcher.saveSettings({ communityServerUrl: address.value.trim() });
    await start();
  });
  panel.append(make('summary', '', 'Server address (administrator)'), field('Address', address), save, make('p', 'community-status'));
  void window.launcher.getBootstrap().then(({ settings }) => { address.value ||= settings.communityServerUrl ?? ''; });
  return panel;
}

function renderPage() {
  if (!root || !me) return;
  const status = make('p', 'community-status');
  status.setAttribute('role', 'status');
  const layout = make('div', 'forum');
  layout.append(make('nav', 'forum-side content-panel'), make('div', 'forum-main'));
  root.replaceChildren(discoveryBanner(), ...(me.plus ? [] : [renderPlus(me)]), status, layout);
  if (administrator) root.append(serverPanel());
}

/** The big banner on top: what Community is for and quick ways in. */
function discoveryBanner() {
  const banner = make('section', 'discovery');
  const glow = make('div', 'discovery-glow');
  glow.setAttribute('aria-hidden', 'true');
  // Shooting stars falling to the bottom right and fireworks in the theme colours, drawn on a canvas (sky.ts).
  const sky = make('div', 'discovery-sky');
  sky.setAttribute('aria-hidden', 'true');
  const canvas = make('canvas', 'discovery-canvas');
  sky.append(canvas);
  startSky(canvas);
  for (let index = 0; index < 26; index++) {
    const twinkle = make('span', 'twinkle');
    twinkle.style.setProperty('--x', `${Math.random() * 100}%`);
    twinkle.style.setProperty('--y', `${Math.random() * 100}%`);
    twinkle.style.setProperty('--delay', `${(Math.random() * 4).toFixed(2)}s`);
    twinkle.style.setProperty('--size', `${(1 + Math.random() * 1.8).toFixed(1)}px`);
    sky.append(twinkle);
  }
  banner.append(sky);
  const text = make('div', 'discovery-text');
  const kicker = make('span', 'discovery-kicker');
  kicker.append(createElement(Sparkles, { width: 14, height: 14, strokeWidth: 2.2, 'aria-hidden': 'true' }), document.createTextNode('ICECORE COMMUNITY'));
  text.append(kicker, make('h2', '', 'Discovery'), make('p', '', 'Find your people. Show off your builds, share modpacks, ask for help and team up with players who play just like you.'));
  const actions = make('div', 'discovery-actions');
  const action = (icon: IconNode, label: string, go: () => unknown, primary = false) => {
    const button = makeButton('', primary ? 'primary-small discovery-button' : 'tiny-action discovery-button', go);
    button.append(createElement(icon, { width: 15, height: 15, strokeWidth: 2.2, 'aria-hidden': 'true' }), document.createTextNode(label));
    return button;
  };
  actions.append(action(MessageCircle, 'Start a discussion', () => writePost('community'), true), action(Users, 'Find groups', showDiscover));
  text.append(actions);
  banner.append(glow, text);
  return banner;
}

// ---- Hashtags

/** Offered while typing before anyone has used them. */
const STARTER_TAGS = ['fyp', 'builds', 'survival', 'modpack', 'mods', 'pvp', 'redstone', 'showcase', 'help', 'question', 'shaders', 'skins', 'hardcore', 'minigames', 'event', 'lookingforgroup'];
type TagHit = { tag: string; uses: number };
const tagCache = new Map<string, Promise<TagHit[]>>();

/** Hashtags that start with the given letters (all of them for none): the server's most used first, then the starters. */
function findTags(start: string) {
  const key = start.toLowerCase();
  let found = tagCache.get(key);
  if (!found) {
    found = get<{ tags: TagHit[] }>(`/v1/hashtags?prefix=${encodeURIComponent(key)}`)
      .then(({ tags }) => tags).catch(() => [] as TagHit[])
      .then((used) => {
        const known = new Set(used.map((hit) => hit.tag));
        return [...used, ...STARTER_TAGS.filter((tag) => tag.startsWith(key) && !known.has(tag)).map((tag) => ({ tag, uses: 0 }))].slice(0, 8);
      });
    tagCache.set(key, found);
    setTimeout(() => tagCache.delete(key), 60000);
  }
  return found;
}

const postsText = (uses: number) => (uses >= 1000 ? `${(uses / 1000).toFixed(uses >= 10000 ? 0 : 1)}K posts` : uses ? `${uses} post${uses === 1 ? '' : 's'}` : 'New');

function tagChip(tag: string) {
  const chip = makeButton(`#${tag}`, 'forum-hashtag', () => showTag(tag));
  chip.title = `Discussions with #${tag}`;
  return chip;
}

/**
 * Hashtags fill in while typing, as on TikTok or YouTube: "#" alone shows the popular ones, more letters narrow the
 * list. The chosen one is filled in after the caret with the added letters selected, so typing on replaces them.
 * ↑ ↓ move through the list, Tab, Enter or → keep the tag, Escape closes the list. In texts only words starting with # count.
 */
function hashtagAssist(input: HTMLInputElement | HTMLTextAreaElement, needsHash: boolean) {
  const wrapper = make('div', 'hashtag-assist');
  const list = make('div', 'hashtag-list');
  list.setAttribute('role', 'listbox');
  list.hidden = true;
  let turn = 0;
  let hits: TagHit[] = [];
  let chosen = 0;
  let typed = '';
  const word = () => {
    const end = input.selectionStart ?? input.value.length;
    const before = input.value.slice(0, end);
    const match = (needsHash ? /(?:^|[^\p{L}\p{N}_])#([\p{L}\p{N}_]{0,24})$/u : /#?([\p{L}\p{N}_]{1,24})$/u).exec(before);
    return match ? { start: end - match[1].length, typed: match[1], end } : undefined;
  };
  const close = () => { list.hidden = true; list.replaceChildren(); hits = []; };
  const put = (tag: string) => {
    const found = word();
    if (!found) return;
    const after = input.value.slice(input.selectionEnd ?? found.end);
    const rest = after.replace(/^[\p{L}\p{N}_]*/u, '');
    input.value = input.value.slice(0, found.start) + tag + (rest.startsWith(' ') ? rest : ` ${rest}`);
    const caret = found.start + tag.length + 1;
    input.setSelectionRange(caret, caret);
    close();
    input.focus();
  };
  /** The highlighted tag, filled in after what was typed, the added part selected. */
  const preview = (allowed: boolean) => {
    const hit = hits[chosen];
    const start = input.selectionStart ?? 0;
    const end = input.selectionEnd ?? start;
    if (!allowed || !hit || !hit.tag.startsWith(typed.toLowerCase())) return;
    input.setRangeText(hit.tag.slice(typed.length), start, end, 'select');
  };
  const draw = () => {
    list.replaceChildren(...hits.map((hit, index) => {
      const option = make('button', 'hashtag-option');
      option.type = 'button';
      option.setAttribute('role', 'option');
      option.setAttribute('aria-selected', String(index === chosen));
      const name = make('span', 'hashtag-name');
      const strong = make('b', '', `#${hit.tag.slice(0, typed.length)}`);
      name.append(strong, document.createTextNode(hit.tag.slice(typed.length)));
      option.append(name, make('small', 'hashtag-uses', postsText(hit.uses)));
      // Keeps the focus in the text, so the caret is still known.
      option.addEventListener('mousedown', (press) => { press.preventDefault(); put(hit.tag); });
      option.addEventListener('mouseenter', () => {
        if (chosen === index) return;
        chosen = index;
        draw();
        preview(true);
      });
      return option;
    }));
    if (!typed && hits.length) list.prepend(make('div', 'hashtag-heading', 'Popular hashtags'));
    list.hidden = !hits.length;
  };
  input.addEventListener('input', (event) => {
    const found = word();
    const mine = ++turn;
    if (!found) return close();
    const deleting = (event as InputEvent).inputType?.startsWith('delete');
    void findTags(found.typed).then((tags) => {
      if (mine !== turn) return;
      typed = found.typed;
      hits = tags.filter((hit) => hit.tag.startsWith(typed.toLowerCase())).slice(0, 7);
      chosen = 0;
      draw();
      // Not while deleting, or Backspace could never shorten it; nothing to fill in after "#" alone.
      preview(!deleting && Boolean(typed) && input.selectionStart === input.selectionEnd && input.selectionEnd === found.end);
    });
  });
  (input as HTMLInputElement).addEventListener('keydown', (event) => {
    const open = !list.hidden && hits.length > 0;
    if (open && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault();
      chosen = (chosen + (event.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length;
      draw();
      preview(true);
      return;
    }
    const filled = input.selectionStart !== input.selectionEnd;
    if (open && (event.key === 'Tab' || event.key === 'Enter' || (event.key === 'ArrowRight' && filled))) {
      event.preventDefault();
      put(hits[chosen].tag);
    } else if (filled && event.key === ' ') {
      event.preventDefault();
      const end = input.selectionEnd ?? input.value.length;
      if (input.value[end] !== ' ') input.setRangeText(' ', end, end, 'end');
      else input.setSelectionRange(end + 1, end + 1);
      close();
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();
      if (filled) input.setRangeText('', input.selectionStart ?? 0, input.selectionEnd ?? 0, 'end');
      close();
    }
  });
  input.addEventListener('blur', () => setTimeout(close, 120));
  input.replaceWith(wrapper);
  wrapper.append(input, list);
  return wrapper;
}

async function showTag(tag: string) {
  const view = openPlace(`tag:${tag}`);
  if (!view) return;
  const head = make('div', 'forum-head content-panel');
  const row = make('div', 'community-row');
  const title = make('h3', 'forum-tag-title');
  title.append(createElement(Hash, { width: 20, height: 20, strokeWidth: 2.4, 'aria-hidden': 'true' }), document.createTextNode(tag));
  row.append(title, makeButton('← Home', 'tiny-action', showFeed));
  head.append(row, make('p', 'community-about', `Discussions with #${tag} from everyone and from your groups.`));
  const list = postList(`/v1/feed?tag=${encodeURIComponent(tag)}`, true, view.isOpen);
  view.main.replaceChildren(head, list.area);
  await list.load();
}

/** The offer for players without IceCore +. With it, the left side shows the state instead. */
function renderPlus(account: Me) {
  const panel = make('section', 'content-panel community-plus');
  const text = make('div');
  text.append(make('strong', '', 'IceCore +'), make('p', '', 'Send images and GIFs, give your groups a picture and a banner, and get a plus before your name that changes colour every year. Writing and groups are free for everyone. 19.99 zł per month, cancel any time.'));
  panel.append(text, makeButton('Get IceCore +', 'primary-small', async () => {
    await window.launcher.openCommunityBilling('checkout');
    notify('Finish the payment in your browser, then press Refresh.');
  }), makeButton('Refresh', 'tiny-action', start));
  if (account.billing) panel.append(makeButton('Manage', 'tiny-action', () => window.launcher.openCommunityBilling('portal')));
  return panel;
}

// ---- Left side: where the player can go

let place = 'feed';
let groups: GroupSummary[] = [];

const count = (amount: number, word: string) => `${amount} ${word}${amount === 1 ? '' : 's'}`;

function picture(url: string, className: string) {
  const image = make('img', className);
  image.alt = '';
  image.addEventListener('error', () => image.remove());
  image.src = url;
  return image;
}

/** A colored tile with a drawn sign, for the pages that are not groups. */
function signTile(sign: IconNode, color: string, size = '') {
  const element = make('span', `forum-tile sign ${size}`);
  element.append(createElement(sign, { width: size ? 34 : 17, height: size ? 34 : 17, strokeWidth: 2.1, 'aria-hidden': 'true' }));
  element.style.setProperty('--group', color);
  return element;
}

function tile(tag: string, color: string | null | undefined, size = '', icon?: string | null) {
  const element = make('span', `forum-tile ${size}`, tag);
  if (icon) element.append(picture(icon, ''));
  element.style.setProperty('--group', color ?? DEFAULT_COLOR);
  return element;
}

const listGroups = async (search = '') => (await get<{ groups: GroupSummary[] }>(`/v1/groups?search=${encodeURIComponent(search.trim().slice(0, 40))}`)).groups;

async function loadGroups() {
  groups = await listGroups();
  renderSide();
}

function renderSide() {
  const side = root?.querySelector('.forum-side');
  if (!side) return;
  const entry = (key: string, icon: HTMLElement, label: string, note: string, action: () => unknown) => {
    const button = makeButton('', 'forum-link', action);
    const text = make('span', 'forum-link-text');
    text.append(make('b', '', label));
    if (note) text.append(make('small', '', note));
    button.append(icon, text);
    if (place === key) button.setAttribute('aria-current', 'true');
    return button;
  };
  const items: HTMLElement[] = [
    entry('feed', signTile(House, '#3b8dff'), 'Home', '', showFeed),
    entry('community', signTile(Globe, EVERYONE_COLOR), 'Everyone', '', () => showHub('community')),
    entry('discover', signTile(Compass, '#1f9d7a'), 'Find groups', '', showDiscover),
  ];
  if (isTeam()) items.push(entry('reports', signTile(Flag, '#d0574e'), 'Moderation', '', showReports));
  const heading = make('div', 'forum-side-heading');
  heading.append(make('span', '', 'Your groups'), makeButton('+ New', 'tiny-action', showCreate));
  items.push(heading);
  const mine = groups.filter((group) => group.state);
  for (const group of mine) {
    const note = group.state === 'invited' ? 'You are invited' : group.state === 'requested' ? 'Waiting for the owner' : count(group.members, 'member');
    items.push(entry(group.id, tile(group.tag, group.color, '', group.icon), group.name, note, () => showHub(group.id)));
  }
  if (!mine.length) items.push(make('p', 'community-empty', 'You are not in a group yet.'));
  if (me?.plus) {
    const plus = make('div', 'forum-side-plus');
    const name = make('b', '', 'IceCore +');
    const icon = plusIcon(me.plusYears ?? 0);
    plus.append(...(icon ? [icon] : []), name, make('span', '', me.admin ? 'Administrator' : `until ${new Date(me.plusUntil).toLocaleDateString()}`));
    if (me.billing) plus.append(makeButton('Manage', 'community-link', () => window.launcher.openCommunityBilling('portal')));
    items.push(plus);
  }
  side.replaceChildren(...items);
}

/** Opens a new place in the middle. Anything still loading for the old place is dropped. */
function openPlace(key: string) {
  clearTimeout(chatTimer);
  liveChat = undefined;
  void window.launcher?.communityLive?.(undefined).catch(() => undefined);
  clearTimeout(searchTimer);
  const version = ++loadVersion;
  place = key;
  renderSide();
  const main = root?.querySelector<HTMLElement>('.forum-main');
  return main ? { main, isOpen: () => version === loadVersion && visible && main.isConnected } : undefined;
}

// ---- Discussions

type Sort = 'hot' | 'new' | 'top';
let sort: Sort = 'hot';

function ago(time: number) {
  const minutes = Math.max(0, Math.floor((Date.now() - time) / 60000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} h ago`;
  if (minutes < 43200) return `${Math.floor(minutes / 1440)} d ago`;
  return new Date(time).toLocaleDateString();
}

function voteBox(kind: 'post' | 'comment', item: { id: number; score: number; vote: number }) {
  const box = make('div', 'forum-vote');
  const score = make('b');
  const voteButton = (value: 1 | -1, icon: string, label: string) => {
    const button = makeButton(icon, 'forum-vote-button', async () => {
      const next = item.vote === value ? 0 : value;
      item.score = (await post<{ score: number }>(`/v1/${kind}/${item.id}/vote`, { value: next })).score;
      item.vote = next;
      update();
    });
    button.setAttribute('aria-label', label);
    return button;
  };
  const up = voteButton(1, '▲', 'Vote up');
  const down = voteButton(-1, '▼', 'Vote down');
  const update = () => {
    score.textContent = String(item.score);
    up.setAttribute('aria-pressed', String(item.vote === 1));
    down.setAttribute('aria-pressed', String(item.vote === -1));
  };
  update();
  box.append(up, score, down);
  return box;
}

function tagRow(tags: string[]) {
  const row = make('div', 'forum-hashtags');
  row.append(...tags.map((tag) => tagChip(tag)));
  return row;
}

function postCard(entry: Post, showGroup: boolean) {
  const card = make('article', 'forum-post content-panel');
  card.dataset.post = String(entry.id);
  const text = make('div', 'forum-post-text');
  const meta = make('div', 'forum-meta');
  if (entry.pinned && !showGroup) meta.append(make('span', 'forum-badge', 'Pinned'));
  if (entry.locked) meta.append(make('span', 'forum-badge', 'Locked'));
  if (showGroup) {
    const link = makeButton(entry.groupName ? `[${entry.groupTag}] ${entry.groupName}` : 'Everyone', 'forum-meta-group', () => showHub(entry.channel));
    link.style.setProperty('--group', entry.groupName ? entry.groupColor ?? DEFAULT_COLOR : EVERYONE_COLOR);
    meta.append(link);
  }
  meta.append(author(entry.uuid, entry.name, 'b', entry), make('span', '', ago(entry.created)));
  text.append(meta, makeButton(entry.title, 'forum-post-title', () => showPost(entry.id)));
  if (entry.body) text.append(make('p', 'forum-post-body', entry.body));
  if (entry.image) text.append(attached(entry.image));
  if (entry.tags?.length) text.append(tagRow(entry.tags));
  text.append(make('div', 'forum-meta', `${count(entry.replies, 'comment')}${entry.replies ? ` · last activity ${ago(entry.active)}` : ''}`));
  card.append(voteBox('post', entry), text);
  return card;
}

/** A list of discussions with sorting and "Show more". */
function postList(path: string, showGroup: boolean, isOpen: () => boolean) {
  const area = make('div', 'forum-posts');
  const tabs = make('div', 'forum-sort');
  const list = make('div', 'forum-post-list');
  let page = 0;
  let turn = 0;
  const load = async () => {
    const mine = turn;
    const { posts, more } = await get<{ posts: Post[]; more: boolean }>(`${path}${path.includes('?') ? '&' : '?'}sort=${sort}&page=${page}`);
    if (mine !== turn || !isOpen()) return;
    list.querySelector('.forum-more')?.remove();
    if (page === 0) list.replaceChildren();
    for (const entry of posts) if (!list.querySelector(`[data-post="${entry.id}"]`)) list.append(postCard(entry, showGroup));
    if (!list.childElementCount) list.append(make('p', 'community-empty', 'Nothing here yet. Start the first discussion!'));
    if (more && page < 40) list.append(makeButton('Show more', 'tiny-action forum-more', async () => {
      page++;
      try {
        await load();
      } catch (error) {
        page--;
        throw error;
      }
    }));
  };
  const choose = async (next: Sort) => {
    sort = next;
    page = 0;
    turn++;
    for (const button of tabs.querySelectorAll('button')) button.setAttribute('aria-pressed', String(button.dataset.sort === next));
    list.replaceChildren(make('p', 'community-empty', 'Loading…'));
    const mine = turn;
    try {
      await load();
    } catch (error) {
      if (mine === turn && isOpen()) list.replaceChildren(make('p', 'community-empty', message(error)), makeButton('Try again', 'tiny-action forum-back', () => choose(sort)));
    }
  };
  for (const [key, label] of [['hot', 'Hot'], ['new', 'New'], ['top', 'Top']] as const) {
    const button = makeButton(label, 'forum-sort-button', () => choose(key));
    button.dataset.sort = key;
    tabs.append(button);
  }
  area.append(tabs, list);
  return { area, load: () => choose(sort) };
}

async function showFeed() {
  const view = openPlace('feed');
  if (!view) return;
  const head = make('div', 'forum-head content-panel');
  head.append(make('h3', '', 'Home'), make('p', 'community-about', 'New discussions from everyone and from your groups.'));
  const list = postList('/v1/feed', true, view.isOpen);
  view.main.replaceChildren(head, list.area);
  void weeklyBuilds((id) => openCommunityPost(id)).then((section) => { if (section && head.isConnected) head.after(section); });
  await list.load();
}

/** A text box that grows with what is written, up to `most` pixels. */
function grow(box: HTMLTextAreaElement, most: number) {
  const fit = () => { box.style.height = 'auto'; box.style.height = `${Math.min(most, box.scrollHeight)}px`; };
  box.addEventListener('input', fit);
  requestAnimationFrame(fit);
}

/** A GIF picked for a post or comment, shown small with a button to take it away. */
function gifChoice(holder: HTMLElement) {
  let chosen: Gif | undefined;
  const set = (gif?: Gif) => {
    chosen = gif;
    holder.replaceChildren();
    holder.hidden = !gif;
    if (!gif) return;
    const image = make('img', 'compose-gif');
    image.src = gif.preview;
    image.alt = 'GIF';
    const remove = make('button', 'compose-gif-remove');
    remove.type = 'button';
    remove.setAttribute('aria-label', 'Remove the GIF');
    remove.textContent = '×';
    remove.addEventListener('click', () => set());
    holder.append(image, remove);
  };
  set();
  return { set, value: () => (chosen ? { gif: chosen.id } : {}), chosen: () => Boolean(chosen) };
}

function writePost(channelId: string) {
  const view = openPlace(channelId);
  if (!view) return;
  const panel = make('section', 'content-panel compose-card chat-composer');
  const head = make('div', 'compose-head');
  if (me) head.append(faceOf(me.uuid, me.name));
  const who = make('div', 'compose-who');
  who.append(make('b', '', 'New discussion'), make('small', '', me ? `Posting as ${me.name}` : ''));
  head.append(who);
  const title = textInput('Give it a title', 120);
  title.classList.add('compose-title');
  const body = make('textarea', 'text-input compose-body');
  body.maxLength = 5000;
  body.rows = 4;
  body.placeholder = 'What do you want to share? Add hashtags like #builds';
  grow(body, 420);
  const attach = attachment(body, '');
  const gifHolder = make('div', 'compose-gif-holder');
  const gif = gifChoice(gifHolder);
  const tools = make('div', 'compose-tools');
  const gifButton = make('button', 'chat-gif', 'GIF');
  gifButton.type = 'button';
  gifButton.title = 'GIFs';
  gifButton.addEventListener('click', () => gifPicker(gifButton, (picked) => gif.set(picked), (text) => notify(text)));
  const counter = make('small', 'compose-count', '0 / 5000');
  body.addEventListener('input', () => { counter.textContent = `${body.value.length} / 5000`; });
  const send = makeButton('', 'chat-send compose-post', async () => {
    const { id } = await post<{ id: number }>(`/v1/posts/${channelId}`, { title: title.value, body: body.value, ...(gif.chosen() ? gif.value() : await attach.value()) });
    await showPost(id);
  });
  send.append(createElement(SendHorizontal, { width: 16, height: 16, 'aria-hidden': 'true' }), make('span', '', 'Post'));
  tools.append(attach.element, emojiButton(body), gifButton, make('span', 'compose-space'), counter, makeButton('Cancel', 'tiny-action', () => showHub(channelId)), send);
  panel.append(head, title, body, gifHolder, tools);
  // Typing # starts a hashtag; it fills in from the ones players use.
  hashtagAssist(title, true);
  hashtagAssist(body, true);
  view.main.replaceChildren(panel);
  title.focus();
}

async function showPost(id: number) {
  const view = openPlace(place);
  if (!view) return;
  const { post: entry, comments, moderator, member } = await get<{ post: FullPost; comments: Comment[]; moderator: boolean; member: boolean }>(`/v1/post/${id}`);
  if (!view.isOpen()) return;
  place = entry.channel;
  renderSide();
  const reload = () => showPost(id);
  const act = (action: string) => async () => { await post(`/v1/post/${id}/${action}`); await reload(); };
  const canWrite = Boolean(me && !me.banned && member && !entry.locked);

  const back = makeButton(`← ${entry.groupName ?? 'Everyone'}`, 'tiny-action forum-back', () => showHub(entry.channel));
  const panel = make('section', 'content-panel forum-post forum-open');
  const text = make('div', 'forum-post-text');
  const meta = make('div', 'forum-meta');
  if (entry.pinned) meta.append(make('span', 'forum-badge', 'Pinned'));
  if (entry.locked) meta.append(make('span', 'forum-badge', 'Locked'));
  meta.append(author(entry.uuid, entry.name, 'b', entry), make('span', '', ago(entry.created)));
  text.append(meta, make('h3', '', entry.title));
  if (entry.body) text.append(make('p', 'forum-full-text', entry.body));
  if (entry.image) text.append(attached(entry.image));
  if (entry.tags?.length) text.append(tagRow(entry.tags));
  const actions = make('div', 'forum-actions');
  if (moderator) actions.append(makeButton(entry.pinned ? 'Unpin' : 'Pin', 'tiny-action', act('pin')), makeButton(entry.locked ? 'Unlock' : 'Lock', 'tiny-action', act('lock')));
  if (entry.canDelete) {
    actions.append(makeButton('Delete', 'tiny-action danger', async () => {
      if (!await askConfirm('Delete this discussion?', 'Delete', true)) return;
      await post(`/v1/post/${id}/delete`);
      await showHub(entry.channel);
    }));
  }
  if (!entry.mine) {
    actions.append(makeButton('Report', 'tiny-action', async () => {
      await post(`/v1/post/${id}/report`);
      notify('Thank you. The discussion was reported.');
    }));
    if (isTeam()) actions.append(banButton(entry.uuid, entry.name, 'tiny-action'));
  }
  text.append(actions);
  panel.append(voteBox('post', entry), text);

  const talk = make('section', 'content-panel forum-comments');
  talk.append(make('h3', '', count(entry.replies, 'comment')));
  if (canWrite) talk.append(commentForm(id, null, reload));
  else {
    const reason = entry.locked ? 'This discussion is locked.' : me?.banned ? 'You cannot write in the community.' : me?.mutedUntil && me.mutedUntil > Date.now() ? `You are muted ${untilText(me.mutedUntil)}.` : !member ? 'Join this group to write here.' : 'You cannot write here.';
    talk.append(make('p', 'community-empty', reason));
  }
  const answers = new Map<number | null, Comment[]>();
  for (const comment of comments) answers.set(comment.parent, [...answers.get(comment.parent) ?? [], comment]);
  const branch = (parent: number | null, depth: number): HTMLElement[] => (answers.get(parent) ?? []).flatMap((comment) => {
    const below = branch(comment.id, depth + 1);
    if (comment.deleted && !below.length) return [];
    const element = make('div', 'forum-comment');
    element.append(commentRow(comment, id, canWrite, reload));
    if (below.length) {
      // Very deep answers stay at the same level so the text does not get too narrow.
      const children = make('div', depth < 5 ? 'forum-answers' : 'forum-comment');
      children.append(...below);
      element.append(children);
    }
    return [element];
  });
  talk.append(...branch(null, 0));
  view.main.replaceChildren(back, panel, talk);
}

function banButton(uuid: string, name: string, className: string) {
  return makeButton('Moderate', className, () => moderatePlayer(uuid, name, Boolean(me?.admin)));
}

/** Writing a comment looks like the chat: your head, a box that grows, a picture, a GIF and send. */
function commentForm(id: number, parent: number | null, done: () => unknown) {
  const form = make('div', 'chat-composer comment-composer');
  const input = make('textarea', 'text-input');
  input.maxLength = 2000;
  input.rows = 1;
  input.placeholder = parent === null ? 'Write a comment' : 'Write an answer';
  input.setAttribute('aria-label', input.placeholder);
  grow(input, 220);
  const attach = attachment(input, '');
  const gifHolder = make('div', 'compose-gif-holder');
  const gif = gifChoice(gifHolder);
  const gifButton = make('button', 'chat-gif', 'GIF');
  gifButton.type = 'button';
  gifButton.title = 'GIFs';
  gifButton.addEventListener('click', () => gifPicker(gifButton, (picked) => gif.set(picked), (text) => notify(text)));
  const send = makeButton('', 'chat-send', async () => {
    if (!input.value.trim() && !attach.chosen() && !gif.chosen()) return;
    await post(`/v1/post/${id}/comment`, { body: input.value, ...(gif.chosen() ? gif.value() : await attach.value()), ...(parent === null ? {} : { parent }) });
    await done();
  });
  send.title = parent === null ? 'Comment' : 'Answer';
  send.setAttribute('aria-label', send.title);
  send.append(createElement(SendHorizontal, { width: 16, height: 16, 'aria-hidden': 'true' }));
  input.addEventListener('keydown', (event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); send.click(); } });
  const box = make('div', 'chat-box');
  if (me) box.append(faceOf(me.uuid, me.name));
  box.append(input, attach.element, emojiButton(input), gifButton, send);
  form.append(gifHolder, box);
  return form;
}

function commentRow(comment: Comment, postId: number, canWrite: boolean, reload: () => unknown) {
  const row = make('div', 'forum-comment-row');
  if (comment.deleted) {
    row.append(make('p', 'community-empty', 'This comment was deleted.'));
    return row;
  }
  const text = make('div', 'forum-post-text');
  const meta = make('div', 'forum-meta');
  meta.append(author(comment.uuid, comment.name, 'b', comment), make('span', '', ago(comment.created)));
  const actions = make('div', 'forum-actions');
  if (canWrite) {
    actions.append(makeButton('Answer', 'forum-text-button', () => {
      if (text.querySelector('textarea')) return;
      const form = commentForm(postId, comment.id, reload);
      text.append(form);
      form.querySelector('textarea')?.focus();
    }));
  }
  if (comment.canDelete) {
    actions.append(makeButton('Delete', 'forum-text-button', async () => {
      if (!await askConfirm('Delete this comment?', 'Delete', true)) return;
      await post(`/v1/comment/${comment.id}/delete`);
      await reload();
    }));
  }
  if (!comment.mine) {
    actions.append(makeButton('Report', 'forum-text-button', async () => {
      await post(`/v1/comment/${comment.id}/report`);
      notify('Thank you. The comment was reported.');
    }));
    if (isTeam()) actions.append(banButton(comment.uuid, comment.name, 'forum-text-button'));
  }
  text.append(meta);
  if (comment.body) text.append(make('p', 'forum-full-text', comment.body));
  if (comment.image) text.append(attached(comment.image));
  text.append(actions);
  row.append(voteBox('comment', comment), text);
  return row;
}

// ---- Groups

async function showDiscover() {
  const view = openPlace('discover');
  if (!view) return;
  const head = make('div', 'forum-head content-panel');
  const search = textInput('Search by name or tag', 40);
  search.setAttribute('aria-label', 'Search groups');
  const row = make('div', 'community-row');
  row.append(make('h3', '', 'Find groups'), makeButton('New group', 'primary-small', showCreate));
  head.append(row, search);
  const grid = make('div', 'forum-grid');
  let turn = 0;
  const load = async () => {
    const mine = ++turn;
    const found = await listGroups(search.value);
    if (mine !== turn || !view.isOpen()) return;
    grid.replaceChildren(...found.map((group) => {
      const card = makeButton('', 'forum-group-card', () => showHub(group.id));
      card.style.setProperty('--group', group.color ?? DEFAULT_COLOR);
      const text = make('span', 'forum-link-text');
      text.append(make('b', '', group.name), make('small', '', `${privacyLabels[group.privacy]} · ${count(group.members, 'member')} · ${count(group.posts, 'discussion')}`));
      if (group.about) text.append(make('small', 'forum-card-about', group.about));
      card.append(tile(group.tag, group.color, 'large', group.icon), text);
      return card;
    }));
    if (!found.length) grid.append(make('p', 'community-empty', 'No groups found.'));
  };
  search.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { void load().catch((error: unknown) => notify(message(error))); }, 300);
  });
  view.main.replaceChildren(head, grid);
  await load();
}

function colorPicker(value: string | null | undefined) {
  const wrapper = make('div', 'community-field');
  const row = make('div', 'forum-colors');
  let chosen = value ?? DEFAULT_COLOR;
  const custom = make('input');
  custom.type = 'color';
  custom.tabIndex = -1;
  custom.className = 'forum-color-native';
  custom.setAttribute('aria-hidden', 'true');
  // A brush opens the colour window; it shows the own colour once one is picked.
  const brush = make('button', 'forum-color-brush');
  brush.type = 'button';
  brush.title = 'Pick any colour';
  brush.setAttribute('aria-label', 'Pick any colour');
  brush.append(createElement(Paintbrush, { width: 15, height: 15, strokeWidth: 2.2, 'aria-hidden': 'true' }));
  brush.addEventListener('click', () => custom.click());
  const update = () => {
    for (const button of row.querySelectorAll('button')) button.setAttribute('aria-pressed', String(button.dataset.color === chosen));
    custom.value = chosen;
    const own = !COLORS.includes(chosen);
    brush.setAttribute('aria-pressed', String(own));
    brush.style.setProperty('--group', own ? chosen : 'transparent');
  };
  for (const color of COLORS) {
    const button = make('button', 'forum-color');
    button.type = 'button';
    button.dataset.color = color;
    button.style.setProperty('--group', color);
    button.setAttribute('aria-label', `Color ${color}`);
    button.addEventListener('click', () => { chosen = color; update(); });
    row.append(button);
  }
  custom.addEventListener('input', () => { chosen = custom.value.toLowerCase(); update(); });
  row.append(brush, custom);
  update();
  wrapper.append(make('span', '', 'Color'), row);
  return { wrapper, value: () => chosen };
}

function showCreate() {
  const view = openPlace('discover');
  if (!view) return;
  const panel = make('section', 'content-panel forum-form');
  const tag = textInput('', 4);
  tag.addEventListener('input', () => { tag.value = tag.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
  const name = textInput('', 32);
  const about = textInput('Optional', 200);
  const privacy = privacySelect('open');
  const color = colorPicker(undefined);
  const create = makeButton('Create group', 'primary-small', async () => {
    const { id } = await post<{ id: string }>('/v1/groups', { tag: tag.value, name: name.value, about: about.value, privacy: privacy.value, color: color.value() });
    await loadGroups();
    await showHub(id);
  });
  panel.append(make('h3', '', 'New group'), field('Tag (2-4 letters or digits, shown in the game)', tag), field('Full name', name), field('Description', about), field('Who can join', privacy), color.wrapper, create);
  view.main.replaceChildren(panel);
  tag.focus();
}

type Tab = 'posts' | 'chat' | 'members' | 'manage';
type Act = (action: string, body?: unknown, next?: Tab) => () => Promise<void>;

/** The page of one group, or of the discussions open to everyone. */
async function showHub(id: string, tab: Tab = 'posts') {
  const view = openPlace(id);
  if (!view) return;
  const group = id === 'community' ? undefined : await get<Group>(`/v1/groups/${id}`);
  if (!view.isOpen()) return;
  const joined = !group || group.state === 'owner' || group.state === 'member';
  const canRead = !group || group.canRead;
  const act: Act = (action, body, next = tab) => async () => {
    await post(`/v1/groups/${id}/${action}`, body);
    await loadGroups();
    await showHub(id, next);
  };
  const actAndClose = (action: string, question: string) => async () => {
    if (!await askConfirm(question, 'Yes', true)) return;
    await post(`/v1/groups/${id}/${action}`);
    await loadGroups();
    await showFeed();
  };

  const hub = make('section', 'forum-hub content-panel');
  hub.style.setProperty('--group', group ? group.color ?? DEFAULT_COLOR : EVERYONE_COLOR);
  const banner = make('div', 'forum-banner');
  const title = make('div', 'forum-hub-title');
  title.append(make('h3', '', group?.name ?? 'Everyone'), make('span', '', group
    ? `${privacyLabels[group.privacy]} · ${count(group.members.length, 'member')} · ${count(group.posts, 'discussion')}`
    : 'Open to every ICECORE player'));
  const buttons = make('div', 'forum-actions');
  if (group && !joined) {
    const label = group.privacy === 'open' ? 'Join group' : group.state === 'invited' ? 'Accept invitation' : group.state === 'requested' ? 'Request sent' : 'Ask to join';
    const join = makeButton(label, 'primary-small', act('join'));
    join.disabled = group.state === 'requested';
    buttons.append(join);
  } else if (group) {
    buttons.append(makeButton(group.shown ? 'Hide tag in game' : 'Show tag in game', 'tiny-action', act('show')));
    if (!group.owner) buttons.append(makeButton('Leave', 'tiny-action', actAndClose('leave', `Leave ${group.name}?`)));
  }
  if (group?.banner) {
    banner.classList.add('with-picture');
    banner.append(picture(group.banner, 'forum-banner-picture'));
  }
  banner.append(group ? tile(group.tag, group.color, 'huge', group.icon) : signTile(Globe, EVERYONE_COLOR, 'huge'), title, buttons);
  const tabs = make('div', 'forum-tabs');
  const names: Array<[Tab, string]> = [['posts', 'Discussions'], ['chat', 'Chat']];
  if (group) names.push(['members', `Members${group.waiting.length ? ` (${group.waiting.length} waiting)` : ''}`]);
  if (group && (group.powers.includes('edit') || group.powers.includes('invite') || me?.admin)) names.push(['manage', 'Manage']);
  for (const [key, label] of names) {
    const button = makeButton(label, 'forum-tab', () => showHub(id, key));
    button.setAttribute('aria-pressed', String(key === tab));
    tabs.append(button);
  }
  if (tab === 'posts' && joined) tabs.append(makeButton('+ New discussion', 'primary-small forum-new', () => writePost(id)));
  hub.append(banner, tabs);

  const columns = make('div', 'forum-columns');
  const content = make('div', 'forum-content');
  const info = make('aside', 'content-panel forum-info');
  info.append(make('h3', '', 'About'), make('p', 'community-about', group ? group.about || 'This group has no description.' : 'Talk with everyone who plays with ICECORE.'));
  const fact = (label: string, value: string) => {
    const row = make('div', 'forum-fact');
    row.append(make('span', '', label), make('b', '', value));
    info.append(row);
  };
  if (group) {
    const owner = group.members.find((person) => person.state === 'owner');
    const ownerRow = make('div', 'forum-fact');
    ownerRow.append(make('span', '', 'Owner'), owner ? author(owner.uuid, owner.name) : make('b', '', group.ownerName));
    info.append(ownerRow);
    fact('Tag', `[${group.tag}]`);
    fact('Created', new Date(group.created).toLocaleDateString());
  }
  columns.append(content, info);
  view.main.replaceChildren(hub, columns);

  if (tab === 'members' && group) content.append(membersPanel(group, act));
  else if (tab === 'manage' && group) content.append(managePanel(group, act, actAndClose));
  else if (!canRead) content.append(make('p', 'content-panel community-empty', 'Only members can read this group.'));
  else if (tab === 'chat') {
    const panel = make('section', 'content-panel community-chat');
    content.append(panel);
    await openChat(panel, id, joined);
  } else {
    const list = postList(`/v1/posts/${id}`, false, view.isOpen);
    content.append(list.area);
    await list.load();
  }
}

function membersPanel(group: Group, act: Act) {
  const panel = make('section', 'content-panel forum-members');
  for (const person of [...group.waiting, ...group.members]) {
    const row = make('div', 'community-row');
    const rank = group.ranks.find((entry) => entry.id === person.rank);
    const badge = person.state === 'owner' ? { rank: 'Owner', rankColor: '#d9a441' } : { rank: rank?.name ?? null, rankColor: rank?.color ?? null };
    row.append(author(person.uuid, person.name + (person.state === 'invited' ? ' (invited)' : person.state === 'requested' ? ' (wants to join)' : ''), 'span', badge));
    // The server checks all of this again.
    const below = person.state !== 'owner' && person.uuid !== me?.uuid && (rank?.position ?? Infinity) > group.position;
    const isMember = person.state === 'member';
    const free = group.ranks.filter((entry) => entry.position > group.position);
    if (below && isMember && free.length && group.powers.includes('ranks')) row.append(rankSelect(free, person, act));
    if (group.powers.includes('invite') && person.state === 'requested') row.append(makeButton('Accept', 'tiny-action', act('accept', { uuid: person.uuid }, 'members')));
    if (below && group.powers.includes(isMember ? 'remove' : 'invite')) row.append(makeButton('Remove', 'tiny-action', act('remove', { uuid: person.uuid }, 'members')));
    panel.append(row);
  }
  return panel;
}

function rankSelect(ranks: Rank[], person: Person, act: Act) {
  const select = make('select', 'forum-rank-select');
  select.setAttribute('aria-label', `Rank of ${person.name}`);
  for (const [id, name] of [['', 'No rank'], ...ranks.map((rank) => [rank.id, rank.name])]) {
    const option = make('option', '', name);
    option.value = id;
    select.append(option);
  }
  select.value = person.rank ?? '';
  select.addEventListener('change', () => {
    act('rank', { uuid: person.uuid, rank: select.value || null }, 'members')().catch((error: unknown) => {
      select.value = person.rank ?? '';
      notify(message(error));
    });
  });
  return select;
}

const powerLabels: Array<[Power, string]> = [['invite', 'Invite and accept players'], ['remove', 'Remove members'], ['moderate', 'Delete, pin and lock what members write'], ['edit', 'Change the group and its pictures'], ['ranks', 'Give lower ranks']];

/** The owner makes ranks here; they are given on the Members tab. */
function ranksPanel(group: Group, act: Act) {
  const wrapper = make('div', 'community-field forum-ranks');
  wrapper.append(make('span', '', 'Ranks, highest first. Give them on the Members tab.'));
  const editor = make('div', 'forum-form');
  const edit = (rank?: Rank) => {
    const name = textInput('For example Co-Owner', 20, rank?.name);
    const color = colorPicker(rank?.color);
    const boxes = powerLabels.map(([power, label]) => {
      const line = make('label', 'forum-power');
      const box = make('input');
      box.type = 'checkbox';
      box.checked = rank?.permissions.includes(power) ?? false;
      line.append(box, make('span', '', label));
      return { power, box, line };
    });
    const buttons = make('div', 'forum-actions');
    buttons.append(makeButton(rank ? 'Save rank' : 'Create rank', 'primary-small', () => act('ranks', { op: 'save', ...(rank ? { id: rank.id } : {}), name: name.value, color: color.value(), permissions: boxes.filter(({ box }) => box.checked).map(({ power }) => power) }, 'manage')()),
      makeButton('Cancel', 'tiny-action', () => editor.replaceChildren()));
    editor.replaceChildren(field('Rank name', name), color.wrapper, ...boxes.map(({ line }) => line), buttons);
    name.focus();
  };
  group.ranks.forEach((rank, index) => {
    const row = make('div', 'community-row');
    row.append(rankBadge(rank.name, rank.color), make('span', 'forum-rank-space'));
    if (index) row.append(makeButton('Move up', 'tiny-action', act('ranks', { op: 'up', id: rank.id }, 'manage')));
    row.append(makeButton('Edit', 'tiny-action', () => edit(rank)), makeButton('Delete', 'tiny-action danger', async () => {
      if (await askConfirm(`Delete the rank ${rank.name}? Members who have it lose it.`, 'Delete', true)) await act('ranks', { op: 'delete', id: rank.id }, 'manage')();
    }));
    wrapper.append(row);
  });
  const add = makeButton('+ New rank', 'tiny-action', () => edit());
  add.disabled = group.ranks.length >= 10;
  wrapper.append(add, editor);
  return wrapper;
}

const PICTURE_TYPES = 'image/png,image/jpeg,image/webp,image/gif';
const MAX_GIF = 4 * 1024 * 1024;

/** GIFs are sent as they are, so they keep moving. Other pictures are made smaller, which also removes hidden data. */
async function uploadPicture(file: File, width: number, height: number, crop: boolean) {
  if (file.type === 'image/gif') {
    if (file.size > MAX_GIF) throw new Error('Choose a GIF up to 4 MB.');
    return window.launcher.uploadCommunityPicture(new Uint8Array(await file.arrayBuffer()));
  }
  const data = atob(await preparePicture(file, width, height, crop));
  return window.launcher.uploadCommunityPicture(Uint8Array.from(data, (letter) => letter.charCodeAt(0)));
}

/** The picture of a message, discussion or comment. */
function attached(url: string) {
  // A clip: plays in place, its first frame shown before.
  if (/\.mp4$/i.test(url)) {
    const video = make('video', 'forum-attached forum-clip');
    video.src = url;
    video.poster = url.replace(/\.mp4$/i, '.jpg');
    video.controls = true;
    video.preload = 'none';
    video.playsInline = true;
    return video;
  }
  const image = picture(url, 'forum-attached');
  image.title = 'Click to make it bigger or smaller';
  image.addEventListener('click', () => image.classList.toggle('large'));
  return image;
}

/** A button to add a picture or GIF, which can also be pasted into the text. It is sent once the text is sent. */
function attachment(input: HTMLElement, label = 'Image / GIF') {
  const element = make('div', 'forum-attach');
  const picker = make('input');
  picker.type = 'file';
  picker.accept = PICTURE_TYPES;
  picker.hidden = true;
  let file: File | undefined;
  let uploaded: string | undefined;
  let preview = '';
  const choose = (next?: File) => {
    if (preview) URL.revokeObjectURL(preview);
    file = next;
    uploaded = undefined;
    preview = next ? URL.createObjectURL(next) : '';
    element.replaceChildren(picker, add);
    if (next) element.append(picture(preview, 'forum-attach-preview'), makeButton('Remove', 'tiny-action', () => choose()));
  };
  const add = me?.plus ? makeButton(label, label ? 'tiny-action' : 'chat-attach', () => picker.click()) : make('span', 'forum-attach-note', label ? 'Images and GIFs need IceCore +' : '');
  if (!label && me?.plus) { add.title = 'Add a picture'; add.setAttribute('aria-label', 'Add a picture'); add.append(createElement(ImagePlus, { width: 17, height: 17, 'aria-hidden': 'true' })); }
  picker.addEventListener('change', () => {
    const next = picker.files?.[0];
    picker.value = '';
    if (next) choose(next);
  });
  input.addEventListener('paste', (event) => {
    if (!me?.plus) return;
    const next = [...event.clipboardData?.files ?? []].find((entry) => PICTURE_TYPES.split(',').includes(entry.type));
    if (!next) return;
    event.preventDefault();
    choose(next);
  });
  choose();
  return {
    element,
    chosen: () => Boolean(file),
    clear: () => choose(),
    value: async () => {
      if (!file) return {};
      notify('Checking the picture…');
      uploaded ??= await uploadPicture(file, 1280, 1280, false);
      notify('');
      return { image: uploaded };
    },
  };
}

/** Cuts the picture to the right shape and makes it small. This also removes hidden data such as the place it was taken. */
async function preparePicture(file: File, width: number, height: number, crop = true) {
  if (file.size > 20 * 1024 * 1024) throw new Error('Choose a picture up to 20 MB.');
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('That file is not a picture.'); });
  try {
    if (!crop) {
      const fit = Math.min(1, width / bitmap.width, height / bitmap.height);
      width = Math.max(1, Math.round(bitmap.width * fit));
      height = Math.max(1, Math.round(bitmap.height * fit));
    }
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d')!;
    const scale = Math.max(width / bitmap.width, height / bitmap.height);
    context.fillStyle = '#0b0d11';
    context.fillRect(0, 0, width, height);
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, (width - bitmap.width * scale) / 2, (height - bitmap.height * scale) / 2, bitmap.width * scale, bitmap.height * scale);
    return canvas.toDataURL('image/jpeg', .85).split(',')[1];
  } finally {
    bitmap.close();
  }
}

function pictureField(group: Group, act: Act, kind: 'icon' | 'banner', label: string, width: number, height: number) {
  const wrapper = make('div', 'community-field');
  const row = make('div', 'forum-actions');
  const current = group[kind];
  if (current) row.append(picture(current, `forum-preview ${kind}`));
  if (group.powers.includes('edit')) {
    const input = make('input');
    input.type = 'file';
    input.accept = PICTURE_TYPES;
    input.hidden = true;
    const choose = makeButton(current ? 'Change' : 'Choose picture or GIF', 'tiny-action', () => input.click());
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      input.value = '';
      if (!file) return;
      void run(choose, async () => {
        notify('Checking the picture…');
        await act('picture', { kind, file: await uploadPicture(file, width, height, true) }, 'manage')();
        notify('');
      });
    });
    row.append(choose, input);
  }
  if (current) row.append(makeButton('Remove', 'tiny-action danger', act('picture', { kind, image: null }, 'manage')));
  wrapper.append(make('span', '', label), row);
  return wrapper;
}

function managePanel(group: Group, act: Act, actAndClose: (action: string, question: string) => () => Promise<void>) {
  const panel = make('section', 'content-panel forum-form');
  const canEdit = group.powers.includes('edit');
  if (group.powers.includes('invite')) {
    const player = textInput('Minecraft name', 16);
    const row = make('div', 'community-row');
    row.append(player, makeButton('Invite', 'tiny-action', async () => {
      await act('invite', { name: player.value.trim() }, 'manage')();
      notify('Invitation sent.');
    }));
    const invite = make('div', 'community-field');
    invite.append(make('span', '', 'Invite a player'), row);
    panel.append(invite);
  }
  if (canEdit) {
    const name = textInput('Name', 32, group.name);
    const about = textInput('Description', 200, group.about);
    const privacy = privacySelect(group.privacy);
    const color = colorPicker(group.color);
    panel.append(field('Full name', name), field('Description', about), field('Who can join', privacy), color.wrapper,
      makeButton('Save changes', 'primary-small', () => act('edit', { name: name.value, about: about.value, privacy: privacy.value, color: color.value() }, 'manage')()));
  }
  if (group.owner) panel.append(ranksPanel(group, act));
  if (canEdit || (me?.admin && group.icon)) panel.append(pictureField(group, act, 'icon', 'Group picture', 256, 256));
  if (canEdit || (me?.admin && group.banner)) panel.append(pictureField(group, act, 'banner', 'Banner', 1200, 300));
  if (group.owner || me?.admin) panel.append(makeButton('Delete group', 'tiny-action danger', actAndClose('delete', `Delete ${group.name} with all its discussions and messages? This cannot be undone.`)));
  return panel;
}

async function showReports() {
  const view = openPlace('reports');
  if (!view) return;
  const { reports } = await get<{ reports: Array<{ kind: 'message' | 'post' | 'comment'; id: number; post?: number; body: string; image: string | null; name: string; uuid: string; reports: number }> }>('/v1/admin/reports');
  if (!view.isOpen()) return;
  const panel = make('section', 'content-panel');
  panel.append(make('h3', '', 'Reported messages and discussions'));
  for (const entry of reports) {
    const row = make('div', 'forum-report');
    const actions = make('div', 'forum-actions');
    const postId = entry.post;
    if (postId) actions.append(makeButton('Open', 'tiny-action', () => showPost(postId)));
    actions.append(makeButton('Delete', 'tiny-action danger', async () => {
      await post(`/v1/${entry.kind === 'message' ? 'messages' : entry.kind}/${entry.id}/delete`);
      row.remove();
    }), banButton(entry.uuid, entry.name, 'tiny-action'));
    row.append(make('div', 'forum-meta', `${entry.name} · ${entry.kind} · reported ${entry.reports}×`), make('p', 'forum-full-text', entry.body), ...(entry.image ? [attached(entry.image)] : []), actions);
    panel.append(row);
  }
  if (!reports.length) panel.append(make('p', 'community-empty', 'No reported messages or discussions.'));
  view.main.replaceChildren(panel);
  const players = await moderationPanel(Boolean(me?.admin), view.isOpen);
  if (view.isOpen()) view.main.prepend(players);
}

// ---- Chat

async function openChat(panel: HTMLElement, id: string, joined: boolean) {
  channel = id;
  newest = 0;
  const wrap = make('div', 'chat-wrap');
  const list = make('div', 'community-messages');
  list.setAttribute('aria-live', 'polite');
  const jump = make('button', 'chat-jump');
  jump.type = 'button';
  jump.append(createElement(ArrowDown, { width: 14, height: 14, 'aria-hidden': 'true' }), make('span', '', 'New messages'));
  jump.hidden = true;
  jump.addEventListener('click', () => { list.scrollTo({ top: list.scrollHeight, behavior: 'smooth' }); });
  list.addEventListener('scroll', () => { if (list.scrollHeight - list.scrollTop - list.clientHeight < 60) jump.hidden = true; });
  wrap.append(list, jump);
  panel.append(wrap);
  if (me?.banned) panel.append(make('p', 'community-empty', `You are banned ${untilText(me.bannedUntil)}${me.banReason ? `: ${me.banReason}` : '.'}`));
  else if (me?.mutedUntil && me.mutedUntil > Date.now()) panel.append(make('p', 'community-empty', `You are muted ${untilText(me.mutedUntil)}${me.muteReason ? `: ${me.muteReason}` : '.'} You can read, but not write.`));
  else if (!joined) panel.append(make('p', 'community-empty', 'Join this group to write here.'));
  else {
    const form = make('form', 'chat-composer');
    const input = textInput('Write a message', 400);
    input.setAttribute('aria-label', 'Message');
    const send = make('button', 'chat-send');
    send.type = 'submit';
    send.title = 'Send';
    send.setAttribute('aria-label', 'Send');
    send.append(createElement(SendHorizontal, { width: 17, height: 17, 'aria-hidden': 'true' }));
    const attach = attachment(input, '');
    const gif = make('button', 'chat-gif', 'GIF');
    gif.type = 'button';
    gif.title = 'GIFs';
    const sendGif = (chosen: Gif) => {
      void run(send, async () => {
        await post(`/v1/chat/${id}`, { body: input.value.trim(), gif: chosen.id });
        input.value = '';
        if (channel === id) await refreshChat(list, jump);
        list.scrollTop = list.scrollHeight;
      });
    };
    gif.addEventListener('click', () => gifPicker(gif, sendGif, (text) => notify(text)));
    const box = make('div', 'chat-box');
    box.append(attach.element, input, emojiButton(input), gif, send);
    form.append(box);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const body = input.value.trim();
      if ((!body && !attach.chosen()) || send.disabled) return;
      void run(send, async () => {
        await post(`/v1/chat/${id}`, { body, ...await attach.value() });
        input.value = '';
        attach.clear();
        if (channel === id) await refreshChat(list, jump);
        list.scrollTop = list.scrollHeight;
      });
    });
    panel.append(form);
  }
  await pollChat(list, jump, loadVersion);
}

async function pollChat(list: HTMLElement, jump: HTMLElement, version: number) {
  clearTimeout(chatTimer);
  if (!visible || version !== loadVersion || !list.isConnected) return;
  // The server pokes this chat the moment someone writes in it; the timer stays as a backup.
  if (liveChat?.channel !== channel || liveChat.list !== list) {
    liveChat = { channel, list, jump, version };
    void window.launcher?.communityLive?.(channel).catch(() => undefined);
  }
  try {
    if (!document.hidden) await refreshChat(list, jump);
  } catch (error) {
    notify(message(error));
  }
  if (visible && version === loadVersion) chatTimer = setTimeout(() => { void pollChat(list, jump, version); }, CHAT_REFRESH_MS);
}

const dayOf = (time: number) => new Date(time).toDateString();
function dayLabel(time: number) {
  const day = new Date(time);
  const today = new Date();
  const yesterday = new Date(Date.now() - 86_400_000);
  if (day.toDateString() === today.toDateString()) return 'Today';
  if (day.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return day.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long', ...(day.getFullYear() === today.getFullYear() ? {} : { year: 'numeric' }) });
}

/** The chat room on screen, refreshed at once when the server says someone wrote in it. */
let liveChat: { channel: string; list: HTMLElement; jump: HTMLElement; version: number } | undefined;
let liveBusy = false;
let liveAgain = false;
window.launcher?.onCommunityLive?.((poke) => {
  if (poke.kind !== 'room' || !liveChat || poke.channel !== liveChat.channel || !visible || liveChat.version !== loadVersion || !liveChat.list.isConnected) return;
  // One refresh at a time; a poke that comes during it runs one more after.
  if (liveBusy) { liveAgain = true; return; }
  liveBusy = true;
  const { list, jump } = liveChat;
  void (async () => {
    do { liveAgain = false; await refreshChat(list, jump).catch(() => undefined); } while (liveAgain && list.isConnected);
    liveBusy = false;
  })();
});

async function refreshChat(list: HTMLElement, jump: HTMLElement) {
  const after = newest;
  const { messages, removed } = await get<{ messages: Message[]; removed: number[] }>(`/v1/chat/${channel}${after ? `?after=${after}` : ''}`);
  if (!list.isConnected) return;
  const atBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 60;
  for (const id of removed) list.querySelector(`[data-message="${id}"]`)?.remove();
  let added = 0;
  for (const entry of messages) {
    if (entry.id <= newest) continue;
    newest = entry.id;
    // A new day gets a line; messages from the same player close together are drawn as one block.
    const last = [...list.querySelectorAll<HTMLElement>('.community-message')].at(-1);
    if (!last || dayOf(Number(last.dataset.created)) !== dayOf(entry.created)) {
      const line = make('div', 'chat-day');
      line.append(make('span', '', dayLabel(entry.created)));
      list.append(line);
    }
    const grouped = Boolean(last && last.dataset.uuid === entry.uuid && entry.created - Number(last.dataset.created) < 5 * 60_000 && dayOf(Number(last.dataset.created)) === dayOf(entry.created));
    const row = messageRow(entry, grouped);
    if (after) row.classList.add('fresh');
    list.append(row);
    added += 1;
  }
  list.querySelector('.chat-empty')?.remove();
  if (!list.querySelector('.community-message')) {
    const empty = make('div', 'chat-empty');
    empty.append(createElement(MessageCircle, { width: 30, height: 30, 'aria-hidden': 'true' }), make('b', '', 'No messages yet'), make('span', '', 'Say hi and start the conversation.'));
    list.append(empty);
  }
  while (list.querySelectorAll('.community-message').length > 300) list.querySelector('.community-message')?.remove();
  if (atBottom || !after) {
    const toBottom = () => { list.scrollTop = list.scrollHeight; };
    toBottom();
    // Pictures get their height when they are loaded.
    for (const image of list.querySelectorAll<HTMLImageElement>('.forum-attached')) if (!image.complete) image.addEventListener('load', toBottom, { once: true });
  } else if (added) {
    jump.hidden = false;
  }
}

function toolButton(node: IconNode, label: string, action: () => unknown, danger = false) {
  const button = make('button', `chat-tool${danger ? ' danger' : ''}`);
  button.type = 'button';
  button.title = label;
  button.setAttribute('aria-label', label);
  button.append(createElement(node, { width: 14, height: 14, 'aria-hidden': 'true' }));
  button.addEventListener('click', () => { void run(button, action); });
  return button;
}

function messageRow(entry: Message, grouped = false) {
  const row = make('div', `community-message${grouped ? ' grouped' : ''}${entry.mine ? ' mine' : ''}`);
  row.dataset.message = String(entry.id);
  row.dataset.uuid = entry.uuid;
  row.dataset.created = String(entry.created);
  if (me && !entry.mine && entry.body && new RegExp(`@${me.name}\\b`, 'i').test(entry.body)) row.classList.add('mention');
  const time = new Date(entry.created).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const side = make('div', 'chat-side');
  if (grouped) side.append(make('time', 'chat-side-time', time));
  else side.append(faceOf(entry.uuid, entry.name));
  const main = make('div', 'chat-main');
  if (!grouped) {
    const head = make('div', 'community-message-head');
    if (entry.tag) head.append(make('span', 'community-tag', `[${entry.tag}]`));
    head.append(author(entry.uuid, entry.name, 'b', entry), make('time', '', time));
    main.append(head);
  }
  if (entry.body) main.append(make('p', '', entry.body));
  if (entry.image) main.append(attached(entry.image));
  const tools = make('div', 'chat-tools');
  const shownGif = entry.image ? gifFromUrl(entry.image) : undefined;
  if (shownGif) tools.append(favoriteButton(shownGif, 'chat-tool'));
  if (!entry.mine) {
    tools.append(toolButton(Flag, 'Report', async () => {
      await post(`/v1/messages/${entry.id}/report`);
      notify('Thank you. The message was reported.');
    }));
  }
  if (!entry.mine) tools.append(toolButton(UserX, `Report ${entry.name}`, () => reportPlayer(entry.uuid, entry.name)));
  if (isTeam() && !entry.mine) tools.append(toolButton(Ban, `Moderate ${entry.name}`, () => moderatePlayer(entry.uuid, entry.name, Boolean(me?.admin)), true));
  if (entry.canDelete) {
    tools.append(toolButton(Trash2, 'Delete', async () => {
      await post(`/v1/messages/${entry.id}/delete`);
      row.remove();
    }, true));
  }
  row.append(side, main, ...(tools.childElementCount ? [tools] : []));
  return row;
}
