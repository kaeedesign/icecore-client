// The island at the top centre (like the iPhone's Dynamic Island), made to feel like a small assistant living in
// the launcher: a dark pill with a breathing orb that grows into a message, "thinks" for a moment with three dots,
// then types the words out. It brings messages, friends coming online, invites, quests and Xbox-style achievements,
// and now and then it speaks up by itself with something useful. One thing at a time; the mouse on it keeps it open.
import { Film, Globe, ScrollText, Trophy, UserCheck, createElement, type IconNode } from 'lucide';
import { faceOf } from './community';
import { isDoNotDisturb } from './friends';
import { playConfetti, playIslandChime, playIslandHover, playIslandPop, playIslandTyping, playPanelSwoosh } from './island-sound';

/**
 * What the island's character (island-soul.ts) plugs in: its voice while writing, words to say first on a click,
 * whether to hold messages back (the player is in the game), and how a message is coloured by its mood.
 */
export const islandHooks = {
  voice: (_notes: number[]): (() => void) => () => undefined,
  /** True when a click was used up by the character (a sulk, an easter egg…), so no tip comes. */
  click: (): boolean => false,
  hold: (): boolean => false,
  flavour: (event: IslandEvent): IslandEvent => event,
  /** Right before any message shows. */
  before: (): void => undefined,
};
export const islandNode = () => island;
export const islandBusy = () => busy || queue.length > 0;
export const islandAsleep = () => asleep;
export const islandPage = () => currentPage();
export const islandLooking = () => looking();
export const islandOwnName = () => islandName();

export type IslandEvent = {
  kind: 'ai' | 'message' | 'achievement' | 'friend' | 'invite' | 'quest' | 'info';
  title: string;
  text?: string;
  face?: { uuid: string; name: string };
  icon?: IconNode;
  /** Shown on the right, like "+120" for a quest. */
  badge?: string;
  duration?: number;
  /** Clicking the island does this (open the chat, join the world…). */
  action?: () => void;
  /** Small answers right in the island, like Yes / Later for an invite. */
  buttons?: Array<{ label: string; main?: boolean; run: () => void }>;
  /** A passing state ("Listening…", "Thinking"): whatever comes next replaces it at once. */
  status?: boolean;
  /** An answer to something the player said: never held back in the game or in Do not disturb. */
  asked?: boolean;
  /** How its star moves: breathing with the player's voice while it hears them, turning while it thinks. */
  mood?: 'hearing' | 'thinking';
  /** The cat shows how it feels next to what it says: puzzled is the anime "no idea" face. */
  cat?: 'puzzled';
};
/** Something the island may say by itself; undefined when there is nothing worth saying now. */
export type Thought = () => IslandEvent | undefined | Promise<IslandEvent | undefined>;

const DURATION: Record<IslandEvent['kind'], number> = { ai: 5600, message: 5200, achievement: 6400, friend: 4200, invite: 7500, quest: 5600, info: 3600 };
const KIND_ICON: Partial<Record<IslandEvent['kind'], IconNode>> = { achievement: Trophy, friend: UserCheck, invite: Globe, quest: ScrollText };
/** Pop-ups the player did not ask for are held back in "Do not disturb"; answers to their own clicks are not. */
const QUIET: Array<IslandEvent['kind']> = ['ai', 'message', 'achievement', 'friend', 'invite', 'quest'];
/** It speaks up by itself at most this often, and only while someone is using the launcher. */
const THOUGHT_EVERY = 150_000;
/** It only speaks by itself to someone who is looking: the window in front and used within this time. */
const LOOKING = 60_000;

const island = document.createElement('div');
const content = document.createElement('div');
const idleOrb = document.createElement('span');
const queue: IslandEvent[] = [];
const thoughts: Thought[] = [];
let busy = false;
let hovered = false;
let skip: (() => void) | undefined;
let lastActive = Date.now();
let lastSpoke = Date.now();
/** True while something of the page (like the Settings tabs) sits where the island is: it hides and waits. */
let asleep = false;
const calm = () => document.documentElement.hasAttribute('data-still');
/** The name the player gave the island in Settings (empty when it has none). */
const NAME_KEY = 'islandName';
const islandName = () => { try { return (localStorage.getItem(NAME_KEY) ?? '').trim(); } catch { return ''; } };

function make<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}
const icon = (node: IconNode, size = 18) => createElement(node, { width: size, height: size, 'stroke-width': 2.2, 'aria-hidden': 'true' });
/** Waits on the island's own clock while the launcher is in the background (its timers are slowed down there). */
let clock: Worker | undefined;
let clockId = 0;
const ticking = new Map<number, () => void>();
const wait = (ms: number) => new Promise<void>((done) => {
  if (!document.hidden) { setTimeout(done, ms); return; }
  try {
    if (!clock) {
      clock = new Worker(new URL('./island-clock.worker.ts', import.meta.url), { type: 'module', name: 'island-clock' });
      clock.onmessage = (event: MessageEvent<number>) => { ticking.get(event.data)?.(); ticking.delete(event.data); };
    }
    const id = ++clockId;
    ticking.set(id, done);
    clock.postMessage({ id, ms });
  } catch {
    setTimeout(done, ms);
  }
});

/** The assistant's face: a big sparkle with a small one and a dot, that breathe and twinkle. */
const SPARK = '<svg viewBox="0 0 24 24" aria-hidden="true">'
  + '<path class="spark-big" d="M10 3.5 Q11.1 11.9 19 13 Q11.1 14.1 10 22.5 Q8.9 14.1 1 13 Q8.9 11.9 10 3.5Z"/>'
  + '<path class="spark-small" d="M19 1 Q19.5 4.5 23 5 Q19.5 5.5 19 9 Q18.5 5.5 15 5 Q18.5 4.5 19 1Z"/>'
  + '<circle class="spark-dot" cx="21" cy="12" r="1.3"/></svg>';
/** No idea: its sparkle with an anime sweat drop sliding down beside it. */
function puzzledCat() {
  const element = orb();
  element.classList.add('island-puzzled');
  const drop = make('span', 'cat-sweat');
  drop.setAttribute('aria-hidden', 'true');
  element.append(drop);
  return element;
}
function orb(size = 'island-spark') {
  const element = make('span', size);
  element.innerHTML = SPARK;
  return element;
}

function bars() {
  const element = make('span', 'island-bars');
  element.setAttribute('aria-hidden', 'true');
  for (let index = 0; index < 5; index++) element.append(make('i'));
  return element;
}

function build(event: IslandEvent) {
  const row = make('div', `island-row island-${event.kind}${event.mood ? ' island-mood-' + event.mood : ''}`);
  const lead = make('span', 'island-lead');
  if (event.face) lead.append(faceOf(event.face.uuid, event.face.name));
  else if (event.cat === 'puzzled') lead.append(puzzledCat());
  else if (event.icon || KIND_ICON[event.kind]) lead.append(icon(event.icon ?? KIND_ICON[event.kind]!, event.kind === 'achievement' ? 22 : 18));
  else lead.append(orb());
  if (event.kind === 'friend') lead.append(make('span', 'island-online'));
  const words = make('div', 'island-words');
  if (event.kind === 'achievement') words.append(make('small', '', 'Achievement unlocked'));
  if (event.kind === 'quest') words.append(make('small', '', 'Quest complete'));
  // When it has a name, it signs what it says itself.
  if ((event.kind === 'ai' || event.kind === 'info') && islandName()) words.append(make('small', 'island-name', islandName()));
  const title = make('b', 'island-type', event.title);
  words.append(title);
  if (event.text) words.append(make('span', 'island-type', event.text));
  if (event.buttons?.length) {
    const answers = make('div', 'island-buttons');
    for (const answer of event.buttons) {
      const button = make('button', answer.main ? 'island-answer island-answer-main' : 'island-answer', answer.label);
      button.type = 'button';
      button.addEventListener('click', (click) => { click.stopPropagation(); answer.run(); hovered = false; skip?.(); });
      answers.append(button);
    }
    words.append(answers);
  }
  row.append(lead, words);
  if (event.badge) row.append(make('span', 'island-badge', event.badge));
  else if (event.kind === 'message' || event.kind === 'invite') row.append(bars());
  return row;
}

/** Writes the words out: each letter comes up out of a soft blur just after the one before it. */
async function typeOut(row: HTMLElement, still: () => boolean) {
  const lines = [...row.querySelectorAll<HTMLElement>('.island-type')];
  if (calm()) return;
  const total = lines.reduce((sum, line) => sum + (line.textContent?.length ?? 0), 0);
  // Long text goes faster, so the whole thing takes about a second.
  const gap = Math.max(8, Math.min(24, 1100 / Math.max(1, total)));
  let delay = 0;
  const notes: number[] = [];
  let lastNote = -999;
  for (const line of lines) {
    const text = line.textContent ?? '';
    line.textContent = '';
    for (const letter of text) {
      const element = make('i', 'island-char');
      element.textContent = letter;
      element.style.animationDelay = `${Math.round(delay)}ms`;
      // A soft note every few letters (not on spaces), like a little melody while it writes.
      if (letter.trim() && delay - lastNote >= 75) { notes.push(delay); lastNote = delay; }
      delay += gap;
      line.append(element);
    }
    delay += 90;
  }
  // The typing notes play also while the launcher is in the background, so its messages are heard during the game.
  const hushNotes = playIslandTyping(notes);
  const hushVoice = document.hasFocus() ? islandHooks.voice(notes) : () => undefined;
  const hush = () => { hushNotes(); hushVoice(); };
  const end = Date.now() + delay + 400;
  while (Date.now() < end) {
    if (!still()) { row.classList.add('typed'); hush(); return; }
    await wait(50);
  }
}

/** Any CSS colour as #rrggbb, for the game. */
const swatch = document.createElement('canvas').getContext('2d');
function hex(value: string, fallback: string) {
  if (!swatch || !value.trim()) return fallback;
  swatch.fillStyle = fallback;
  swatch.fillStyle = value.trim();
  return /^#[0-9a-f]{6}$/i.test(swatch.fillStyle) ? swatch.fillStyle : fallback;
}
/** The island's colours now, as the game wants them. */
function islandColours() {
  const style = getComputedStyle(island);
  return {
    light: hex(style.getPropertyValue('--island-light') || style.getPropertyValue('--accent-light'), '#8be4ff'),
    deep: hex(style.getPropertyValue('--island-deep') || style.getPropertyValue('--accent'), '#55b8f5'),
  };
}
let sentLook = '';
/** Colours and name for the island in the game, sent again whenever they change. */
function sendLook() {
  const look = { ...islandColours(), name: islandName() };
  const key = JSON.stringify(look);
  if (key === sentLook) return;
  sentLook = key;
  try { window.launcher.islandLook(look); } catch { /* An older preload. */ }
}
/**
 * The island moves into the game while the game shows it: it flies up out of the launcher like a window dragged to
 * another screen, and drops back in when the game is closed.
 */
let away = false;
function setAway(next: boolean) {
  if (next === away) return;
  away = next;
  if (next) {
    hovered = false;
    island.classList.remove('returning');
    island.classList.add('away');
  } else {
    island.classList.add('returning');
    island.classList.remove('away');
    setTimeout(() => { if (!away) island.classList.remove('returning'); }, 900);
  }
  playPanelSwoosh(!next);
}
export const islandAway = () => away;
let mirrorId = 0;
/** The island in the game (the ICECORE mod) shows the same message, with the same timing. */
function mirrorStart(event: IslandEvent) {
  sendLook();
  const { light, deep } = islandColours();
  const icon = event.kind === 'achievement' ? 'trophy' : event.icon === Film ? 'film' : event.face ? 'face' : event.cat === 'puzzled' ? 'puzzled' : event.icon || KIND_ICON[event.kind] ? 'icon' : '';
  try {
    window.launcher.islandMirror({
      phase: 'start', id: ++mirrorId, at: Date.now(), kind: event.kind, title: event.title, text: event.text ?? '',
      name: (event.kind === 'ai' || event.kind === 'info') ? islandName() : '', mood: event.mood ?? '', icon,
      thinking: (event.kind === 'ai' || event.kind === 'message') && !event.status, calm: calm(), light, deep,
    });
  } catch { /* An older preload without the mirror. */ }
}
function mirrorEnd() {
  try { window.launcher.islandMirror({ phase: 'end', id: mirrorId, at: Date.now() }); } catch { /* Nothing to tell. */ }
}

let playing: IslandEvent | undefined;
async function play(event: IslandEvent) {
  playing = event;
  // Asked now rather than taken from the last news: a launcher opened during the game must not show it as well.
  const inGame = await window.launcher.islandAwayNow().catch(() => away);
  if (inGame !== away) setAway(inGame);
  mirrorStart(event);
  const row = build(event);
  // Measured off-screen first, so the pill grows straight to the size of the whole text.
  const probe = make('div', 'island-probe');
  probe.append(row);
  document.body.append(probe);
  const width = Math.min(Math.ceil(row.offsetWidth) + 38, Math.min(520, window.innerWidth - 40));
  const height = Math.max(52, Math.ceil(row.offsetHeight) + 18);
  probe.remove();

  let skipped = false;
  skip = () => { skipped = true; };
  island.className = `island busy island-is-${event.kind}${asleep ? ' asleep' : ''}` + (away ? ' away' : '');
  island.setAttribute('aria-label', [event.title, event.text].filter(Boolean).join('. '));
  island.style.cursor = event.action ? 'pointer' : '';
  island.onclick = event.action ? () => { event.action?.(); hovered = false; skip?.(); } : null;

  if (event.kind === 'achievement') {
    // Xbox style: first a round badge with the trophy, then it opens up with the name.
    content.replaceChildren(make('span', 'island-ring'), icon(Trophy, 24));
    content.className = 'island-content island-trophy';
    island.style.setProperty('--w', '58px');
    island.style.setProperty('--h', '58px');
    island.classList.add('round');
    await wait(80);
    content.classList.add('show');
    await wait(900);
    content.classList.remove('show');
    await wait(160);
    island.classList.remove('round');
  } else if ((event.kind === 'ai' || event.kind === 'message') && !event.status) {
    // A moment of "thinking": the orb and three dots, before the words come.
    const thinking = make('div', 'island-thinking');
    thinking.append(event.face ? faceOf(event.face.uuid, event.face.name) : orb(), make('span', 'island-dots'));
    thinking.querySelector('.island-dots')?.append(make('i'), make('i'), make('i'));
    content.className = 'island-content';
    content.replaceChildren(thinking);
    island.style.setProperty('--w', '96px');
    island.style.setProperty('--h', '40px');
    await wait(60);
    content.classList.add('show');
    await wait(calm() ? 100 : 800);
    content.classList.remove('show');
    await wait(200);
  }
  content.className = 'island-content';
  content.replaceChildren(row);
  island.style.setProperty('--w', `${width}px`);
  island.style.setProperty('--h', `${height}px`);
  // The pill follows the real size of the words, so text never sticks out (a second line, a late font…).
  const most = () => Math.min(520, window.innerWidth - 40);
  const fit = new ResizeObserver(() => {
    if (!row.isConnected) return;
    island.style.setProperty('--w', `${Math.min(Math.ceil(row.offsetWidth) + 38, most())}px`);
    island.style.setProperty('--h', `${Math.max(52, Math.ceil(row.offsetHeight) + 18)}px`);
  });
  fit.observe(row);
  await wait(calm() ? 0 : 240);
  content.classList.add('show');
  // Answers to the player are heard in the background too; everything else only while the launcher is in front.
  if (document.hasFocus() || event.asked) playIslandPop();
  if (event.kind === 'achievement') { island.classList.add('shine'); confetti(); }
  await typeOut(row, () => !skipped);

  let left = event.duration ?? DURATION[event.kind];
  while (left > 0 && !skipped) {
    await wait(100);
    if (!hovered) left -= 100;
  }
  island.onclick = null;
  mirrorEnd();
  // Cut short (clicked, or something newer came): its chirping stops too.
  if (skipped) window.dispatchEvent(new Event('island-hush'));
  fit.disconnect();
  content.classList.remove('show');
  island.classList.remove('shine');
  await wait(calm() ? 0 : 260);
  island.style.removeProperty('--w');
  island.style.removeProperty('--h');
  island.className = (asleep ? 'island asleep' : 'island') + (away ? ' away' : '');
  island.style.cursor = '';
  island.removeAttribute('aria-label');
  content.replaceChildren(idleOrb);
  skip = undefined;
  await wait(calm() ? 0 : 220);
  content.classList.add('show');
  await wait(400);
}

async function drain() {
  if (busy) return;
  busy = true;
  let held = false;
  while (queue.length) {
    while (asleep) await wait(200);
    // In the game: what comes now waits until the launcher is looked at again, then a short "while you played".
    while (islandHooks.hold() && QUIET.includes(queue[0]?.kind ?? 'info') && !queue[0]?.status && !queue[0]?.asked) { held = true; await wait(500); }
    if (held && queue.length > 2) {
      held = false;
      await play({ kind: 'info', title: 'While you were playing', text: `${queue.length} things happened. Here they come.` });
    }
    held = false;
    const next = queue.shift()!;
    // A passing state that already has something after it is over.
    if (next.status && queue.some((waiting) => waiting.status || waiting.asked)) continue;
    islandHooks.before();
    const event = next.status || next.asked ? next : islandHooks.flavour(next);
    if (QUIET.includes(event.kind) && isDoNotDisturb() && !event.status && !event.asked) continue;
    lastSpoke = Date.now();
    await play(event);
  }
  busy = false;
}

/** Confetti bursting out of the island for an achievement. */
function confetti() {
  if (calm()) return;
  if (document.hasFocus()) playConfetti();
  const box = island.getBoundingClientRect();
  const colours = ['#7dd3fc', '#f9a8d4', '#fde68a', '#86efac', '#c4b5fd', '#ffffff'];
  for (let index = 0; index < 34; index++) {
    const piece = make('i', 'island-confetti');
    const angle = Math.PI * (.1 + Math.random() * .8);
    const speed = 90 + Math.random() * 150;
    piece.style.left = `${box.left + box.width * (.2 + Math.random() * .6)}px`;
    piece.style.top = `${box.bottom - 6}px`;
    piece.style.background = colours[index % colours.length];
    piece.style.setProperty('--dx', `${Math.cos(angle) * speed * (Math.random() < .5 ? -1 : 1)}px`);
    piece.style.setProperty('--dy', `${Math.sin(angle) * speed}px`);
    piece.style.setProperty('--spin', `${Math.round((Math.random() - .5) * 900)}deg`);
    piece.style.animationDelay = `${Math.random() * 120}ms`;
    document.body.append(piece);
    setTimeout(() => piece.remove(), 1800);
  }
}

/** A slim progress bar in the resting island while something downloads; undefined takes it away. */
let progressBar: HTMLElement | undefined;
export function setIslandProgress(label: string | undefined, fraction?: number) {
  if (!label) {
    progressBar?.remove();
    progressBar = undefined;
    island.classList.remove('has-progress');
    return;
  }
  if (!progressBar) {
    // The label and percentage on top, the track with its fill below.
    progressBar = make('span', 'island-progress');
    const track = make('span', 'island-progress-track');
    track.append(make('i'));
    progressBar.append(make('small'), make('b'), track);
    island.append(progressBar);
  }
  island.classList.add('has-progress');
  progressBar.classList.toggle('unknown', fraction === undefined);
  const percent = Math.round(Math.min(1, Math.max(0, fraction ?? .35)) * 100);
  progressBar.querySelector('i')!.style.width = `${percent}%`;
  progressBar.querySelector('b')!.textContent = `${percent}%`;
  progressBar.querySelector('small')!.textContent = label;
  progressBar.title = label;
}

/** Shows something in the island (after whatever is showing now). */
export function showIsland(event: IslandEvent) {
  // The same message twice in a row is shown once.
  const last = queue.at(-1);
  if (last && last.title === event.title && last.text === event.text) return;
  if (queue.length > 6) queue.splice(0, queue.length - 6);
  if (event.status || event.asked) {
    // Talking with the player comes first: it goes before everything waiting, and cuts what is showing now
    // (an answer is not cut by the next answer, only by listening again).
    for (let index = queue.length - 1; index >= 0; index--) if (queue[index].status) queue.splice(index, 1);
    const after = queue.findIndex((waiting) => !waiting.asked);
    queue.splice(after < 0 ? queue.length : after, 0, event);
    if (busy && playing && !(playing.asked && !playing.status && event.asked && !event.status)) skip?.();
  } else {
    queue.push(event);
    if (playing?.status) skip?.();
  }
  void drain();
}

/** Takes away a passing state ("I'm listening…") at once, without showing anything else. */
export function endIslandStatus() {
  for (let index = queue.length - 1; index >= 0; index--) if (queue[index].status) queue.splice(index, 1);
  if (busy && playing?.status) { hovered = false; skip?.(); }
}

/** Something the island can bring up by itself (friends online, quests, tips…). */
export function addThought(thought: Thought) {
  thoughts.push(thought);
}

const TIPS: Array<[string, string]> = [
  ['Tip: press F2 in the game', 'Your screenshots show up in Gallery, ready to share.'],
  ['Did you know?', 'You can host your own world for friends from the Play page.'],
  ['Weekly quests', 'Play with friends to fill the "together" quests faster.'],
  ['Tip', 'Star a GIF in the library and it stays in Favourites.'],
  ['Feeling lost?', 'Settings are split into tabs now: General, Look, Storage.'],
  ['Tip', 'Drag a PNG onto Skins to add it to your library.'],
  ['Did you know?', 'The World time machine keeps 5 copies of every world you played.'],
];

/** Tips about the page that is open, said when the island is clicked there or when someone has just opened it. */
const PAGE_TIPS: Record<string, Array<[string, string]>> = {
  play: [['Play', 'Pick the game version and mod loader right next to the Play button.'], ['Host your world', 'Press "Host your world!" and friends can join you from their launcher.'], ['News', 'The newest ICECORE news is just below the banner.']],
  instances: [['Instances', 'Every instance keeps its own mods, worlds and settings.'], ['Tip', 'Make a new instance to try mods without touching your main one.']],
  mods: [['Finding mods', 'Pick the game version and loader on the left: you only see mods that fit.'], ['Modpacks', 'Switch to Modpacks at the top right to install a whole pack at once.']],
  versions: [['Versions', 'Install any Minecraft version here, then pick it on the Play page.']],
  skins: [['Skins', 'Drag a skin PNG onto the add tile to put it in your library.'], ['Rename a skin', 'Click the name of a skin to give it a new one.'], ['Capes', 'Your capes are in the panel: click one to wear it.'], ['Edit', 'The pencil on a skin opens its editor; the bin removes it.']],
  gallery: [['Gallery', 'Press F2 in the game: the screenshot shows up here.'], ['See it big', 'Click a picture to open it full size.']],
  servers: [['Servers', 'Your servers are listed here, so you can join one straight from the launcher.']],
  community: [['Community', 'Join a group to chat with players who play like you.'], ['GIFs', 'Star a GIF in the library and it stays in Favourites.'], ['Discussions', 'Start a discussion to show off a build or ask for help.']],
  profile: [['Player card', 'Your card can be saved as a picture or shown in Community.'], ['Achievements', 'They unlock as you play; the bar shows how many you have.']],
  settings: [['Settings', 'Split into tabs: General, Look, Storage, Advanced and About.'], ['Look', 'Look → Window background switches between Glass and Dark.'], ['Memory', 'General has quick buttons for how much memory the game gets.']],
};
const tipped = new Set<string>();
let lastTip = '';
const currentPage = () => document.querySelector('.page.active')?.id.replace(/^page-/, '') ?? '';
const looking = () => !document.hidden && document.hasFocus() && Date.now() - lastActive < LOOKING;

/** A tip about the open page (not the same one twice in a row); undefined when the page has none. */
function pageTip(): IslandEvent | undefined {
  const tips = PAGE_TIPS[currentPage()];
  if (!tips?.length) return undefined;
  const choices = tips.length > 1 ? tips.filter(([, text]) => text !== lastTip) : tips;
  const [title, text] = choices[Math.floor(Math.random() * choices.length)];
  lastTip = text;
  return { kind: 'ai', title, text };
}

/** The player's name, from the launcher (set in startIsland). */
let playerName: () => string | undefined = () => undefined;
/** Rare and a little silly: on the Profile page the island sometimes compliments the player. */
const COMPLIMENTS: Array<[string, string]> = [
  ['Looking sharp, {name}', 'That skin? Ten out of ten. No notes.'],
  ['Wow, {name}', 'Is this a player card or a magazine cover?'],
  ['Okay {name}', 'Who said you could look this good?'],
  ['Certified drip', 'A creeper would stop just to take a picture.'],
  ['Hold on', 'I need a second. This card is too pretty.'],
  ['{name}, legend status', 'Even the Ender Dragon would ask for an autograph.'],
  ['Fresh fit detected', 'The villagers are jealous. All of them.'],
  ['Careful, {name}', 'Looking this good should need a licence.'],
  ['Main character energy', 'Steve could never.'],
  ['Not to be dramatic', 'But this is the best card I have ever seen.'],
  ['Zoom in', 'Yep. Still flawless.'],
  ['Hey {name}', 'Your skin just made my sparkle twinkle.'],
  ['Breaking news', '{name} is officially too cool for this launcher.'],
  ['Wait, {name}?', 'I thought a pro player just walked in.'],
];
let lastCompliment = 0;
let lastComplimentText = '';
function compliment(): IslandEvent {
  const name = playerName() || 'you';
  const choices = COMPLIMENTS.filter(([, text]) => text !== lastComplimentText);
  const [title, text] = choices[Math.floor(Math.random() * choices.length)];
  lastComplimentText = text;
  lastCompliment = Date.now();
  return { kind: 'ai', title: title.replace('{name}', name), text: text.replace('{name}', name) };
}
/** Not often: about one visit in five, and not again within a few minutes. */
const complimentDue = (chance: number) => Date.now() - lastCompliment > 4 * 60_000 && Math.random() < chance;

/** Someone opened a page and stayed: the first time this session, now and then, the island says something about it. */
function onPageOpened() {
  const page = currentPage();
  if (page === 'profile' && complimentDue(.2)) {
    setTimeout(() => {
      if (currentPage() !== 'profile' || busy || asleep || queue.length || !looking() || isDoNotDisturb()) return;
      showIsland(compliment());
    }, 1600);
    return;
  }
  setTimeout(() => {
    if (currentPage() !== page || tipped.has(page) || busy || asleep || queue.length || !looking() || isDoNotDisturb()) return;
    if (Date.now() - lastSpoke < 45_000 || Math.random() > .55) return;
    const tip = pageTip();
    if (!tip) return;
    tipped.add(page);
    showIsland(tip);
  }, 6000);
}

async function speakUp() {
  if (busy || asleep || queue.length || !looking() || isDoNotDisturb()) return;
  if (Date.now() - lastSpoke < THOUGHT_EVERY) return;
  // Something about right now first (in random order); a tip when there is nothing.
  for (const thought of [...thoughts].sort(() => Math.random() - .5)) {
    try {
      const event = await thought();
      if (event) { showIsland(event); return; }
    } catch { /* That one has nothing to say. */ }
  }
  const page = Math.random() < .6 ? pageTip() : undefined;
  if (page) { showIsland(page); return; }
  const [title, text] = TIPS[Math.floor(Math.random() * TIPS.length)];
  showIsland({ kind: 'ai', title, text });
}

const pickOne = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];
/** When the launcher was last open on this computer, so the island knows if someone was away for a while. */
const SEEN_KEY = 'islandLastSeen';
const DAY = 86_400_000;

/** The hello when the launcher opens: about the time of day, the day of the week, or how long someone was away. */
function welcome(name: string | undefined, own: string, away: number | undefined): { title: string; text: string } {
  const who = name ? `, ${name}` : '';
  const me = own ? `It's ${own}. ` : '';
  if (away === undefined) return { title: `Welcome to ICECORE${who}`, text: `${me}I'm the little island up here. Click me any time for a tip.` };
  const days = Math.floor(away / DAY);
  if (days >= 30) return pickOne([
    { title: `Long time no see${who}!`, text: `${me}Over a month away. I kept your spot warm.` },
    { title: `${name ?? 'You'}? Is that really you?`, text: `${me}It's been ${days} days. I missed you.` },
    { title: 'Look who finally came back', text: `${me}${days} days! Your worlds have been waiting.` },
  ]);
  if (days >= 3) return pickOne([
    { title: `Long time no see${who}`, text: `${me}${days} days away. Let's get you back in the game.` },
    { title: `Welcome back${who}!`, text: `${me}It's been ${days} days. Anything new to build?` },
    { title: `There you are${who}`, text: `${me}I was starting to think you forgot about me.` },
    { title: `Hey, stranger`, text: `${me}${days} days without you. The creepers got bored.` },
  ]);
  const now = new Date();
  const hour = now.getHours();
  const day = now.getDay();
  const part = hour < 5 ? 'night' : hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
  const choices: Array<{ title: string; text: string }> = [
    { title: `Welcome back${who}`, text: `${me}Ready when you are.` },
    { title: `Good to see you${who}`, text: `${me}Your worlds missed you.` },
    { title: `Yo${who}!`, text: `${me}What are we playing today?` },
  ];
  if (part === 'night') choices.push(
    { title: `Still up${who}?`, text: `${me}One more game, then sleep. Deal?` },
    { title: 'Night owl mode', text: `${me}The phantoms are out. Be careful.` },
  );
  if (part === 'morning') choices.push(
    { title: `Rise and shine${who}`, text: `${me}Fresh day, fresh world.` },
    { title: `Morning${who}!`, text: `${me}Coffee first, then diamonds.` },
  );
  if (part === 'afternoon') choices.push(
    { title: `Afternoon${who}`, text: `${me}Perfect time for a quick build.` },
  );
  if (part === 'evening') choices.push(
    { title: `Evening vibes${who}`, text: `${me}Cozy gaming time.` },
    { title: `Evening${who}`, text: `${me}The sun is setting. Torches ready?` },
  );
  if (day === 5) choices.push({ title: `Happy Friday${who}!`, text: `${me}The weekend starts now.` });
  if (day === 0 || day === 6) choices.push({ title: `Weekend${who}!`, text: `${me}No school, no work, just blocks.` });
  if (day === 1) choices.push({ title: `Monday again${who}`, text: `${me}A little Minecraft makes it better.` });
  return pickOne(choices);
}

/** Things on a page that can scroll up under the island; while one covers it, the island sleeps. */
const COVERS = '.settings-tabs, [data-covers-island]';
function checkCovered() {
  // Where the island rests (offset sizes leave out the hide animation, so this does not flicker).
  const width = 118 + 16;
  const left = window.innerWidth / 2 - width / 2;
  const top = island.offsetTop - 6;
  const bottom = island.offsetTop + 30 + 6;
  // On the Settings page it is awake at the top and falls asleep once the tabs reach it while scrolling down; it stays
  // asleep further down (the tabs scroll on past it, and waking up in between looked broken).
  let covered = false;
  if (currentPage() === 'settings') {
    const tabs = document.querySelector<HTMLElement>('.settings-tabs');
    const box = tabs?.getBoundingClientRect();
    covered = Boolean(box && box.height && box.top < bottom);
  }
  if (!covered) for (const element of document.querySelectorAll<HTMLElement>(COVERS)) {
    if (!element.offsetParent && getComputedStyle(element).position !== 'fixed') continue;
    const box = element.getBoundingClientRect();
    if (!box.width || !box.height) continue;
    if (box.left < left + width && box.right > left && box.top < bottom && box.bottom > top) { covered = true; break; }
  }
  if (covered === asleep) return;
  asleep = covered;
  island.classList.toggle('asleep', covered);
  // An open message folds away (it would cover the page); the next ones wait until it wakes.
  if (covered) { hovered = false; skip?.(); }
}

export function startIsland(name?: () => string | undefined) {
  if (name) playerName = name;
  island.className = 'island';
  island.setAttribute('role', 'status');
  island.setAttribute('aria-live', 'polite');
  content.className = 'island-content show';
  idleOrb.className = 'island-idle';
  idleOrb.append(orb('island-spark small'), make('span', 'island-idle-line'));
  // The colours of the sparkles, shared by every one of them.
  const paint = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  paint.setAttribute('width', '0');
  paint.setAttribute('height', '0');
  paint.setAttribute('aria-hidden', 'true');
  paint.style.position = 'absolute';
  paint.innerHTML = '<defs><linearGradient id="island-spark-fill" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" style="stop-color: color-mix(in srgb, var(--island-light, var(--accent-light)) 55%, #e6dcff)"/><stop offset="1" style="stop-color: color-mix(in srgb, var(--island-deep, var(--accent)) 70%, #b9a6ff)"/></linearGradient></defs>';
  document.body.append(paint);
  content.append(idleOrb);
  island.append(content);
  island.addEventListener('mouseenter', () => { hovered = true; if (!island.classList.contains('busy') && document.hasFocus()) playIslandHover(); });
  island.addEventListener('mouseleave', () => { hovered = false; });
  // A chime every time it is clicked.
  island.addEventListener('pointerdown', (event) => { if (event.button === 0) playIslandChime(); });
  // Clicking the resting island asks it for something.
  // Clicking it brings a tip about the page that is open.
  island.addEventListener('click', (event) => {
    if (island.classList.contains('busy')) {
      // Clicked while it talks: that message is done, and its chirping stops with it. (A message with its own
      // action or buttons does that instead.)
      if (island.onclick || (event.target instanceof Element && event.target.closest('button'))) return;
      hovered = false;
      skip?.();
      return;
    }
    lastActive = Date.now();
    if (islandHooks.click()) return;
    // On the Profile page, now and then a compliment instead of a tip.
    const tip = currentPage() === 'profile' && complimentDue(.3) ? compliment() : pageTip();
    if (tip) { lastSpoke = Date.now(); showIsland(tip); } else { lastSpoke = 0; void speakUp(); }
  });
  document.addEventListener('click', (event) => { if (event.target instanceof Element && event.target.closest('[data-page]')) setTimeout(onPageOpened, 50); });
  document.body.append(island);
  // Settings: the island's name.
  const nameInput = document.getElementById('islandNameInput') as HTMLInputElement | null;
  if (nameInput) {
    nameInput.value = islandName();
    nameInput.addEventListener('input', () => {
      const value = nameInput.value.replace(/[\u0000-\u001f]/g, '').slice(0, 16);
      try { if (value.trim()) localStorage.setItem(NAME_KEY, value.trim()); else localStorage.removeItem(NAME_KEY); } catch { /* Not saved. */ }
    });
    nameInput.addEventListener('change', () => {
      const own = islandName();
      if (own) showIsland({ kind: 'info', title: `Hi, I'm ${own}`, text: 'Nice name. I like it.' });
    });
  }
  // Falls asleep under the Settings tabs and the like, and wakes when they move away.
  let checking = false;
  const check = () => { if (checking) return; checking = true; requestAnimationFrame(() => { checking = false; checkCovered(); }); };
  window.addEventListener('scroll', check, { capture: true, passive: true });
  window.addEventListener('resize', check);
  document.addEventListener('click', () => setTimeout(check, 350));
  setInterval(check, 500);
  for (const kind of ['pointerdown', 'keydown', 'mousemove', 'wheel'] as const) window.addEventListener(kind, () => { lastActive = Date.now(); }, { passive: true });
  // Hello once the launcher is open, then a thought every few minutes.
  // How long since the launcher was last open, then keep that time fresh while it is open.
  let away: number | undefined;
  try {
    const seen = Number(localStorage.getItem(SEEN_KEY));
    // Nothing saved yet (the first open after this update): just a normal hello.
    away = seen > 0 ? Math.max(0, Date.now() - seen) : 0;
  } catch { /* Unknown: treated as the first time. */ }
  const markSeen = () => { try { localStorage.setItem(SEEN_KEY, String(Date.now())); } catch { /* Not saved. */ } };
  markSeen();
  setInterval(markSeen, 60_000);
  setTimeout(async () => {
    if (await window.launcher.islandAwayNow().catch(() => false)) setAway(true);
    // The island already lives in the game (the launcher was opened again during the game): it does not say hello twice.
    if (isDoNotDisturb() || islandAway()) return;
    // First the usual hello, always the same…
    const own = islandName();
    const hour = new Date().getHours();
    // The first words change too: a few ways to say hello for each part of the day.
    const hellos = hour < 5 ? ['Still up', 'Hey, night owl', 'Late night gaming', 'Psst'] : hour < 12 ? ['Good morning', 'Morning', 'Hey there', 'Rise and shine', 'Hello'] : hour < 18 ? ['Good afternoon', 'Hey', 'Hi there', 'Hello', 'Welcome back', 'Yo'] : ['Good evening', 'Evening', 'Hey there', 'Welcome back', 'Hi'];
    const part = pickOne(hellos);
    const player = name?.();
    showIsland({ kind: 'ai', title: `${part}${player ? `, ${player}` : ''}`, text: own ? `It's ${own}. I will let you know when something happens.` : 'I will let you know when something happens.' });
    // …then, after someone was away for days, "long time no see"; otherwise now and then one more fun line.
    const long = away !== undefined && away >= 3 * DAY;
    if (long || Math.random() < .4) {
      const extra = welcome(player, '', away);
      showIsland({ kind: 'ai', title: extra.title, text: extra.text });
    }
  }, 2200);
  setInterval(() => void speakUp(), 30_000);
  sendLook();
  setInterval(sendLook, 2000);
  window.launcher.onIslandAway(setAway);
}
