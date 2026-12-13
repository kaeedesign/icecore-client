// Friend things that use the Community server: gifts from the shop, the story of a friendship, voice messages, the
// builds of the week and the team map (pins friends share for the same world or server).
import { Gift, MapPin, Mic, Pause, Play, Square, Trophy, X, createElement, type IconNode } from 'lucide';
import { faceOf } from './community';
import { showIsland } from './island';
import { micConstraints } from './mic';

type From = { uuid: string; name: string };
type Tools = { toast(text: string): void; errorText(error: unknown): string; achieve(event: 'gift'): void };
let tools: Tools = { toast: () => undefined, errorText: (error) => String(error), achieve: () => undefined };
export function startSocialExtras(next: Tools) { tools = next; }

const request = <T>(method: 'GET' | 'POST', path: string, body?: unknown) => window.launcher.communityRequest(method, path, body) as Promise<T>;
function make<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}
const icon = (node: IconNode, size = 14) => createElement(node, { width: size, height: size, 'stroke-width': 2.2, 'aria-hidden': 'true' });

function sheet(title: string, body: HTMLElement) {
  const dialog = make('dialog', 'ask ask-wide smart-panel social-sheet');
  const close = make('button', 'ask-cancel', 'Close');
  close.type = 'button';
  close.addEventListener('click', () => dialog.close());
  const actions = make('div');
  actions.append(close);
  dialog.append(make('p', '', title), body, actions);
  dialog.addEventListener('keydown', (event) => event.stopPropagation());
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

// ---- Gifts ---------------------------------------------------------------------------------------------------------
type ShopItem = { id: string; name: string; price: number };
export function giftButton(item: ShopItem, setBalance: (coins: number) => void) {
  const button = make('button', 'shop-gift');
  button.type = 'button';
  button.title = `Send ${item.name} to a friend`;
  button.setAttribute('aria-label', button.title);
  button.append(icon(Gift, 14));
  button.addEventListener('click', (event) => { event.stopPropagation(); void openGift(item, setBalance); });
  return button;
}

async function openGift(item: ShopItem, setBalance: (coins: number) => void) {
  const body = make('div', 'gift-sheet');
  const dialog = sheet(`Gift ${item.name}`, body);
  body.append(make('small', 'gift-help', `It costs you ${item.price} IceCoins. Your friend gets it right away and can wear it.`));
  let friends: From[] = [];
  try { friends = (await request<{ friends: From[] }>('GET', '/v1/friends')).friends; } catch (error) { body.append(make('p', 'gift-help', tools.errorText(error))); return; }
  if (!friends.length) { body.append(make('p', 'gift-help', 'Add friends first.')); return; }
  const note = make('input', 'text-input');
  note.maxLength = 120;
  note.placeholder = 'A note (optional)';
  const list = make('div', 'gift-friends');
  for (const friend of friends) {
    const row = make('button', 'gift-friend');
    row.type = 'button';
    row.append(faceOf(friend.uuid, friend.name), make('b', '', friend.name), make('span', 'gift-send', 'Send'));
    row.addEventListener('click', async () => {
      row.disabled = true;
      try {
        const result = await request<{ balance: number }>('POST', '/v1/gifts', { to: friend.uuid, item: item.id, note: note.value.trim() });
        setBalance(result.balance);
        tools.achieve('gift');
        dialog.close();
        showIsland({ kind: 'info', title: 'Gift sent!', text: `${friend.name} got ${item.name}.`, icon: Gift });
      } catch (error) {
        tools.toast(tools.errorText(error));
        row.disabled = false;
      }
    });
    list.append(row);
  }
  body.append(note, list);
}

/** A gift that arrived (from the inbox). */
export function giftArrived(gift: { from: From; itemName: string; note: string }) {
  showIsland({ kind: 'friend', title: `${gift.from.name} sent you a gift!`, text: gift.note ? `${gift.itemName} · "${gift.note}"` : `${gift.itemName}. Wear it in the shop.`, face: gift.from, duration: 8000 });
}

// ---- The story of a friendship ---------------------------------------------------------------------------------------
type Story = { since: number; minutesTogether: number; firstPlayed: number | null; lastPlayed: number | null; messages: number; firstMessage: number | null; worldVisits: number; gifts: number };
const date = (time: number) => new Date(time).toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' });
const hours = (minutes: number) => (minutes < 60 ? `${minutes} min` : `${Math.round(minutes / 6) / 10} h`);

export async function openFriendStory(friend: From) {
  const body = make('div', 'story-sheet');
  sheet(`You and ${friend.name}`, body);
  body.textContent = 'Loading…';
  try {
    const story = await request<Story>('GET', `/v1/friends/${friend.uuid}/history`);
    const days = Math.max(1, Math.round((Date.now() - story.since) / 86_400_000));
    body.replaceChildren();
    const stats = make('div', 'story-stats');
    const stat = (value: string, label: string) => { const box = make('div', 'story-stat'); box.append(make('b', '', value), make('small', '', label)); stats.append(box); };
    stat(`${days}`, days === 1 ? 'day as friends' : 'days as friends');
    stat(hours(story.minutesTogether), 'played together');
    stat(String(story.messages), 'messages');
    stat(String(story.worldVisits), 'world visits');
    const line = make('ol', 'story-line');
    const moment = (time: number | null, text: string) => { if (!time) return; const item = make('li'); item.append(make('time', '', date(time)), make('span', '', text)); line.append(item); };
    moment(story.since, 'You became friends');
    moment(story.firstMessage, 'Your first message');
    moment(story.firstPlayed, 'First time playing together');
    moment(story.lastPlayed, 'Last time playing together');
    if (story.gifts) line.append(Object.assign(make('li'), { textContent: `${story.gifts} gift(s) between you` }));
    body.append(stats, line);
  } catch (error) {
    body.textContent = tools.errorText(error);
  }
}

// ---- Voice messages --------------------------------------------------------------------------------------------------
export type VoiceNote = { url: string; seconds: number };
const voiceCache = new Map<string, string>();

export function voicePlayer(voice: VoiceNote) {
  const box = make('div', 'voice-note');
  const button = make('button', 'voice-play');
  button.type = 'button';
  button.setAttribute('aria-label', 'Play voice message');
  button.append(icon(Play, 14));
  const bar = make('span', 'voice-bar');
  const fill = make('i');
  bar.append(fill);
  box.append(button, bar, make('small', '', `0:${String(voice.seconds).padStart(2, '0')}`));
  let audio: HTMLAudioElement | undefined;
  button.addEventListener('click', async () => {
    if (audio && !audio.paused) { audio.pause(); return; }
    try {
      if (!audio) {
        let url = voiceCache.get(voice.url);
        if (!url) {
          const bytes = await window.launcher.readVoiceMessage(voice.url);
          url = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'audio/webm' }));
          voiceCache.set(voice.url, url);
        }
        audio = new Audio(url);
        audio.addEventListener('timeupdate', () => { fill.style.width = `${Math.min(100, (audio!.currentTime / voice.seconds) * 100)}%`; });
        audio.addEventListener('pause', () => button.replaceChildren(icon(Play, 14)));
        audio.addEventListener('play', () => button.replaceChildren(icon(Pause, 14)));
        audio.addEventListener('ended', () => { fill.style.width = '0%'; });
      }
      await audio.play();
    } catch (error) {
      tools.toast(tools.errorText(error));
    }
  });
  return box;
}

/** The microphone button in a chat: click to record (up to a minute), click again to send. While it records, the X
 * next to it (or Escape) throws the recording away instead. */
export function voiceRecorder(friend: From, sent: (message: { id: number; text: string; gif: null; voice: VoiceNote; created: number }) => void) {
  const holder = make('span', 'chat-voice-holder');
  const button = make('button', 'chat-voice');
  button.type = 'button';
  button.title = 'Voice message';
  button.setAttribute('aria-label', 'Record a voice message');
  button.append(icon(Mic, 16));
  const cancel = make('button', 'chat-voice-cancel');
  cancel.type = 'button';
  cancel.title = 'Cancel (Esc)';
  cancel.setAttribute('aria-label', 'Cancel the voice message');
  cancel.hidden = true;
  cancel.append(icon(X, 14));
  holder.append(cancel, button);
  let recorder: MediaRecorder | undefined;
  let started = 0;
  let cancelled = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = () => { if (recorder?.state === 'recording') recorder.stop(); };
  const throwAway = () => { if (recorder?.state !== 'recording') return; cancelled = true; stop(); };
  cancel.addEventListener('click', throwAway);
  const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape' && recorder?.state === 'recording') { event.preventDefault(); event.stopPropagation(); throwAway(); } };
  button.addEventListener('click', async () => {
    if (recorder?.state === 'recording') { stop(); return; }
    cancelled = false;
    let stream: MediaStream;
    // The microphone chosen in Settings (the same one the island hears), not whatever Windows calls the default: that
    // was often a silent or virtual one, and friends got empty messages.
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: micConstraints() }); } catch {
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); } catch { tools.toast('The microphone is not available.'); return; }
    }
    // How loud it got: a message with nothing in it is not sent.
    const meter = new AudioContext();
    const analyser = meter.createAnalyser();
    analyser.fftSize = 1024;
    meter.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    let peak = 0;
    const listen = setInterval(() => { analyser.getFloatTimeDomainData(samples); for (const sample of samples) peak = Math.max(peak, Math.abs(sample)); }, 50);
    const chunks: Blob[] = [];
    recorder = new MediaRecorder(stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 48_000 });
    recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
    recorder.onstop = async () => {
      clearTimeout(timer);
      clearInterval(listen);
      void meter.close();
      stream.getTracks().forEach((track) => track.stop());
      document.removeEventListener('keydown', onKey, true);
      cancel.hidden = true;
      button.classList.remove('recording');
      button.title = 'Voice message';
      button.replaceChildren(icon(Mic, 16));
      if (cancelled) { tools.toast('Voice message cancelled.'); return; }
      const seconds = Math.min(60, Math.round((Date.now() - started) / 1000));
      if (seconds < 1) { tools.toast('Hold on a bit longer: say something, then click again.'); return; }
      if (peak < 0.02) { tools.toast('Nothing could be heard, so it was not sent. Pick your microphone in Settings → Experimental Features → Microphone.'); return; }
      try {
        const bytes = new Uint8Array(await new Blob(chunks, { type: 'audio/webm' }).arrayBuffer());
        sent(await window.launcher.sendVoiceMessage(friend.uuid, seconds, bytes) as Parameters<typeof sent>[0]);
      } catch (error) {
        tools.toast(tools.errorText(error));
      }
    };
    started = Date.now();
    recorder.start();
    button.classList.add('recording');
    button.title = 'Send';
    button.replaceChildren(icon(Square, 14));
    cancel.hidden = false;
    document.addEventListener('keydown', onKey, true);
    timer = setTimeout(stop, 60_000);
  });
  return holder;
}

// ---- Builds of the week ----------------------------------------------------------------------------------------------
type Build = { rank: number; id: number; title: string; score: number; author: From; image: string };
export async function weeklyBuilds(open: (post: number) => void) {
  const section = make('section', 'builds-week');
  const head = make('div', 'builds-head');
  head.append(icon(Trophy, 16), make('b', '', 'Builds of the week'), make('small', '', 'Post a screenshot with #build: the most upvoted win.'));
  section.append(head);
  try {
    const { builds, endsAt } = await request<{ builds: Build[]; endsAt: number }>('GET', '/v1/builds/week');
    const left = Math.max(0, Math.ceil((endsAt - Date.now()) / 86_400_000));
    head.append(make('span', 'builds-left', `${left} day${left === 1 ? '' : 's'} left`));
    const row = make('div', 'builds-row');
    if (!builds.length) row.append(make('p', 'builds-empty', 'No builds yet this week. Be the first!'));
    for (const build of builds.slice(0, 5)) {
      const card = make('button', `build-card rank-${build.rank}`);
      card.type = 'button';
      const image = make('img');
      image.src = build.image;
      image.alt = build.title;
      image.loading = 'lazy';
      const words = make('span', 'build-words');
      words.append(make('b', '', `#${build.rank} ${build.title}`), make('small', '', `${build.author.name} · ${build.score} votes`));
      card.append(image, words);
      card.addEventListener('click', () => open(build.id));
      row.append(card);
    }
    section.append(row);
  } catch {
    return undefined;
  }
  return section;
}

// ---- Team map --------------------------------------------------------------------------------------------------------
type Pin = { id: number; mine: boolean; by: From; name: string; dimension: string; x: number; y: number; z: number };
const DIMENSIONS: Record<string, string> = { overworld: 'Overworld', the_nether: 'Nether', the_end: 'The End' };

export async function openTeamMap(place: string, label: string) {
  const body = make('div', 'pins-sheet');
  sheet(`Team map · ${label}`, body);
  const key = place.trim().toLowerCase().replace(/[^a-z0-9 ._:-]/g, '').slice(0, 80);
  const form = make('form', 'pins-form');
  const name = make('input', 'text-input');
  name.placeholder = 'Name (Base, Village…)';
  name.maxLength = 40;
  name.required = true;
  const coords = (placeholder: string) => { const input = make('input', 'text-input pins-coord'); input.type = 'number'; input.placeholder = placeholder; input.required = true; return input; };
  const x = coords('X');
  const y = coords('Y');
  const z = coords('Z');
  const dimension = make('select', 'text-input');
  for (const [value, text] of Object.entries(DIMENSIONS)) dimension.append(new Option(text, value));
  const add = make('button', 'tiny-action', 'Share pin');
  add.type = 'submit';
  form.append(name, x, y, z, dimension, add);
  const list = make('div', 'pins-list');
  body.append(make('small', 'gift-help', 'Pins are shared with your friends who play here too. Press F3 in the game to see your position.'), form, list);
  const paint = async () => {
    try {
      const { pins } = await request<{ pins: Pin[] }>('GET', `/v1/pins?place=${encodeURIComponent(key)}`);
      list.replaceChildren();
      if (!pins.length) list.append(make('p', 'builds-empty', 'No pins yet.'));
      for (const pin of pins) {
        const row = make('div', 'pin-row');
        const words = make('div');
        words.append(make('b', '', pin.name), make('small', '', `${pin.x} ${pin.y} ${pin.z} · ${DIMENSIONS[pin.dimension] ?? pin.dimension} · ${pin.mine ? 'you' : pin.by.name}`));
        const copy = make('button', 'tiny-action', 'Copy');
        copy.type = 'button';
        copy.addEventListener('click', () => { void navigator.clipboard.writeText(`${pin.x} ${pin.y} ${pin.z}`); tools.toast('Copied.'); });
        row.append(icon(MapPin, 16), words, copy);
        if (pin.mine) {
          const remove = make('button', 'tiny-action', 'Remove');
          remove.type = 'button';
          remove.addEventListener('click', async () => { await request('POST', `/v1/pins/${pin.id}/remove`).catch((error) => tools.toast(tools.errorText(error))); void paint(); });
          row.append(remove);
        }
        list.append(row);
      }
    } catch (error) {
      list.replaceChildren(make('p', 'builds-empty', tools.errorText(error)));
    }
  };
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    add.disabled = true;
    try {
      await request('POST', '/v1/pins', { place: key, name: name.value.trim(), dimension: dimension.value, x: Number(x.value), y: Number(y.value), z: Number(z.value) });
      name.value = x.value = y.value = z.value = '';
      await paint();
    } catch (error) { tools.toast(tools.errorText(error)); }
    add.disabled = false;
  });
  await paint();
}
