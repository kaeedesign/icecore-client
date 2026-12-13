// Notifications from friends: a message (with a reply box right in it) or an invite to their hosted world (with Join).
// They slide in at the top right, each can be closed, and each leaves by itself after a while unless the mouse is on
// it or the player is typing. "Do not disturb" holds them on the server until it is turned off.
import { Globe, MessageCircle, MessagesSquare, SendHorizontal, Trash2, X, createElement, type IconNode } from 'lucide';
import { faceOf } from './community';
import { favoriteButton, gifFromUrl, gifPicker } from './gifs';
import { emojiButton } from './emojis';
import { showIsland } from './island';
import { isDoNotDisturb } from './friends';
import { giftArrived, voicePlayer, voiceRecorder, type VoiceNote } from './social-extras';

type From = { uuid: string; name: string };
type Inbox = {
  messages: Array<{ id: number; from: From; text: string; gif?: string | null; voice?: VoiceNote | null; created: number }>;
  gifts?: Array<{ id: number; from: From; itemName: string; note: string; created: number }>;
  invites: Array<{ id: number; from: From; world: string; version: string; loader: string; created: number }>;
};
type Tools = { toast(text: string): void; join(host: string): void; errorText(error: unknown): string; sharePack(): Promise<{ code: string; name: string; version: string; loader: string }>; installPack(code: string, name: string): Promise<void> };
/** "Modpack: <name> (<version> <loader>) · code ABCD-EFGH": the message that shares an instance. */
const PACK_MESSAGE = /^🧊 Modpack: (.{1,60}) \(([^)]{1,40})\) · code ([A-HJ-NP-Z2-9]{4}-?[A-HJ-NP-Z2-9]{4})$/;
type Card = { element: HTMLElement; thread: HTMLElement; subtitle: HTMLElement; restart(): void; close(): void };

const MESSAGE_MS = 16_000;
const INVITE_MS = 30_000;
const MOST = 4;

let tools: Tools;
const stack = document.createElement('div');
const chats = new Map<string, Card>();

function make<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}
const icon = (node: IconNode, size = 14) => createElement(node, { width: size, height: size, 'stroke-width': 2.2, 'aria-hidden': 'true' });
const request = <T>(method: 'GET' | 'POST', path: string, body?: unknown) => window.launcher.communityRequest(method, path, body) as Promise<T>;

function bubble(text: string, mine = false) {
  const element = make('div', `notify-bubble${mine ? ' mine' : ''}`, text);
  return element;
}

/** One card: the friend's head and name, a close button in the corner and a bar that runs out. */
function card(from: From, kind: 'message' | 'invite', subtitleText: string, lifetime: number): Card {
  const shown = [...stack.querySelectorAll<HTMLElement & { close?: () => void }>('.notify-card:not(.leaving)')];
  for (const old of shown.slice(MOST - 1)) old.close?.();
  const element = make('div', `notify-card notify-${kind}`) as HTMLElement & { close?: () => void };
  element.setAttribute('role', 'status');
  element.style.setProperty('--life', `${lifetime}ms`);
  const close = make('button', 'notify-close');
  close.type = 'button';
  close.setAttribute('aria-label', 'Close');
  close.append(icon(X, 13));
  const head = make('div', 'notify-head');
  const face = make('div', 'notify-face');
  const badge = make('span', 'notify-badge');
  badge.append(icon(kind === 'invite' ? Globe : MessageCircle, 10));
  face.append(faceOf(from.uuid, from.name), badge);
  const who = make('div', 'notify-who');
  const subtitle = make('small', '', subtitleText);
  who.append(make('b', '', from.name), subtitle);
  head.append(face, who);
  const thread = make('div', 'notify-thread');
  const bar = make('span', 'notify-life');
  element.append(close, head, thread, bar);

  let gone = false;
  const leave = () => {
    if (gone) return;
    gone = true;
    if (chats.get(from.uuid)?.element === element) chats.delete(from.uuid);
    // Out to the right, then the cards below slide up into the gap.
    element.style.height = `${element.offsetHeight}px`;
    element.classList.add('leaving');
    requestAnimationFrame(() => element.classList.add('collapse'));
    setTimeout(() => element.remove(), 420);
  };
  element.close = leave;
  close.addEventListener('click', leave);
  bar.addEventListener('animationend', leave);
  const restart = () => { bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = ''; };
  stack.prepend(element);
  return { element, thread, subtitle, restart, close: leave };
}

function replyBox(to: From, chat: Card) {
  const form = make('form', 'notify-reply');
  const input = make('input');
  input.maxLength = 500;
  input.placeholder = `Message ${to.name}…`;
  input.setAttribute('aria-label', `Message ${to.name}`);
  const send = make('button', 'notify-send');
  send.type = 'submit';
  send.append(icon(SendHorizontal, 14), make('span', '', 'Reply'));
  input.addEventListener('input', () => chat.element.classList.toggle('typing', Boolean(input.value)));
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text || send.disabled) return;
    send.disabled = true;
    try {
      await request('POST', '/v1/messages', { to: to.uuid, text });
      chat.thread.append(bubble(text, true));
      chat.thread.scrollTop = chat.thread.scrollHeight;
      input.value = '';
      chat.element.classList.remove('typing');
      chat.subtitle.textContent = 'Sent';
      chat.restart();
    } catch (error) {
      tools.toast(tools.errorText(error));
    } finally {
      send.disabled = false;
      input.focus();
    }
  });
  form.append(input, send);
  chat.element.insertBefore(form, chat.element.querySelector('.notify-life'));
  return input;
}

function chatWith(from: From, subtitle: string) {
  const open = chats.get(from.uuid);
  if (open) { open.subtitle.textContent = subtitle; open.restart(); stack.prepend(open.element); return { chat: open, fresh: false }; }
  const chat = card(from, 'message', subtitle, MESSAGE_MS);
  chats.set(from.uuid, chat);
  replyBox(from, chat);
  return { chat, fresh: true };
}

function showMessage(from: From, text: string, gif?: string | null) {
  const { chat, fresh } = chatWith(from, 'sent you a message');
  if (fresh) {
    const open = make('button', 'notify-open');
    open.type = 'button';
    open.title = 'Open the chat';
    open.setAttribute('aria-label', 'Open the chat');
    open.append(icon(MessagesSquare, 14));
    open.addEventListener('click', () => { chat.close(); void openChat(from); });
    chat.element.append(open);
  }
  if (text) chat.thread.append(bubble(text));
  if (gif) {
    const image = make('img', 'notify-gif');
    image.src = gif;
    image.alt = 'GIF';
    chat.thread.append(image);
  }
  chat.thread.scrollTop = chat.thread.scrollHeight;
}

const inviteCards = new Map<number, Card>();
const closeInvite = (id: number) => { inviteCards.get(id)?.close(); inviteCards.delete(id); };
function showInvite(invite: Inbox['invites'][number]) {
  const chat = card(invite.from, 'invite', 'invites you to their world', INVITE_MS);
  inviteCards.set(invite.id, chat);
  const world = make('div', 'notify-world');
  world.append(icon(Globe, 15), make('b', '', invite.world), make('small', '', `${invite.version} · ${invite.loader}`));
  chat.thread.append(world);
  const actions = make('div', 'notify-actions');
  const join = make('button', 'notify-join');
  join.type = 'button';
  join.append(icon(Globe, 14), make('span', '', 'Join'));
  join.addEventListener('click', () => { chat.close(); tools.join(invite.from.uuid); });
  const later = make('button', 'notify-later', 'Not now');
  later.type = 'button';
  later.addEventListener('click', chat.close);
  actions.append(join, later);
  chat.element.insertBefore(actions, chat.element.querySelector('.notify-life'));
}

// ---- The chat window with one friend: the same look as the group chat, with GIFs, open at the bottom right.

type Direct = { id: number; mine: boolean; text: string; gif?: string | null; voice?: VoiceNote | null; created: number };
type DmWindow = { friend: From; element: HTMLElement; list: HTMLElement; last: number; timer: ReturnType<typeof setInterval>; add(messages: Direct[]): void; remove(id: number): void; refresh(): Promise<void>; close(): void };
let dm: DmWindow | undefined;
let me: From | undefined;

const dayOf = (time: number) => new Date(time).toDateString();
function dayLabel(time: number) {
  const day = new Date(time);
  if (day.toDateString() === new Date().toDateString()) return 'Today';
  if (day.toDateString() === new Date(Date.now() - 86_400_000).toDateString()) return 'Yesterday';
  return day.toLocaleDateString([], { day: 'numeric', month: 'long' });
}

function dmRow(message: Direct, who: From, grouped: boolean, unsend: (id: number) => void) {
  const row = make('div', `community-message${grouped ? ' grouped' : ''}${message.mine ? ' mine' : ''}`);
  row.dataset.uuid = who.uuid;
  row.dataset.id = String(message.id);
  row.dataset.created = String(message.created);
  const time = new Date(message.created).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  row.title = `${dayLabel(message.created)} ${time}`;
  const side = make('div', 'chat-side');
  side.append(grouped ? make('time', 'chat-side-time', time) : faceOf(who.uuid, who.name));
  const main = make('div', 'chat-main');
  if (!grouped) {
    const head = make('div', 'community-message-head');
    head.append(make('b', '', who.name), make('time', '', time));
    main.append(head);
  }
  const pack = PACK_MESSAGE.exec(message.text);
  if (pack) {
    const box = make('div', 'pack-share');
    box.append(make('b', '', pack[1]), make('small', '', `${pack[2]} · ${pack[3]}`));
    if (!message.mine) {
      const install = make('button', 'tiny-action', 'Install this modpack');
      install.type = 'button';
      install.addEventListener('click', async () => {
        install.disabled = true;
        install.textContent = 'Installing…';
        try { await tools.installPack(pack[3], `${who.name}'s ${pack[1]}`.slice(0, 60)); install.textContent = 'Installed'; } catch (error) { tools.toast(tools.errorText(error)); install.disabled = false; install.textContent = 'Install this modpack'; }
      });
      box.append(install);
    }
    main.append(box);
  } else if (message.text) main.append(make('p', '', message.text));
  if (message.voice) main.append(voicePlayer(message.voice));
  const actions = make('div', 'chat-tools');
  if (message.gif) {
    const image = make('img', 'forum-attached');
    image.src = message.gif;
    image.alt = 'GIF';
    main.append(image);
    const gif = gifFromUrl(message.gif);
    if (gif) actions.append(favoriteButton(gif, 'chat-tool'));
  }
  if (message.mine) {
    // Two clicks: the first one asks, so a slip does not take a message back.
    const remove = make('button', 'chat-tool danger');
    remove.type = 'button';
    remove.title = 'Delete for both of you';
    remove.setAttribute('aria-label', 'Delete message');
    remove.append(icon(Trash2, 15));
    let armed: ReturnType<typeof setTimeout> | undefined;
    remove.addEventListener('click', () => {
      if (!armed) {
        remove.classList.add('armed');
        remove.title = 'Click again to delete';
        armed = setTimeout(() => { armed = undefined; remove.classList.remove('armed'); remove.title = 'Delete for both of you'; }, 3000);
        return;
      }
      clearTimeout(armed);
      unsend(message.id);
    });
    actions.append(remove);
  }
  row.append(side, main);
  // Your own message: the trash slides out from behind the bubble.
  if (actions.childElementCount) (message.mine ? main : row).append(actions);
  return row;
}

/** From the friends list or a notification: the chat window with that friend. */
export async function openChat(friend: From) {
  if (dm?.friend.uuid === friend.uuid) { dm.element.querySelector('input')?.focus(); return; }
  dm?.close();
  me ??= await request<{ uuid: string; name: string }>('GET', '/v1/me').then((answer) => ({ uuid: answer.uuid, name: answer.name })).catch(() => undefined);
  const element = make('section', 'dm-window community-chat');
  element.setAttribute('role', 'dialog');
  element.setAttribute('aria-label', `Chat with ${friend.name}`);
  const head = make('div', 'dm-head');
  const face = make('div', 'notify-face');
  face.append(faceOf(friend.uuid, friend.name));
  const who = make('div', 'notify-who');
  who.append(make('b', '', friend.name), make('small', '', 'Direct messages'));
  const close = make('button', 'notify-close');
  close.type = 'button';
  close.setAttribute('aria-label', 'Close chat');
  close.append(icon(X, 14));
  head.append(face, who, close);
  const list = make('div', 'community-messages dm-list');
  const form = make('form', 'chat-composer');
  const box = make('div', 'chat-box');
  const input = make('input', 'text-input');
  input.maxLength = 500;
  input.placeholder = `Message ${friend.name}`;
  input.setAttribute('aria-label', `Message ${friend.name}`);
  const gifButton = make('button', 'chat-gif', 'GIF');
  gifButton.type = 'button';
  gifButton.title = 'GIFs';
  const send = make('button', 'chat-send');
  send.type = 'submit';
  send.setAttribute('aria-label', 'Send');
  send.append(icon(SendHorizontal, 17));
  const mic = voiceRecorder(friend, (sent) => { window_.add([{ id: sent.id, mine: true, text: '', gif: null, voice: sent.voice, created: sent.created }]); list.scrollTop = list.scrollHeight; });
  box.append(input, mic, emojiButton(input), gifButton, send);
  form.append(box);
  element.append(head, list, form);
  document.body.append(element);
  requestAnimationFrame(() => element.classList.add('open'));

  const window_: DmWindow = {
    friend, element, list, last: 0, timer: setInterval(() => void refresh(), 4000),
    add(messages) {
      const atBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 60;
      const first = window_.last === 0;
      let added = 0;
      for (const message of messages) {
        if (message.id <= window_.last) continue;
        added += 1;
        const fresh = !first;
        window_.last = message.id;
        list.querySelector('.chat-empty')?.remove();
        const last = [...list.querySelectorAll<HTMLElement>('.community-message')].at(-1);
        if (!last || dayOf(Number(last.dataset.created)) !== dayOf(message.created)) {
          const line = make('div', 'chat-day');
          line.append(make('span', '', dayLabel(message.created)));
          list.append(line);
        }
        const who = message.mine ? me ?? { uuid: '', name: 'You' } : friend;
        const grouped = Boolean(last && last.dataset.uuid === who.uuid && message.created - Number(last.dataset.created) < 5 * 60_000 && dayOf(Number(last.dataset.created)) === dayOf(message.created));
        const row = dmRow(message, who, grouped, (id) => void unsend(id));
        if (fresh) row.classList.add('fresh');
        list.append(row);
      }
      if (!list.querySelector('.community-message') && !list.querySelector('.chat-empty')) {
        const empty = make('div', 'chat-empty');
        empty.append(icon(MessageCircle, 28), make('b', '', `Say hi to ${friend.name}`), make('span', '', 'Only the two of you see these messages.'));
        list.append(empty);
      }
      if (first || (added && (atBottom || messages.some((message) => message.mine)))) list.scrollTop = list.scrollHeight;
    },
    remove(id) {
      const row = list.querySelector<HTMLElement>(`.community-message[data-id="${id}"]`);
      if (!row) return;
      const next = row.nextElementSibling as HTMLElement | null;
      // The next message of the same person now starts the group (it shows the face).
      if (next?.classList.contains('grouped') && !row.classList.contains('grouped')) {
        next.classList.remove('grouped');
        const face = next.querySelector('.chat-side');
        const who = next.dataset.uuid === friend.uuid ? friend : me;
        if (face && who) face.replaceChildren(faceOf(who.uuid, who.name));
      }
      const before = row.previousElementSibling;
      row.remove();
      if (before?.classList.contains('chat-day') && (!before.nextElementSibling || before.nextElementSibling.classList.contains('chat-day'))) before.remove();
    },
    refresh: () => refresh(),
    close() {
      clearInterval(window_.timer);
      if (dm === window_) dm = undefined;
      element.classList.remove('open');
      element.classList.add('leaving');
      setTimeout(() => element.remove(), 260);
    },
  };
  dm = window_;
  const refresh = async () => {
    if (dm !== window_ || document.hidden) return;
    try {
      const { messages } = await request<{ messages: Direct[] }>('GET', `/v1/messages/${friend.uuid}`);
      if (dm !== window_) return;
      window_.add(messages);
      // Messages taken back since: gone here too.
      const kept = new Set(messages.map((message) => message.id));
      const oldest = messages[0]?.id ?? 0;
      for (const row of list.querySelectorAll<HTMLElement>('.community-message[data-id]')) {
        const id = Number(row.dataset.id);
        if (id >= oldest && !kept.has(id)) window_.remove(id);
      }
    } catch (error) {
      if (window_.last === 0) { list.replaceChildren(make('p', 'chat-empty', tools.errorText(error))); clearInterval(window_.timer); }
    }
  };
  const unsend = async (id: number) => {
    try {
      await request('POST', `/v1/dm/${id}/delete`);
      window_.remove(id);
    } catch (error) {
      tools.toast(tools.errorText(error));
    }
  };
  const deliver = async (body: { text: string; gif?: string }) => {
    send.disabled = true;
    try {
      const sent = await request<{ id: number; text: string; gif: string | null; created: number }>('POST', '/v1/messages', { to: friend.uuid, ...body });
      window_.add([{ id: sent.id, mine: true, text: sent.text, gif: sent.gif, created: sent.created }]);
      list.scrollTop = list.scrollHeight;
    } catch (error) {
      tools.toast(tools.errorText(error));
    } finally {
      send.disabled = false;
    }
  };
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text || send.disabled) return;
    input.value = '';
    void deliver({ text }).then(() => input.focus());
  });
  gifButton.addEventListener('click', () => gifPicker(gifButton, (gif) => void deliver({ text: input.value.trim(), gif: gif.id }).then(() => { input.value = ''; }), () => undefined));
  close.addEventListener('click', window_.close);
  element.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !element.querySelector('.gif-picker')) window_.close(); });
  input.focus();
  await refresh();
}

export async function inviteFriend(friend: From) {
  try {
    await request('POST', '/v1/hosting/invite', { to: friend.uuid });
    tools.toast(`${friend.name} got your invite.`);
  } catch (error) {
    tools.toast(tools.errorText(error));
  }
}

async function check() {
  if (isDoNotDisturb() || !await window.launcher.isCommunityConfigured().catch(() => false)) return;
  try {
    const inbox = await request<Inbox>('GET', '/v1/inbox');
    for (const message of inbox.messages) {
      // The chat with them is open: the message goes there, not into a card.
      if (dm?.friend.uuid === message.from.uuid) dm.add([{ id: message.id, mine: false, text: message.text, gif: message.gif, voice: message.voice, created: message.created }]);
      else showMessage(message.from, message.text || (message.voice ? '🎤 Voice message' : ''), message.gif);
      showIsland({ kind: 'message', title: message.from.name, text: message.text || (message.voice ? 'sent a voice message' : 'sent a GIF'), face: message.from, action: () => void openChat(message.from) });
    }
    for (const gift of inbox.gifts ?? []) giftArrived(gift);
    for (const invite of inbox.invites) {
      showInvite(invite);
      showIsland({ kind: 'invite', title: `${invite.from.name} invites you`, text: `${invite.world} · ${invite.version}`, face: invite.from, duration: 12_000, buttons: [
        { label: 'Yes, join', main: true, run: () => { closeInvite(invite.id); tools.join(invite.from.uuid); } },
        { label: 'Later', run: () => undefined },
      ] });
    }
  } catch {
    // Offline or not signed in: try again later.
  }
}

export function startNotifications(next: Tools) {
  tools = next;
  stack.className = 'notify-stack';
  stack.setAttribute('aria-live', 'polite');
  document.body.append(stack);
  // Every 12 seconds while the launcher is in front, every minute behind other windows.
  let last = 0;
  setInterval(() => {
    const wait = document.hidden || !document.hasFocus() ? 60_000 : 12_000;
    if (Date.now() - last < wait - 500) return;
    last = Date.now();
    void check();
  }, 3000);
  void check();
  // Live: the server says the moment a friend writes (or invites); the inbox is checked at once, so messages and the
  // open chat appear in real time. The timer above stays as a backup.
  let checking = false;
  let again = false;
  const now = async () => {
    if (checking) { again = true; return; }
    checking = true;
    do { again = false; await check(); } while (again);
    checking = false;
  };
  window.launcher?.onCommunityLive?.((poke) => {
    if (poke.kind === 'dm' && poke.deleted && dm?.friend.uuid === poke.from) { dm.remove(Number(poke.deleted)); return; }
    if (poke.kind === 'dm' || poke.kind === 'inbox') void now();
  });
  void window.launcher?.isCommunityConfigured?.().then((ready) => { if (ready) void window.launcher.communityLive(undefined).catch(() => undefined); }).catch(() => undefined);
}
