// Friends: a panel that slides in from the right edge, a status (online, away, do not disturb) picked in the account
// menu, and what friends are playing. "Do not disturb" keeps every notification quiet (see isDoNotDisturb).
import { Check, ChevronLeft, Gamepad2, Globe, History, MessageCircle, Search, Send, UserMinus, UserPlus, Users, X, createElement, type IconNode } from 'lucide';
import { inviteFriend, openChat } from './notify';
import { openFriendStory } from './social-extras';
import { addThought, showIsland } from './island';
import { playAddSynth, playPanelSwoosh } from './island-sound';
import { askConfirm } from './dialog';
import { ago, faceOf, plusIcon } from './community';

export type Status = 'online' | 'away' | 'dnd';
type Activity = { version: string; loader?: string; server?: string };
type Friend = { uuid: string; name: string; since: number; online: boolean; status: Status | 'offline'; lastSeen: number | null; activity?: Activity; hosting?: { world: string; version: string; loader: string }; plusYears?: number | null };
type Person = { uuid: string; name: string; since: number };
type Friends = { friends: Friend[]; incoming: Person[]; outgoing: Person[] };
type Tools = { toast(text: string): void; openCommunity(): void; join(host: string): void };

const STATUS_KEY = 'friendStatus';
const STATUS_TEXT: Record<Status, { label: string; help: string }> = {
  online: { label: 'Online', help: 'Friends see you are here' },
  away: { label: 'Away', help: 'Shown when you are not at the computer' },
  dnd: { label: 'Do not disturb', help: 'No notifications at all' },
};
/** Ten minutes without touching the launcher (and no game open) counts as away. */
const IDLE_MS = 10 * 60 * 1000;

const chosenStatus = (): Status => {
  const saved = localStorage.getItem(STATUS_KEY);
  return saved === 'away' || saved === 'dnd' ? saved : 'online';
};
/** True while the player asked not to be disturbed: no achievement pop-ups, friend requests or other notices. */
export const isDoNotDisturb = () => chosenStatus() === 'dnd';

function make<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}
const icon = (node: IconNode, size = 16) => createElement(node, { width: size, height: size, strokeWidth: 2.2, 'aria-hidden': 'true' });
function iconButton(node: IconNode, label: string, className = 'friends-icon-button') {
  const button = make('button', className);
  button.type = 'button';
  button.title = label;
  button.setAttribute('aria-label', label);
  button.append(icon(node));
  return button;
}
const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error)).replace(/^Error invoking remote method '[^']+': (?:Error: )?/, '');
const request = <T>(method: 'GET' | 'POST', path: string, body?: unknown) => window.launcher.communityRequest(method, path, body) as Promise<T>;

let tools: Tools;
let data: Friends | undefined;
let problem = '';
let search = '';
let lastActive = Date.now();
let activity: Activity | null = null;
let seenIncoming = new Set<string>();
let firstLoad = true;
let refreshing: Promise<void> | undefined;

const tab = make('button', 'friends-tab');
const tabCount = make('span', 'friends-tab-count');
const panel = make('aside', 'friends-panel');
const onlineText = make('small', 'friends-online');
const list = make('div', 'friends-list');
const searchInput = make('input', 'friends-search-input');
const addRow = make('form', 'friends-add');
const addInput = make('input', 'friends-add-input');
const addNote = make('div', 'friends-add-note');

const isOpen = () => panel.classList.contains('open');

function badge(status: Friend['status'], className = 'status-badge') {
  const element = make('span', `${className} ${status}`);
  element.title = status === 'offline' ? 'Offline' : STATUS_TEXT[status].label;
  return element;
}

function describe(friend: Friend) {
  if (friend.hosting) return `Hosting "${friend.hosting.world}" · ${friend.hosting.version}`;
  if (!friend.online) return friend.lastSeen ? `Last seen ${ago(friend.lastSeen)}` : 'Offline';
  if (friend.activity) return `Playing ${friend.activity.version}${friend.activity.server ? ` · ${friend.activity.server}` : ''}`;
  if (friend.status === 'away') return 'Away';
  if (friend.status === 'dnd') return 'Do not disturb';
  return 'In the launcher';
}

function face(uuid: string, name: string, status?: Friend['status']) {
  const holder = make('span', 'friend-face');
  holder.append(faceOf(uuid, name));
  if (status) holder.append(badge(status));
  return holder;
}

function row(person: Person, status: Friend['status'] | undefined, subtitle: string, actions: HTMLElement[], extra?: { playing?: boolean; plus?: number | null }) {
  const element = make('div', `friend-row${status === 'offline' ? ' offline' : ''}`);
  const text = make('div', 'friend-text');
  const name = make('b', '', person.name);
  const plus = plusIcon(extra?.plus);
  if (plus) name.append(plus);
  const small = make('small', extra?.playing ? 'playing' : '');
  if (extra?.playing) small.append(icon(Gamepad2, 12));
  small.append(document.createTextNode(subtitle));
  small.title = subtitle;
  text.append(name, small);
  const box = make('div', 'friend-actions');
  box.append(...actions);
  element.append(face(person.uuid, person.name, status), text, box);
  return element;
}

async function act(path: string, uuid: string, done: string) {
  try {
    await request('POST', path, { uuid });
    if (done) tools.toast(done);
  } catch (error) {
    tools.toast(errorText(error));
  }
  await refresh();
}

const ORDER: Record<Friend['status'], number> = { online: 0, away: 1, dnd: 2, offline: 3 };

function draw() {
  const online = data?.friends.filter((friend) => friend.online) ?? [];
  const waiting = data?.incoming.length ?? 0;
  onlineText.textContent = data ? `${online.length} online` : '';
  tabCount.textContent = waiting ? String(waiting) : online.length ? String(online.length) : '';
  tabCount.classList.toggle('requests', waiting > 0);
  tabCount.hidden = !tabCount.textContent;
  tab.title = waiting ? `Friends · ${waiting} request${waiting === 1 ? '' : 's'}` : 'Friends';
  if (!isOpen()) return;
  if (problem && !data) {
    const box = make('div', 'friends-empty');
    box.append(make('p', '', problem));
    const open = make('button', 'tiny-action', 'Open Community');
    open.type = 'button';
    open.addEventListener('click', () => tools.openCommunity());
    box.append(open);
    list.replaceChildren(box);
    return;
  }
  if (!data) {
    list.replaceChildren(make('div', 'friends-empty', 'Loading friends…'));
    return;
  }
  const match = (name: string) => name.toLowerCase().includes(search.toLowerCase());
  const sections: HTMLElement[] = [];
  const section = (title: string, rows: HTMLElement[]) => {
    if (!rows.length) return;
    const element = make('section', 'friends-section');
    element.append(make('h4', '', title), ...rows);
    sections.push(element);
  };
  section(`Requests — ${data.incoming.length}`, data.incoming.filter((person) => match(person.name)).map((person) => {
    const accept = iconButton(Check, `Accept ${person.name}`, 'friends-icon-button accept');
    accept.addEventListener('click', () => void act('/v1/friends/accept', person.uuid, `You and ${person.name} are friends now.`));
    const decline = iconButton(X, `Decline ${person.name}`, 'friends-icon-button decline');
    decline.addEventListener('click', () => void act('/v1/friends/decline', person.uuid, ''));
    return row(person, undefined, 'Wants to be your friend', [accept, decline]);
  }));
  const sorted = [...data.friends].filter((friend) => match(friend.name)).sort((left, right) =>
    Number(Boolean(right.hosting)) - Number(Boolean(left.hosting)) || Number(Boolean(right.activity)) - Number(Boolean(left.activity)) || ORDER[left.status] - ORDER[right.status] || left.name.localeCompare(right.name));
  const friendRow = (friend: Friend) => {
    const remove = iconButton(UserMinus, `Remove ${friend.name}`, 'friends-icon-button subtle');
    remove.addEventListener('click', async () => {
      if (await askConfirm(`Remove ${friend.name} from your friends?`, 'Remove', true)) await act('/v1/friends/remove', friend.uuid, `${friend.name} is no longer your friend.`);
    });
    const message = iconButton(MessageCircle, `Message ${friend.name}`, 'friends-icon-button');
    message.addEventListener('click', () => void openChat(friend));
    const story = iconButton(History, `You and ${friend.name}`, 'friends-icon-button');
    story.addEventListener('click', () => void openFriendStory(friend));
    const actions: HTMLElement[] = [message, story, remove];
    if (hosting && friend.online && !friend.hosting) {
      const invite = iconButton(Send, `Invite ${friend.name} to your world`, 'friends-icon-button accept');
      invite.addEventListener('click', () => void inviteFriend(friend));
      actions.unshift(invite);
    }
    if (friend.hosting) {
      const join = make('button', 'friends-join');
      join.type = 'button';
      join.title = `Join ${friend.name}'s world`;
      join.append(icon(Globe, 13), make('span', '', 'Join'));
      join.addEventListener('click', () => { toggle(false); tools.join(friend.uuid); });
      actions.unshift(join);
    }
    return row(friend, friend.status, describe(friend), actions, { playing: (friend.online && Boolean(friend.activity)) || Boolean(friend.hosting), plus: friend.plusYears });
  };
  const on = sorted.filter((friend) => friend.online);
  const off = sorted.filter((friend) => !friend.online);
  section(`Online — ${on.length}`, on.map(friendRow));
  section(`Offline — ${off.length}`, off.map(friendRow));
  section(`Sent — ${data.outgoing.length}`, data.outgoing.filter((person) => match(person.name)).map((person) => {
    const cancel = iconButton(X, `Cancel the request to ${person.name}`, 'friends-icon-button subtle');
    cancel.addEventListener('click', () => void act('/v1/friends/remove', person.uuid, ''));
    return row(person, undefined, 'Request sent', [cancel]);
  }));
  if (!sections.length) {
    const empty = make('div', 'friends-empty');
    empty.append(icon(Users, 28), make('p', '', search ? `Nobody called "${search}".` : 'No friends yet. Press + and add a player by their Minecraft name.'));
    list.replaceChildren(empty);
  } else list.replaceChildren(...sections);
}

async function refresh() {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    try {
      if (!await window.launcher.isCommunityConfigured()) throw new Error('Friends need ICECORE Community, which is not set up in this launcher.');
      const next = await request<Friends>('GET', '/v1/friends');
      // New requests are announced, unless the player does not want to be disturbed.
      const fresh = next.incoming.filter((person) => !seenIncoming.has(person.uuid));
      if (!firstLoad && fresh.length && !isDoNotDisturb()) tools.toast(fresh.length === 1 ? `${fresh[0].name} wants to be your friend.` : `${fresh.length} players want to be your friends.`);
      seenIncoming = new Set(next.incoming.map((person) => person.uuid));
      // Friends who just came online pop up in the island.
      if (!firstLoad && data) {
        const before = new Set(data.friends.filter((friend) => friend.online).map((friend) => friend.uuid));
        for (const friend of next.friends.filter((entry) => entry.online && !before.has(entry.uuid)).slice(0, 3)) {
          showIsland({ kind: 'friend', title: `${friend.name} is online`, text: friend.activity ? `Playing ${friend.activity.server ?? friend.activity.version}` : 'Say hi!', face: friend, action: () => void openChat(friend) });
        }
      }
      firstLoad = false;
      data = next;
      problem = '';
    } catch (error) {
      problem = /sign|log ?in|account|401/i.test(errorText(error)) ? 'Sign in with a Minecraft account and open Community once to use friends.' : errorText(error);
    } finally {
      refreshing = undefined;
      draw();
    }
  })();
  return refreshing;
}

/** The status friends see: "away" by itself after a while without touching the launcher, unless a game is open. */
function shownStatus(): Status {
  const chosen = chosenStatus();
  if (chosen === 'online' && !activity && Date.now() - lastActive > IDLE_MS) return 'away';
  return chosen;
}

async function heartbeat() {
  activity = await window.launcher.gameActivity().catch(() => null);
  drawOwnStatus();
  if (!await window.launcher.isCommunityConfigured().catch(() => false)) return;
  await request('POST', '/v1/presence', { status: shownStatus(), activity }).catch(() => undefined);
}

// ---- The status in the account menu and on the avatar.

const ownBadge = badge('online', 'status-badge own-status');
const picker = make('div', 'status-picker');

function drawOwnStatus() {
  const status = shownStatus();
  ownBadge.className = `status-badge own-status ${status}`;
  ownBadge.title = STATUS_TEXT[status].label + (status === 'away' && chosenStatus() === 'online' ? ' (idle)' : '');
  for (const option of picker.querySelectorAll<HTMLButtonElement>('[data-status]')) option.setAttribute('aria-checked', String(option.dataset.status === chosenStatus()));
}

function mountStatusPicker() {
  const menu = document.getElementById('profileMenu');
  const avatar = document.getElementById('profileAvatar');
  if (!menu || !avatar) return;
  picker.setAttribute('role', 'group');
  picker.setAttribute('aria-label', 'Status');
  picker.append(make('div', 'status-picker-title', 'Status'));
  for (const status of Object.keys(STATUS_TEXT) as Status[]) {
    const option = make('button', 'status-option');
    option.type = 'button';
    option.dataset.status = status;
    option.setAttribute('role', 'menuitemradio');
    const text = make('span', 'status-option-text');
    text.append(make('b', '', STATUS_TEXT[status].label), make('small', '', STATUS_TEXT[status].help));
    option.append(badge(status, 'status-badge inline'), text);
    option.addEventListener('click', () => {
      localStorage.setItem(STATUS_KEY, status);
      lastActive = Date.now();
      drawOwnStatus();
      menu.classList.remove('open');
      document.getElementById('profileTrigger')?.setAttribute('aria-expanded', 'false');
      void heartbeat();
      tools.toast(status === 'dnd' ? 'Do not disturb: notifications are off.' : `Your status is ${STATUS_TEXT[status].label.toLowerCase()}.`);
    });
    picker.append(option);
  }
  menu.prepend(picker);
  // The account menu and the panel share the top right corner: one at a time.
  document.getElementById('profileTrigger')?.addEventListener('click', () => toggle(false));
  avatar.after(ownBadge);
  drawOwnStatus();
}

// ---- The panel.

function buildPanel() {
  tab.type = 'button';
  tab.setAttribute('aria-label', 'Friends');
  tab.setAttribute('aria-expanded', 'false');
  tab.append(icon(ChevronLeft, 16), tabCount);
  tabCount.hidden = true;

  panel.setAttribute('aria-label', 'Friends');
  const head = make('div', 'friends-head');
  const title = make('div');
  title.append(make('h3', '', 'Friends'), onlineText);
  const close = iconButton(X, 'Close friends');
  close.addEventListener('click', () => toggle(false));
  head.append(title, close);

  const tools_ = make('div', 'friends-tools');
  const searchBox = make('label', 'friends-search');
  searchInput.type = 'search';
  searchInput.placeholder = 'Search friends';
  searchInput.setAttribute('aria-label', 'Search friends');
  searchInput.addEventListener('input', () => { search = searchInput.value.trim(); draw(); });
  searchBox.append(icon(Search, 15), searchInput);
  const add = iconButton(UserPlus, 'Add player', 'friends-add-button');
  tools_.append(searchBox, add);

  // "Add player" opens a field for a Minecraft name right below.
  addInput.placeholder = 'Minecraft name';
  addInput.maxLength = 16;
  addInput.setAttribute('aria-label', 'Minecraft name of the player');
  addInput.autocomplete = 'off';
  addInput.spellcheck = false;
  const send = make('button', 'friends-send', 'Send');
  send.type = 'submit';
  addRow.append(addInput, send);
  const addBox = make('div', 'friends-add-box');
  addBox.append(addRow, addNote);
  const setAdding = (open: boolean) => {
    addBox.classList.toggle('open', open);
    add.classList.toggle('active', open);
    add.setAttribute('aria-expanded', String(open));
    addNote.textContent = '';
    if (open) setTimeout(() => addInput.focus(), 120);
  };
  add.addEventListener('click', () => { playAddSynth(!addBox.classList.contains('open')); setAdding(!addBox.classList.contains('open')); });
  addInput.addEventListener('keydown', (event) => { if (event.key === 'Escape') { event.stopPropagation(); setAdding(false); } });
  addRow.addEventListener('submit', async (event) => {
    event.preventDefault();
    const name = addInput.value.trim();
    if (!name) return;
    send.disabled = true;
    addNote.className = 'friends-add-note';
    try {
      const result = await request<{ name: string; state: string }>('POST', '/v1/friends/add', { name });
      addInput.value = '';
      addNote.classList.add('good');
      addNote.textContent = result.state === 'accepted' ? `You and ${result.name} are friends now.` : `Request sent to ${result.name}`;
      await refresh();
    } catch (error) {
      addNote.classList.add('bad');
      addNote.textContent = errorText(error);
    } finally {
      send.disabled = false;
    }
  });

  panel.append(head, tools_, addBox, list);
  tab.addEventListener('click', () => { playPanelSwoosh(!isOpen()); toggle(!isOpen()); });
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && isOpen() && !document.querySelector('.modal-backdrop.open, .dialog-backdrop')) toggle(false); });
  document.body.append(panel, tab);
}

function toggle(open: boolean) {
  panel.classList.toggle('open', open);
  tab.classList.toggle('open', open);
  tab.setAttribute('aria-expanded', String(open));
  tab.setAttribute('aria-label', open ? 'Close friends' : 'Friends');
  if (open) {
    draw();
    void refresh();
  }
}

/** True while this player's world is open: friends then get an Invite button. */
let hosting = false;

export function startFriends(next: Tools) {
  tools = next;
  const watchHosting = (state: { status: string }) => { hosting = state.status === 'running'; };
  void window.launcher.hostingState().then((value) => watchHosting(value.state)).catch(() => undefined);
  window.launcher.onHostingState(watchHosting);
  buildPanel();
  mountStatusPicker();
  for (const name of ['pointerdown', 'keydown', 'wheel', 'mousemove'] as const) {
    window.addEventListener(name, () => {
      const wasIdle = shownStatus() === 'away' && chosenStatus() === 'online';
      lastActive = Date.now();
      // Back from being away: friends see it at once.
      if (wasIdle) void heartbeat();
    }, { passive: true });
  }
  addThought(() => {
    const hosting = data?.friends.find((friend) => friend.hosting);
    if (hosting?.hosting) return { kind: 'ai', title: `${hosting.name} is hosting ${hosting.hosting.world}`, text: 'Click to join them.', face: hosting, action: () => tools.join(hosting.uuid) };
    const online = data?.friends.filter((friend) => friend.online) ?? [];
    if (!online.length) return undefined;
    const playing = online.find((friend) => friend.activity);
    if (playing?.activity) return { kind: 'ai', title: `${playing.name} is playing ${playing.activity.server ?? playing.activity.version}`, text: online.length > 1 ? `${online.length} friends are online. Want to join?` : 'Want to join?', face: playing, action: () => toggle(true) };
    return { kind: 'ai', title: online.length === 1 ? `${online[0].name} is online` : `${online.length} friends are online`, text: 'Open the friends list to say hi.', action: () => toggle(true) };
  });
  void heartbeat().then(() => refresh());
  setInterval(() => void heartbeat(), 60_000);
  // Open: every 20 seconds; closed: every 2 minutes, enough for the request badge.
  setInterval(() => { if (isOpen() && !document.hidden) void refresh(); }, 20_000);
  setInterval(() => { if (!isOpen()) void refresh(); }, 120_000);
  window.addEventListener('beforeunload', () => { void request('POST', '/v1/presence', { offline: true }).catch(() => undefined); });
}
