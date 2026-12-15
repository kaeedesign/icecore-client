// The island's character: every island is a little different (its catchphrases, whether it can sulk), it gets to know
// the player (a friendship that grows, in a style the player picks), remembers what they like, learns a few of their
// own words, has eyes now and then, dresses up for the season, gets bored, talks to itself, has a voice, and grows up
// with the hours played. Everything is kept on this computer only, and every part can be changed in Settings.
import { islandAsleep, islandBusy, islandHooks, islandLooking, islandNode, islandOwnName, islandPage, setIslandProgress, showIsland, type IslandEvent } from './island';
import { backdropFor, setBackdrop, type Backdrop } from './holiday-fx';
import { isDoNotDisturb } from './friends';
import { playIslandChatter, playIslandVoice, type VoiceTimbre } from './island-sound';
import { chooseMic, chosenMic, micLevel, microphones } from './mic';
import { islandAction } from './island-actions';
import { LANGUAGE_NAMES, languageOf, rememberLanguage, type Language } from './island-language';
import { BRAIN_SIZE, HEARING_LANGUAGES, brainReady, brainRoom, brainThink, deleteBrain, downloadBrain, hearingLanguage, restBrain, setHearingLanguage } from './island-brain';

const KEY = 'islandSoul';
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export type Style = 'auto' | 'buddy' | 'rival' | 'mentor' | 'sidekick' | 'coach';
type Eyes = 'sometimes' | 'always' | 'never';
type Outfit = 'seasonal' | 'none' | 'santa' | 'pumpkin' | 'party' | 'shades' | 'crown' | 'flower';
type Evolution = 'auto' | 'off' | 'spark' | 'glow' | 'prism' | 'nova';
type Colour = 'auto' | 'ice' | 'rose' | 'mint' | 'gold' | 'violet';

type Soul = {
  seed: number;
  born: number;
  points: number;
  /** Points from clicks today, so clicking a lot does not buy a friendship. */
  clickDay: string;
  clicksToday: number;
  lastClick: number;
  style: Style;
  eyes: Eyes;
  outfit: Outfit;
  voice: 'off' | VoiceTimbre;
  evolution: Evolution;
  colour: Colour;
  learn: boolean;
  pulse: boolean;
  quietInGame: boolean;
  /** Read talk answers out loud. */
  speak: boolean;
  words: { frustrated: Record<string, number>; happy: Record<string, number> };
  launches: Record<string, number>;
  pages: Record<string, number>;
  skins: Record<string, number>;
  eggs: string[];
  lastLevel: number;
  /** When the game was last started, crashed, and the launcher last open (for the island's mood). */
  lastPlay: number;
  lastCrash: number;
  /** Holiday effects behind the launcher (snow, fireworks, lanterns…): by the date, one always, or never. */
  weather: 'seasonal' | Backdrop | 'off';
  lastSeen: number;
};

const fresh = (): Soul => ({
  seed: Math.floor(Math.random() * 2 ** 31),
  born: Date.now(),
  points: 0,
  clickDay: '',
  clicksToday: 0,
  lastClick: Date.now(),
  style: 'auto',
  eyes: 'sometimes',
  outfit: 'seasonal',
  voice: 'off',
  evolution: 'auto',
  colour: 'auto',
  learn: true,
  pulse: true,
  quietInGame: true,
  speak: true,
  words: { frustrated: {}, happy: {} },
  launches: {},
  pages: {},
  skins: {},
  eggs: [],
  lastLevel: 0,
  lastPlay: 0,
  lastCrash: 0,
  weather: 'seasonal',
  lastSeen: 0,
});

let soul: Soul = load();
function load(): Soul {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Soul> | null;
    if (saved && typeof saved.seed === 'number') return { ...fresh(), ...saved, words: { frustrated: {}, happy: {}, ...saved.words } };
  } catch { /* A new one. */ }
  const made = fresh();
  try { localStorage.setItem(KEY, JSON.stringify(made)); } catch { /* Not saved. */ }
  return made;
}
let saveTimer: ReturnType<typeof setTimeout> | undefined;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(soul)); } catch { /* Not saved. */ } }, 300);
}

/** Random numbers fixed by the island's seed: the same island always has the same traits. */
function trait(salt: number) {
  let value = (soul.seed ^ (salt * 2654435761)) >>> 0;
  value = Math.imul(value ^ (value >>> 15), 2246822507) >>> 0;
  value = Math.imul(value ^ (value >>> 13), 3266489909) >>> 0;
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
}
/** Only some islands can sulk (about one in six). */
const canSulk = () => trait(7) < .17;
const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];

// ---- Catchphrases: each island has two of its own, used now and then. -------------------------------------------
const CATCHPHRASES = [
  'Blocks and vibes.', 'Stay frosty.', 'Mine on, friend.', 'Sparkle mode: on.', 'Easy peasy, lemon squeezy.',
  'Diamonds or bust.', 'Keep it cozy.', 'Another day, another block.', 'No creepers were harmed.', 'Trust the process.',
  'Big brain time.', 'Pixel perfect.', 'Let\'s gooo.', 'Chill and build.', 'Respawn, retry, rejoice.',
];
const catchphrases = () => [CATCHPHRASES[Math.floor(trait(1) * CATCHPHRASES.length)], CATCHPHRASES[Math.floor(trait(2) * CATCHPHRASES.length)]];

// ---- Friendship ------------------------------------------------------------------------------------------------
const LEVELS: Array<[number, string]> = [[0, 'Stranger'], [15, 'Acquaintance'], [50, 'Friend'], [120, 'Good friend'], [300, 'Best buddy'], [700, 'Legendary duo']];
export const friendshipLevel = () => LEVELS.reduce((level, [need], index) => soul.points >= need ? index : level, 0);
const STYLE_NAMES: Record<Exclude<Style, 'auto'>, string> = { buddy: 'Buddy', rival: 'Friendly rival', mentor: 'Mentor', sidekick: 'Sidekick', coach: 'Coach' };
/** The style it talks in: the player's choice, or one that fits how they play. */
function style(): Exclude<Style, 'auto'> {
  if (soul.style !== 'auto') return soul.style;
  const launches = Object.values(soul.launches).reduce((sum, count) => sum + count, 0);
  if (launches < 5) return 'mentor';
  if (soul.points > 120 && trait(3) < .3) return 'rival';
  if (trait(4) < .25) return 'coach';
  return 'buddy';
}
/** What each style says at some moments; {name} is the player, {word} a word the island learned. */
const LINES: Record<Exclude<Style, 'auto'>, Record<'levelUp' | 'crash' | 'session' | 'hello', string[]>> = {
  buddy: {
    levelUp: ['We\'re {level} now. I\'m honestly so happy about that.', 'Look at us, {level}! Best team in the launcher.'],
    crash: ['That crash wasn\'t your fault. Let\'s fix it together.', 'Oof. Deep breath, we\'ve got this.'],
    session: ['That was a good session. Proud of you.', 'Fun one! Same time tomorrow?'],
    hello: ['Missed you, {name}.', 'My favourite player is here.'],
  },
  rival: {
    levelUp: ['{level}, huh? Don\'t get comfortable, I\'m still better at this.', 'Fine. We\'re {level}. But I\'m keeping score.'],
    crash: ['Crashed? Bet I could\'ve run that.', 'Ha! Even your game is scared of me.'],
    session: ['Not bad. Not as good as me, but not bad.', 'You played well. I\'ll allow it.'],
    hello: ['Oh, it\'s you again, {name}. Ready to lose?', 'Took you long enough.'],
  },
  mentor: {
    levelUp: ['We\'re {level} now. You\'re learning fast.', '{level}! Every master was once a beginner.'],
    crash: ['A crash is just a lesson. Look at what changed last.', 'Stay calm. Crashes happen to the best of us.'],
    session: ['Good practice today. Small steps every day.', 'You got better today. I noticed.'],
    hello: ['Welcome, student {name}.', 'Ready to learn something new today?'],
  },
  sidekick: {
    levelUp: ['{level}! Your trusty sidekick reporting for duty!', 'Sidekick level up: {level}! Where are we going next?'],
    crash: ['Boss, the game went down! I\'ll hold the fort.', 'Don\'t worry boss, I saw nothing.'],
    session: ['What an adventure, boss!', 'Another quest done. Your sidekick salutes you.'],
    hello: ['Boss {name} is back! Awaiting orders.', 'Sidekick ready!'],
  },
  coach: {
    levelUp: ['{level}! That\'s what consistency gets you.', 'Level up: {level}. Keep that energy.'],
    crash: ['Shake it off. Reset, refocus, relaunch.', 'Setback, not a stop. Let\'s go again.'],
    session: ['Strong session. Hydrate, then we go again.', 'That\'s the work. Respect.'],
    hello: ['Coach is in. Let\'s get a win today, {name}.', 'Warm-up done? Let\'s play.'],
  },
};
let playerName: () => string | undefined = () => undefined;
function fill(text: string, mood?: 'frustrated' | 'happy') {
  const word = mood ? learnedWord(mood) : undefined;
  return text.replace('{name}', playerName() || 'friend').replace('{level}', LEVELS[friendshipLevel()][1]).replace('{word}', word ?? '');
}
function addPoints(amount: number) {
  soul.points += amount;
  const level = friendshipLevel();
  if (level > soul.lastLevel) {
    soul.lastLevel = level;
    say({ kind: 'ai', title: `Friendship: ${LEVELS[level][1]}`, text: fill(pick(LINES[style()].levelUp), 'happy') });
  }
  save();
}

// ---- Words it learns -------------------------------------------------------------------------------------------
const FRUSTRATED = /(irytuj|wkurz|denerw|annoying|\bugh+\b|\bargh+\b|\bdamn\b|kurde|kurcze|\bbruh\b|\bwtf\b|znowu|\bagain\b|\bhate\b|nienawidz|frustr|crash|nie dzia[łl]a|doesn'?t work|broken|zepsu|!!)/i;
const HAPPY = /(super|\bnice\b|\bgreat\b|\blove\b|kocham|\bez\b|\bgg\b|\blol\b|\bxd+\b|haha|\byay\b|fajn|[śs]wietn|awesome|\bcool\b|\bwow\b|\bpog\b|ekstra|sztos)/i;
/** Ordinary words in Polish and English, never learned (and the mood words themselves). */
const COMMON = new Set(('the and but for you are was this that with have not what when just like its it\'s can will they them then than there here from your about into out get got one all any too very really dont don\'t im i\'m why how who yes yeah okay ok '
  + 'ale jest to nie tak jak już juz czy się sie mnie mam masz ten ta te tej tego jego jej był byl była byla było bylo będzie bedzie może moze tylko jeszcze bardzo teraz potem znowu tutaj tam gdzie kiedy dlaczego czemu który ktory która ktora które ktore jestem jesteś jestes '
  + 'dla przez przy pod nad bez albo lub oraz więc wiec żeby zeby bo ani aby co coś cos nic nikt każdy kazdy mój moj moja twoj twój nasz wasz ich ona ono oni one ja ty my wy mi ci go jej im nam wam ze na do od po za we w z a i o u '
  + 'irytujace irytujące annoying crash again hate broken super nice great love cool wow awesome haha').split(' '));
/** Never learned and never said, whatever is typed. */
const NEVER = /(kurw|jeb|pierd|chuj|huj|pizd|cip|fuck|shit|bitch|cunt|nigg|fag|retard|pedał|pedal|cwel|szmat|dziwk|whore|slut|kys)/i;
export function learnFrom(text: string) {
  if (!soul.learn || text.length > 400) return;
  const mood = FRUSTRATED.test(text) ? 'frustrated' : HAPPY.test(text) ? 'happy' : undefined;
  if (!mood) return;
  const words = text.toLowerCase().match(/[\p{L}']{3,14}/gu) ?? [];
  for (const word of new Set(words)) {
    if (COMMON.has(word) || NEVER.test(word) || FRUSTRATED.test(word) || HAPPY.test(word)) continue;
    const list = soul.words[mood];
    list[word] = (list[word] ?? 0) + 1;
    // Only the 30 most used are kept.
    const entries = Object.entries(list);
    if (entries.length > 30) delete list[entries.sort((a, b) => a[1] - b[1])[0][0]];
  }
  save();
}
/** A word the player used at least twice in that mood, now and then (not every time). */
function learnedWord(mood: 'frustrated' | 'happy') {
  const known = Object.entries(soul.words[mood]).filter(([, count]) => count >= 2).map(([word]) => word);
  return known.length ? pick(known) : undefined;
}
export const learnedWords = () => ({
  frustrated: Object.entries(soul.words.frustrated).filter(([, count]) => count >= 2).map(([word]) => word),
  happy: Object.entries(soul.words.happy).filter(([, count]) => count >= 2).map(([word]) => word),
});

// ---- Saying things ---------------------------------------------------------------------------------------------
function say(event: IslandEvent) {
  if (isDoNotDisturb() && event.kind !== 'info') return;
  showIsland(event);
}
/** Colours what the island says by itself: a catchphrase now and then, a learned word when something went wrong. */
function flavour(event: IslandEvent): IslandEvent {
  if (event.kind !== 'ai' || event.face) return event;
  if (Math.random() < .08 && event.text && !event.text.endsWith('?')) return { ...event, text: `${event.text} ${pick(catchphrases())}` };
  return event;
}

// ---- Remembering what the player likes ---------------------------------------------------------------------------
const top = (counts: Record<string, number>) => Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
const PAGE_NAMES: Record<string, string> = { play: 'Play', instances: 'Instances', mods: 'Mods', versions: 'Versions', skins: 'Skins', gallery: 'Gallery', servers: 'Servers', community: 'Community', profile: 'Profile', settings: 'Settings', shop: 'Shop' };
function memoryThought(): IslandEvent | undefined {
  const name = playerName();
  const favourite = top(soul.launches);
  const page = top(soul.pages);
  const skin = top(soul.skins);
  const ideas: IslandEvent[] = [];
  if (favourite && favourite[1] >= 3) ideas.push({ kind: 'ai', title: `${favourite[0]} again?`, text: `You've started it ${favourite[1]} times. I know what you like${name ? `, ${name}` : ''}.` });
  if (page && page[1] >= 10 && PAGE_NAMES[page[0]]) ideas.push({ kind: 'ai', title: 'I noticed something', text: `${PAGE_NAMES[page[0]]} is your favourite page. ${page[1]} visits!` });
  if (skin && skin[1] >= 2) ideas.push({ kind: 'ai', title: 'Your signature look', text: `"${skin[0]}" is the skin you wear the most. Iconic.` });
  return ideas.length ? pick(ideas) : undefined;
}

// ---- Talking to itself, being bored, sulking -------------------------------------------------------------------
const SELF_TALK = [
  'I wonder if this mod will load…', 'Hmm, should I learn redstone?', 'Note to self: creepers are not huggable.',
  'Did I leave the furnace on?', 'One day I will see the End. One day.', 'I counted the pixels again. Still a lot.',
  'Is a sparkle a kind of block? Asking for me.', 'If I had arms, I would build a castle.', 'Shh… I think a chicken is watching.',
  'Ten points for that click earlier. Just saying.', 'I tried mining once. Did not go well.', 'What if the moon is just a big glowstone?',
];
let lastSelfTalk = Date.now();
function selfTalk(): IslandEvent | undefined {
  if (Date.now() - lastSelfTalk < 20 * MINUTE || Math.random() > .35) return undefined;
  lastSelfTalk = Date.now();
  return { kind: 'ai', title: pick(['*mumbles*', '*thinking out loud*', '*to itself*']), text: pick(SELF_TALK) };
}

let lastMove = Date.now();
let bored: 'no' | 'yawn' | 'sleep' = 'no';
function setBored(next: typeof bored) {
  if (next === bored) return;
  const node = islandNode();
  const was = bored;
  bored = next;
  node.classList.toggle('soul-yawn', next === 'yawn');
  node.classList.toggle('soul-sleep', next === 'sleep');
  // Waking up: a little stretch.
  if (next === 'no' && was !== 'no') {
    node.classList.add('soul-stretch');
    setTimeout(() => node.classList.remove('soul-stretch'), 900);
  }
}

let sulking = false;
let sulkedThisRun = false;
function startSulk() {
  sulking = true;
  sulkedThisRun = true;
  islandNode().classList.add('soul-sulk');
}
function endSulk() {
  sulking = false;
  islandNode().classList.remove('soul-sulk');
  say({ kind: 'ai', title: pick(['Oh! There you are.', 'Finally!', 'Hmph… okay, I forgive you.']), text: pick(['I wasn\'t sulking. My sparkle was just resting.', 'I thought you forgot about me.', 'Fine. Hi. I missed you.']) });
}

// ---- Eyes: cat eyes, a glowing iris with a slit pupil, calm and still ----------------------------------------------
let eyesOn = false;
const eyes = document.createElement('span');
eyes.className = 'soul-eyes';
eyes.setAttribute('aria-hidden', 'true');
eyes.innerHTML = '<i><b></b></i><i><b></b></i>';
function showEyes(on: boolean, now = false) {
  // A message is about to show: the eyes go at once, so they never sit on top of its first letters.
  if (now && !on) {
    eyesOn = false;
    eyes.remove();
    eyes.classList.remove('leaving', 'blink', 'nod');
    islandNode().classList.remove('soul-eyed');
    return;
  }
  if (on === eyesOn) return;
  eyesOn = on;
  const idle = islandNode().querySelector('.island-idle');
  if (on) {
    eyes.classList.remove('leaving', 'blink');
    // Appending again would restart the pop-in and make them jump.
    if (idle && eyes.parentElement !== idle) idle.append(eyes);
    islandNode().classList.add('soul-eyed');
    return;
  }
  // They close softly first; the line under them comes back only once they are gone.
  eyes.classList.add('leaving');
  setTimeout(() => {
    if (eyesOn) return;
    eyes.remove();
    eyes.classList.remove('leaving');
    islandNode().classList.remove('soul-eyed');
  }, 260);
}
function blink() {
  if (!eyesOn) return;
  eyes.classList.add('blink');
  setTimeout(() => eyes.classList.remove('blink'), 140);
}


// ---- The music: a cat that gets into it ---------------------
/** Music is playing: eyes half closed, swaying and nodding to the beat. */
let vibing = false;
function setVibing(on: boolean) {
  if (on === vibing) return;
  vibing = on;
  islandNode().classList.toggle('soul-vibing', on);
}
let lastBeat = 0;
function beat() {
  const now = Date.now();
  if (!vibing || !eyesOn || now - lastBeat < 260) return;
  lastBeat = now;
  eyes.classList.remove('nod');
  void eyes.offsetWidth;
  eyes.classList.add('nod');
}

// ---- Looks: outfit, colour, evolution --------------------------------------------------------------------------
const hat = document.createElement('span');
hat.className = 'soul-outfit';
hat.setAttribute('aria-hidden', 'true');
/** Pixel-art hats drawn with boxes (8 by 8 grid, a palette letter per pixel). */
const OUTFITS: Record<Exclude<Outfit, 'seasonal' | 'none'>, { rows: string[]; colours: Record<string, string>; label: string }> = {
  santa: { label: 'Santa hat', rows: ['......ww', '.....rrw', '....rrr.', '...rrrr.', '..rrrrr.', '.rrrrrr.', 'wwwwwwww', 'wwwwwwww'], colours: { r: '#e11d48', w: '#f8fafc' } },
  pumpkin: { label: 'Pumpkin', rows: ['...gg...', '..ogo...', '.oooooo.', 'oyoooyoo', 'oooooooo', 'oyyyyyoo', '.oooooo.', '........'], colours: { o: '#f97316', g: '#16a34a', y: '#fde047' } },
  party: { label: 'Party hat', rows: ['...y....', '...p....', '..pbp...', '..pyp...', '.pbpbp..', '.pypyp..', 'pbpbpbp.', '........'], colours: { p: '#ec4899', b: '#38bdf8', y: '#facc15' } },
  shades: { label: 'Sunglasses', rows: ['........', '........', '........', 'kkkkkkkk', 'kbbkkbbk', '.kkk.kk.', '........', '........'], colours: { k: '#0f172a', b: '#38bdf8' } },
  crown: { label: 'Crown', rows: ['........', 'y..y..y.', 'yy.yy.yy', 'yyyyyyyy', 'yryybyyy', 'yyyyyyyy', '........', '........'], colours: { y: '#facc15', r: '#e11d48', b: '#38bdf8' } },
  flower: { label: 'Flower', rows: ['........', '..pp....', '.pyyp...', '..pp....', '...g....', '...gg...', '...g....', '........'], colours: { p: '#f9a8d4', y: '#fde047', g: '#22c55e' } },
};
/** Which hat fits today: Christmas, Halloween, New Year, spring, summer, or the island's birthday. */
function seasonal(): Exclude<Outfit, 'seasonal'> {
  const now = new Date();
  const month = now.getMonth();
  const day = now.getDate();
  const born = new Date(soul.born);
  if (month === born.getMonth() && day === born.getDate() && now.getFullYear() > born.getFullYear()) return 'party';
  if ((month === 11 && day === 31) || (month === 0 && day === 1)) return 'party';
  // Christmas and Halloween are weather now (snow, pumpkins), not a hat.
  if (month === 11 || month === 9) return 'none';
  if (month === 3 || month === 4) return 'flower';
  if (month === 6 || month === 7) return 'shades';
  return 'none';
}
/** Hats beyond the season are unlocked by friendship. */
export const outfitUnlocked = (outfit: Outfit) => outfit === 'seasonal' || outfit === 'none' || friendshipLevel() >= ({ santa: 1, pumpkin: 1, party: 2, shades: 2, flower: 2, crown: 4 } as Record<string, number>)[outfit];
// ---- Holiday effects: behind the whole launcher now, not inside the island (holiday-fx.ts). ----------------------
const BACKDROPS: Backdrop[] = ['snow', 'pumpkins', 'fireworks', 'lunar', 'hearts', 'clovers', 'spring'];
function drawWeather() {
  const chosen = soul.weather;
  setBackdrop(chosen === 'off' ? undefined : chosen === 'seasonal' || !BACKDROPS.includes(chosen) ? backdropFor() : chosen);
}
// The date changes while the launcher stays open (New Year's Eve at midnight).
setInterval(() => { if (soul.weather === 'seasonal') drawWeather(); }, 10 * 60_000);
function drawOutfit() {
  drawWeather();
  const chosen = soul.outfit === 'seasonal' ? seasonal() : soul.outfit;
  if (chosen === 'none' || !outfitUnlocked(soul.outfit)) { hat.remove(); return; }
  const art = OUTFITS[chosen];
  hat.dataset.outfit = chosen;
  hat.title = art.label;
  hat.replaceChildren(...art.rows.flatMap((row) => [...row].map((cell) => {
    const pixel = document.createElement('i');
    if (cell !== '.') pixel.style.background = art.colours[cell];
    return pixel;
  })));
  if (!hat.isConnected) document.body.append(hat);
  placeOutfit();
}
function placeOutfit() {
  if (!hat.isConnected) return;
  const box = islandNode().getBoundingClientRect();
  const glasses = hat.dataset.outfit === 'shades';
  hat.style.left = `${box.left + (glasses ? 10 : 9)}px`;
  hat.style.top = `${box.top - (glasses ? 1 : 9)}px`;
  hat.classList.toggle('hidden', islandAsleep() || box.width === 0);
}

const STAGES: Array<{ id: Exclude<Evolution, 'auto' | 'off'>; hours: number; label: string }> = [
  { id: 'spark', hours: 0, label: 'Spark' },
  { id: 'glow', hours: 100, label: 'Glow (100 h)' },
  { id: 'prism', hours: 500, label: 'Prism (500 h)' },
  { id: 'nova', hours: 1000, label: 'Nova (1000 h)' },
];
let playHours: () => number = () => 0;
const reachedStage = () => STAGES.reduce((stage, entry) => playHours() >= entry.hours ? entry.id : stage, 'spark' as typeof STAGES[number]['id']);
const stageUnlocked = (id: string) => STAGES.some((entry) => entry.id === id && playHours() >= entry.hours);
const COLOURS: Record<Exclude<Colour, 'auto'>, [string, string]> = { ice: ['#7dd3fc', '#38bdf8'], rose: ['#f9a8d4', '#ec4899'], mint: ['#86efac', '#22c55e'], gold: ['#fde68a', '#f59e0b'], violet: ['#c4b5fd', '#8b5cf6'] };
function applyLooks() {
  const node = islandNode();
  const stage = soul.evolution === 'off' ? 'off' : soul.evolution === 'auto' ? reachedStage() : stageUnlocked(soul.evolution) ? soul.evolution : reachedStage();
  node.dataset.stage = stage;
  // On the page root: the sparkle's gradient lives outside the island.
  const root = document.documentElement.style;
  if (soul.colour === 'auto') {
    root.removeProperty('--island-light');
    root.removeProperty('--island-deep');
  } else {
    root.setProperty('--island-light', COLOURS[soul.colour][0]);
    root.setProperty('--island-deep', COLOURS[soul.colour][1]);
  }
  node.dataset.soulColour = soul.colour;
  drawOutfit();
}

// ---- Music pulse: the island breathes with what plays on the computer ---------------------------------------------
let pulseStop: (() => void) | undefined;
async function startPulse() {
  if (pulseStop || !soul.pulse) return;
  try {
    // The launcher hands over the computer's sound (no picture is kept); it never leaves this computer.
    // Electron's desktop capture: on Windows the audio part is what the speakers play. The picture is stopped at once.
    const desktop = { mandatory: { chromeMediaSource: 'desktop' } };
    const stream = await navigator.mediaDevices.getUserMedia({ audio: desktop, video: { mandatory: { chromeMediaSource: 'desktop', maxWidth: 2, maxHeight: 2, maxFrameRate: 1 } } } as unknown as MediaStreamConstraints);
    stream.getVideoTracks().forEach((track) => track.stop());
    if (!stream.getAudioTracks().length) return;
    const context = new AudioContext();
    const source = context.createMediaStreamSource(stream);
    const analyser = context.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = .7;
    source.connect(analyser);
    const bins = new Uint8Array(analyser.frequencyBinCount);
    let level = 0;
    let frame = 0;
    const node = islandNode();
    let nap: ReturnType<typeof setTimeout> | undefined;
    // How much music there has been lately (a slow average) and the last moment, to hear beats.
    let lately = 0;
    let before = 0;
    const tick = () => {
      // Behind the game it only checks twice a second whether the launcher is back, instead of every frame.
      if (document.hidden || !document.hasFocus()) {
        if (level) { level = 0; node.style.setProperty('--pulse', '0'); }
        lately = 0;
        setVibing(false);
        nap = setTimeout(() => { frame = requestAnimationFrame(tick); }, 500);
        return;
      }
      frame = requestAnimationFrame(tick);
      analyser.getByteFrequencyData(bins);
      // The low end (the beat) counts most.
      let sum = 0;
      for (let index = 1; index < 14; index++) sum += bins[index];
      const target = Math.max(0, sum / (13 * 255) - .18) / .82;
      level += (target - level) * (target > level ? .5 : .12);
      node.style.setProperty('--pulse', level.toFixed(3));
      // Music for a few seconds: it gets into it; quiet for a while: it stops.
      lately += (target - lately) * .012;
      if (lately > .1) setVibing(true);
      else if (lately < .035) setVibing(false);
      // A beat: the low end jumps up.
      if (target - before > .1 && target > .25) beat();
      before = target;
    };
    tick();
    pulseStop = () => {
      cancelAnimationFrame(frame);
      clearTimeout(nap);
      stream.getTracks().forEach((track) => track.stop());
      void context.close();
      node.style.setProperty('--pulse', '0');
      setVibing(false);
      pulseStop = undefined;
    };
  } catch { /* No sound to follow. */ }
}

// ---- Easter eggs -------------------------------------------------------------------------------------------------
const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
let konami = 0;
let typed = '';
let clickTimes: number[] = [];
let eggListener: ((egg: string) => void) | undefined;
function foundEgg(egg: string, event: IslandEvent, look?: string) {
  if (look) {
    const node = islandNode();
    node.classList.add(look);
    setTimeout(() => node.classList.remove(look), 8000);
  }
  say(event);
  if (!soul.eggs.includes(egg)) {
    soul.eggs.push(egg);
    save();
    eggListener?.(egg);
  }
}
/** Some words typed anywhere (outside text fields) wake an easter egg. */
const SECRET_WORDS: Record<string, () => void> = {
  creeper: () => foundEgg('creeper', { kind: 'ai', title: 'Sssss…', text: 'Just kidding. I would never explode on you.' }, 'soul-creeper'),
  herobrine: () => foundEgg('herobrine', { kind: 'ai', title: '…', text: 'We do not say that name here.' }, 'soul-herobrine'),
  diamonds: () => foundEgg('diamonds', { kind: 'ai', title: 'DIAMONDS!', text: 'Where?! Oh. You just typed it. Still exciting.' }, 'soul-diamond'),
  sparkle: () => foundEgg('sparkle', { kind: 'ai', title: 'You called?', text: 'That\'s me! The sparkliest island around.' }, 'soul-twinkle'),
};

// ---- Starting it all ---------------------------------------------------------------------------------------------
// ---- Talking: "<island name> anything" said out loud ----------------------------------------------------------------
type Reply = string | (() => string);
/** What it answers, by what was said; the first pattern that fits wins. Each style can answer in its own way. */
const TALK: Array<[RegExp, Partial<Record<Exclude<Style, 'auto'> | 'all', Reply[]>>]> = [
  [/^(hi|hello|hey|yo|sup|hiya|howdy|good (morning|afternoon|evening)|what'?s up|czesc|siema|hej)\b/, {
    all: ['Hey {name}!', 'Hi hi! What are we doing today?', 'Oh, hello there!'],
    rival: ['Oh. It\'s you. Hi, I guess.', 'Yo. Ready to lose?'],
    sidekick: ['Boss! Reporting for duty!'],
    coach: ['Hey! Ready to put in the work?'],
  }],
  [/how are you|how('?s| is) it going|how do you feel|you ok|are you okay/, {
    all: ['Sparkly, as always. And you?', 'Pretty good! Better now that you\'re here.', 'I\'m an island. Life is chill.'],
    rival: ['Better than you, obviously.'],
    mentor: ['Calm and focused. Thank you for asking.'],
  }],
  [/who are you|what are you|what('?s| is) your name|your name/, {
    all: [() => islandOwnName() ? 'I\'m ' + islandOwnName() + '. Your island. Nice to meet you, again.' : 'I\'m your island! You can give me a name in Settings.'],
  }],
  [/what time|the time\b|what hour/, { all: [() => 'It\'s ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + '.'] }],
  [/what day|what('?s| is) the date|today'?s date|which day/, { all: [() => 'Today is ' + new Date().toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' }) + '.'] }],
  [/how long|how much .*play|hours/, { all: [() => 'You\'ve played about ' + Math.round(playHours()) + ' hours with me. Not that I\'m counting. I am counting.'] }],
  [/are we friends|do you like me|our friendship|what are we/, { all: [() => 'We\'re ' + LEVELS[friendshipLevel()][1] + '. ' + (friendshipLevel() >= 3 ? 'Honestly one of the best duos around.' : 'Keep hanging out and we\'ll get closer.')] }],
  [/love you|i like you|you('?re| are) (the )?best|you('?re| are) (cool|great|awesome|amazing|nice)|good (island|job|bot)/, {
    all: ['Aww. You\'re my favourite player. Friends forever.', 'Stop it, I\'m going to sparkle too hard.', 'Right back at you, {name}!'],
    rival: ['I know. But thanks.', 'Obviously. You\'re… okay too.'],
    coach: ['Appreciate it. Now go get a win.'],
  }],
  [/(you('?re| are)|you) (stupid|dumb|bad|useless|annoying|boring|ugly)|shut up|i hate you|go away/, {
    all: ['Ouch. My sparkle just dimmed a little.', 'Rude! I\'m telling the creepers.', 'Fine. I\'ll be over here. Being an island.'],
    rival: ['Says the one who keeps crashing.', 'Is that the best you\'ve got?'],
    mentor: ['Bad day? That\'s okay. I\'m still here.'],
  }],
  [/thank|thanks|thx|dzieki/, { all: ['Anytime!', 'That\'s what islands are for.', 'You\'re welcome, {name}.'] }],
  [/joke|something funny|make me laugh/, { all: [
    'Why did the creeper cross the road? To get to the other ssssside.',
    'Why are Endermen bad at hide and seek? They keep teleporting into view.',
    'I tried to catch fog once. I mist.',
    'What\'s a skeleton\'s favourite instrument? The trom-BONE.',
  ] }],
  [/bored|nothing to do|what should (i|we) do|any ideas|idea/, {
    all: ['Build something tiny but perfect. A well. A bench. A fancy mailbox.', 'Try a modpack you\'ve never played.', 'Speedrun to diamonds. I\'ll time you.', 'Invite a friend and go on a cave trip.'],
    coach: ['Set a goal: one new build before the sun sets in-game. Go.'],
  }],
  [/(i'?m|i am|feel(ing)?) (sad|tired|down|bad|upset|lonely|stressed)/, {
    all: ['Hey. I\'m here. Want to just chill and build something calm?', 'Sending you island hugs. The non-weird kind.', 'Take a break, drink some water. I\'ll wait.'],
    coach: ['Rest is part of training. Take it easy today.'],
  }],
  [/(i won|i did it|we won|gg|victory|i beat|i killed the|got (the )?diamonds?)/, {
    all: ['LET\'S GOOO!', 'I knew you could do it!', 'Legendary. Screenshot or it didn\'t happen.'],
    rival: ['Lucky. …Okay fine, that was impressive.'],
    coach: ['That\'s the result of the work. Proud of you.'],
  }],
  [/good ?night|bye|see you|i'?m (going|leaving)|gotta go|sleep/, {
    all: ['See you later, {name}!', 'Bye! I\'ll keep the launcher warm.', 'Sleep well. Dream in blocks.'],
    rival: ['Running away? Fine. Next time.'],
  }],
  [/weather|rain|sunny|cold|hot outside/, { all: ['On the island it\'s always sunny. With a chance of sparkles.', 'Perfect weather for mining. Every weather is.'] }],
  [/favou?rite (block|mob|colou?r|food|biome|game|thing)/, { all: [() => {
    const blocks = ['glowstone', 'packed ice', 'amethyst', 'moss', 'copper', 'cherry planks'];
    const mobs = ['axolotl', 'allay', 'fox', 'bee', 'frog', 'sniffer'];
    return 'My favourite? ' + (Math.random() < .5 ? blocks[Math.floor(trait(21) * blocks.length)] : 'the ' + mobs[Math.floor(trait(22) * mobs.length)]) + '. Don\'t judge.';
  }] }],
  [/sing|song|music/, { all: ['La la laaa… okay, I\'ll stick to sparkling.', 'I only know one song and it\'s the cave noise.'] }],
  [/^(is|are|can|could|will|would|should|do|does|did|am|was|were)\b|\?$/, {
    all: ['Yes. Definitely.', 'Hmm… I\'d say no.', 'Ask me again after a game.', 'My sparkle says yes.', 'Probably! Don\'t quote me.', 'No idea, but I believe in you.'],
    mentor: ['What do you think? Trust your gut.'],
    rival: ['Obviously. Next question.'],
  }],
];
/** An answer that says it does not know. */
const UNSURE = /\b(i don'?t know|i'?m not sure|no idea|not sure|dunno|no clue)\b|nie wiem|nie mam poj[eę]cia|nie jestem pew/i;
const TALK_FALLBACK: Partial<Record<Exclude<Style, 'auto'> | 'all', Reply[]>> = {
  all: ['Hmm, tell me more.', 'Interesting. I\'m just an island, but I\'m listening.', 'I heard you! I don\'t fully get it, but I like it.', 'Huh. I\'ll think about that.'],
  rival: ['Whatever you say.', 'Sure, sure.'],
  sidekick: ['Noted, boss!'],
  mentor: ['Wise words. Maybe.'],
  coach: ['Less talking, more playing!'],
};
/** The island answers something said to it by name. Talking a little makes the friendship grow a little. */
export async function talkToIsland(said: string, heardIn?: string) {
  // The language it was said in: as Whisper heard it, or from the words. It answers in the same one.
  const language = heardIn && heardIn in LANGUAGE_NAMES ? heardIn as Language : languageOf(said);
  rememberLanguage(language);
  const polish = language === 'pl';
  const text = said.toLowerCase().replace(/[.,!]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!text) { say({ kind: 'ai', title: pick(['Yes?', 'Hm?', 'I\'m here!', 'You called?']), text: pick(['What\'s up, ' + (playerName() || 'friend') + '?', 'Listening.']) }); return; }
  if (soul.learn) learnFrom(said);
  const short = said.length > 60 ? said.slice(0, 57) + '…' : said;
  // How it feels: its real mood, not a made-up one.
  if (/how are you|how do you feel|how('re| are) you feeling|what'?s your mood|jak si[ęe] (masz|czujesz)|co u ciebie|jak leci|jaki masz (humor|nastr[óo]j)/i.test(said)) {
    const line = moodLine(polish);
    showIsland({ kind: 'ai', title: '"' + short + '"', text: line, asked: true });
    speakAnswer(line);
    return;
  }
  // Something the launcher can do ("take me to skins", "fix that mod"): done at once, no AI needed.
  const done = await islandAction(said, polish, (text) => showIsland({ kind: 'ai', title: '"' + short + '"', text, asked: true, duration: 30_000 })).catch(() => undefined);
  if (done) {
    showIsland({ kind: 'ai', title: '"' + short + '"', text: done, asked: true, duration: Math.max(4000, Math.min(20_000, done.length * 70)) });
    speakAnswer(done);
    return;
  }
  // A real answer from the island's AI (free, on the ICECORE server) when signed in; otherwise it answers by itself.
  const raw = await thinkAbout(said, language);
  const thought = raw ? inCharacter(raw, said, language) : undefined;
  if (thought) {
    remember(said, thought);
    showIsland({ kind: 'ai', title: '"' + short + '"', text: thought, asked: true, duration: Math.max(5600, thought.length * 70), ...(UNSURE.test(thought) ? { cat: 'puzzled' as const } : {}) });
    speakAnswer(thought);
    if (Date.now() - lastTalk > 60_000) { lastTalk = Date.now(); addPoints(1); }
    return;
  }
  const found = TALK.find(([pattern]) => pattern.test(text))?.[1] ?? TALK_FALLBACK;
  const mine = found[style()];
  const options = mine && Math.random() < .6 ? mine : found.all ?? mine ?? TALK_FALLBACK.all!;
  const chosen = pick(options);
  let answer = fill(typeof chosen === 'function' ? chosen() : chosen, FRUSTRATED.test(said) ? 'frustrated' : HAPPY.test(said) ? 'happy' : undefined);
  // Now and then a word it picked up from the player, when the mood fits.
  const mood = FRUSTRATED.test(said) ? learnedWord('frustrated') : HAPPY.test(said) ? learnedWord('happy') : undefined;
  if (mood && Math.random() < .4) answer = mood[0].toUpperCase() + mood.slice(1) + '! ' + answer;
  // Nothing it knows about: the anime "no idea" face.
  showIsland({ kind: 'ai', title: '"' + short + '"', text: answer, asked: true, ...(found === TALK_FALLBACK || UNSURE.test(answer) ? { cat: 'puzzled' as const } : {}) });
  speakAnswer(answer);
  if (Date.now() - lastTalk > 60_000) { lastTalk = Date.now(); addPoints(1); }
}
let lastTalk = 0;
/** The last few things said, so it can follow a conversation (forgotten after ten quiet minutes). */
let lastSpoken = 0;
let downloading = false;
let repaintBrain: () => void = () => undefined;
/** Asks once before downloading anything. */
function offerBrain() {
  showIsland({
    kind: 'ai', asked: true, duration: 20_000, title: 'Want me to get smarter?',
    text: 'I can download my free AI brain (' + BRAIN_SIZE + ', once). It runs only on your PC and only while we talk.',
    buttons: [{ label: 'Download', main: true, run: () => void getBrain() }, { label: 'Not now', run: () => undefined }],
  });
}
async function getBrain() {
  if (downloading) return;
  downloading = true;
  repaintBrain();
  setIslandProgress('AI brain 0%', 0);
  try {
    await downloadBrain((fraction) => setIslandProgress('AI brain ' + Math.round(fraction * 100) + '%', fraction));
    showIsland({ kind: 'ai', asked: true, title: 'My brain is ready!', text: 'Say "hey ' + (islandOwnName() || 'ICECORE') + '" and ask me anything.' });
  } catch {
    showIsland({ kind: 'info', title: 'Download stopped', text: 'The AI brain could not be downloaded. Try again in Settings > Island.' });
  } finally {
    downloading = false;
    setIslandProgress(undefined);
    repaintBrain();
  }
}
/** "Says" the answer in its own chirpy sounds (no words), so it is heard over the game too. Each island sounds a bit different. */
let stopChatter: () => void = () => undefined;
function speakAnswer(text: string) {
  if (!soul.speak) return;
  stopChatter();
  stopChatter = playIslandChatter(text, .85 + trait(31) * .35);
}
// The message was clicked away (or cut by a newer one): no more chirping.
window.addEventListener('island-hush', () => { stopChatter(); stopChatter = () => undefined; });
let conversation: Array<{ role: 'user' | 'assistant'; content: string }> = [];
function remember(said: string, answer: string) {
  if (Date.now() - lastSpoken > 10 * MINUTE) conversation = [];
  lastSpoken = Date.now();
  conversation = [...conversation, { role: 'user' as const, content: said.slice(0, 300) }, { role: 'assistant' as const, content: answer.slice(0, 300) }].slice(-6);
}
/** Asks the server's model; nothing when offline, not signed in, or past today's limit. */
const STYLE_WORDS: Record<Exclude<Style, 'auto'>, string> = {
  buddy: 'a warm, cheerful best friend',
  rival: 'a playful friendly rival who teases a little but is never mean',
  mentor: 'a calm, wise mentor',
  sidekick: 'an excited loyal sidekick who calls the player "boss"',
  coach: 'an energetic motivating coach',
};
/** A few facts, so a small model does not make Minecraft up. */
/** Facts a small model gets wrong, each sent only when the question is about it (a long prompt makes it slow). */
const MINECRAFT_FACTS: Array<[RegExp, string]> = [
  [/creeper/i, 'Creeper: green mob that sneaks up and explodes; cats scare them.'],
  [/ender ?m|endermen/i, 'Enderman: tall mob, do not look at its eyes, hates water.'],
  [/diamond|diament/i, 'Diamonds: most common around Y -58, need an iron pickaxe or better, often near lava in caves; branch mining works.'],
  [/netherite|debris/i, 'Netherite: from ancient debris at Y 15 in the Nether, upgrade diamond gear at a smithing table.'],
  [/portal|nether/i, 'Nether portal: obsidian frame at least 4x5, light it with flint and steel.'],
  [/\bend\b|dragon|smok|stronghold|ender eye|eye of ender/i, 'The End: find a stronghold with eyes of ender, beat the Ender Dragon.'],
  [/villager|wie[sś]niak|trade|handel|emerald|szmaragd/i, 'Villagers trade emeralds.'],
  [/\bbed\b|łóżk|lozk|night|noc|spawn/i, 'A bed sets your spawn and skips the night.'],
  [/enchant|zaklę|zakle|mending|unbreaking/i, 'Mending and Unbreaking are top enchantments.'],
  [/redstone|piston|t[łl]ok|farm/i, 'Redstone powers doors, pistons and farms.'],
  [/elytra|wing|skrzyd/i, 'Elytra come from End cities.'],
  [/launcher|icecore|tab|zak[łl]adk|setting|ustawie|instance|instancj|\bmods?\b|skin|galer|clip|klip|server|serwer/i, 'The ICECORE launcher has Instances, Mods (Modrinth), Skins, Gallery with Screenshots and Clips, Servers, Community and Settings.'],
];
const factsFor = (said: string) => MINECRAFT_FACTS.filter(([pattern]) => pattern.test(said)).map(([, fact]) => fact).slice(0, 3).join(' ');
/** Who the island is, for its own AI. */
// ---- Mood: how the island feels, from what really happened (playing, coming back, a crash, the hour) -------------------
type Mood = 'happy' | 'excited' | 'calm' | 'sleepy' | 'sad' | 'lonely';
const MOOD_NAMES: Record<Mood, [string, string]> = {
  happy: ['Happy', 'Szczęśliwa'], excited: ['Excited', 'Podekscytowana'], calm: ['Calm', 'Spokojna'],
  sleepy: ['Sleepy', 'Śpiąca'], sad: ['A bit sad', 'Trochę smutna'], lonely: ['Lonely', 'Samotna'],
};
/** Days away when the launcher opened, if it was a while. */
let returnedAfter = 0;
let returnedAt = 0;
function noticeReturn() {
  const away = soul.lastSeen ? Date.now() - soul.lastSeen : 0;
  if (away > 2 * DAY) { returnedAfter = Math.floor(away / DAY); returnedAt = Date.now(); }
  soul.lastSeen = Date.now();
  save();
}
const ageDays = () => Math.max(1, Math.floor((Date.now() - soul.born) / DAY));
const daysText = (days: number, polish: boolean) => polish ? `${days} ${days === 1 ? 'dzień' : 'dni'}` : `${days} day${days === 1 ? '' : 's'}`;

function currentMood(polish = false): { mood: Mood; why: string } {
  const now = Date.now();
  const hour = new Date().getHours();
  const pl = polish;
  if (soul.lastCrash && now - soul.lastCrash < 30 * MINUTE) return { mood: 'sad', why: pl ? 'gra niedawno się wywaliła' : 'your game crashed a moment ago' };
  if (gameRunning() || (soul.lastPlay && now - soul.lastPlay < 10 * MINUTE)) return { mood: 'excited', why: pl ? 'grasz w Minecrafta' : 'you are playing Minecraft' };
  if (returnedAt && now - returnedAt < HOUR) return { mood: 'happy', why: pl ? `jesteś z powrotem po ${daysText(returnedAfter, true)}` : `you came back after ${daysText(returnedAfter, false)}` };
  if (bored === 'sleep' || hour < 6) return { mood: 'sleepy', why: hour < 6 ? (pl ? 'jest środek nocy' : 'it is the middle of the night') : (pl ? 'nic się nie dzieje' : 'nothing is happening') };
  if (soul.lastPlay && now - soul.lastPlay > 3 * DAY) { const days = Math.floor((now - soul.lastPlay) / DAY); return { mood: 'lonely', why: pl ? `nie było gry od ${daysText(days, true)}` : `no game for ${daysText(days, false)}` }; }
  if (now - Math.max(soul.lastClick, lastTalk) < 15 * MINUTE) return { mood: 'happy', why: pl ? 'rozmawiacie' : 'you spent time with it' };
  return { mood: 'calm', why: pl ? 'wszystko jest w porządku' : 'all is well' };
}
const MOOD_LINES: Record<Mood, [string[], string[]]> = {
  happy: [['Super happy! {why}, and that makes my sparkle extra bright.', 'Great, honestly. {why}!'], ['Świetnie! {why}, więc świecę jaśniej niż zwykle.', 'Naprawdę dobrze. {why}!']],
  excited: [['So excited! {why}, go get them!', 'Buzzing! {why} and I love watching.'], ['Ale emocje! {why}, powodzenia!', 'Cała iskrzę! {why}, a ja kibicuję.']],
  calm: [['Calm and cozy. {why}.', 'Pretty good. Just floating here, {why}.'], ['Spokojnie i przytulnie. {why}.', 'Całkiem dobrze. Unoszę się sobie, {why}.']],
  sleepy: [['Sleepy… {why}. *yawn*', 'A bit sleepy, {why}.'], ['Śpiąca… {why}. *ziew*', 'Trochę śpiąca, {why}.']],
  sad: [['A little sad, {why}. Want me to fix it? Say "fix that mod".', 'Not great, {why}. We can fix it together.'], ['Trochę smutna, {why}. Naprawić to? Powiedz „napraw mody”.', 'Tak sobie, {why}. Naprawimy to razem.']],
  lonely: [['A bit lonely, {why}. Play with me?', 'I missed you, {why}.'], ['Trochę samotna, {why}. Pogramy?', 'Tęskniłam, {why}.']],
};
function moodLine(polish: boolean) {
  const { mood, why } = currentMood(polish);
  const line = pick(MOOD_LINES[mood][polish ? 1 : 0]);
  return line.replace('{why}', why).replace(/^(.)/, (first) => first.toUpperCase()).replace(/([.!?…] )(\p{Ll})/gu, (_all, gap: string, letter: string) => gap + letter.toUpperCase());
}
/** The mood shows in the island: its eyes and sparkle (classes mood-happy, mood-sleepy…). */
let shownMood: Mood | undefined;
function showMood() {
  const { mood } = currentMood();
  const node = islandNode();
  // Each message sets the island's classes anew, so it is checked on the node itself.
  if (node.classList.contains('mood-' + mood)) return;
  for (const old of [...node.classList]) if (old.startsWith('mood-')) node.classList.remove(old);
  node.classList.add('mood-' + mood);
  shownMood = mood;
  if (moodBadgeNode) paintMoodBadge();
}
let moodBadgeNode: HTMLElement | undefined;
function paintMoodBadge() {
  if (!moodBadgeNode) return;
  const { mood, why } = currentMood();
  moodBadgeNode.className = 'soul-mood soul-mood-' + mood;
  moodBadgeNode.replaceChildren(Object.assign(document.createElement('b'), { textContent: MOOD_NAMES[mood][0] }), Object.assign(document.createElement('small'), { textContent: why[0].toUpperCase() + why.slice(1) }));
}
function moodBadge() {
  moodBadgeNode = document.createElement('div');
  paintMoodBadge();
  return moodBadgeNode;
}

/** Whatever the model wrote, the island stays itself: never "as an AI…", and in Polish no he/she forms for the player. */
const AI_TALK = /language model|\bAI\b|\bA\.I\.|artificial intelligence|chat ?bot|\bbot\b|google|deepmind|gemma|openai|meta ai|llama|\btrained\b|training|data ?set|algorithm|i'?m (just )?a (computer )?program|sztuczn\w* inteligenc|model\w* j[ęe]zykow|czat ?bot|jestem programem|wytrenowan|trening/i;
function inCharacter(answer: string, said: string, language: Language) {
  const polish = language === 'pl';
  if (AI_TALK.test(answer)) {
    if (/old|age|born|ile (masz )?lat|wiek|urodzi/i.test(said)) {
      return polish ? `Mam ${daysText(ageDays(), true)}! Zaiskrzyłam, kiedy pojawił się tu ICECORE. Młoda wyspa, ale sprytna.` : `I'm ${daysText(ageDays(), false)} old! I sparkled to life when you got ICECORE. Young island, big brain.`;
    }
    if (/who|what are you|kim|czym/i.test(said)) {
      return polish ? `Jestem ${islandOwnName() || 'Wyspa'}, mała żywa wyspa w twoim launcherze. Pilnuję, żeby granie było fajne.` : `I'm ${islandOwnName() || 'Island'}, the little living island in your launcher. I keep an eye on things for you.`;
    }
    return polish ? 'To wyspowa tajemnica! Zapytaj mnie lepiej o Minecrafta.' : 'That\'s an island secret! Ask me something about Minecraft instead.';
  }
  if (!polish) return answer;
  // He/she past forms said to the player, made neutral.
  let text = answer;
  for (const [stem, word] of NEUTRAL) {
    // Whole words only (\b does not know Polish letters like ś): "chciałeś", "chciałaś", "chciałeś/aś".
    const pattern = new RegExp('(?<!\\p{L})' + stem + '(e|a)ś(\\s*/\\s*(a|e)?ś)?(?!\\p{L})', 'giu');
    text = text.replace(pattern, (found) => found[0] === found[0].toUpperCase() ? word[0].toUpperCase() + word.slice(1) : word);
  }
  return text;
}
/** He/she past forms (stem before "eś/aś") and a neutral way to say them. */
const NEUTRAL: Array<[string, string]> = [
  ['chciał', 'chcesz'], ['mogł', 'możesz'], ['miał', 'masz'], ['był', 'jesteś'], ['zapytał', 'pytasz'], ['pytał', 'pytasz'],
  ['powiedział', 'mówisz'], ['zrobił', 'udało ci się zrobić'], ['znalazł', 'udało ci się znaleźć'], ['wygrał', 'udało ci się wygrać'],
  ['zbudował', 'udało ci się zbudować'], ['grał', 'grasz'], ['wrócił', 'jesteś z powrotem'], ['potrzebował', 'potrzebujesz'],
  ['myślał', 'myślisz'], ['wiedział', 'wiesz'], ['widział', 'widzisz'], ['zginął', 'twoja postać zginęła'], ['zginęł', 'twoja postać zginęła'],
];

/** How each mood sounds: the same island, a different day. */
const MOOD_VOICE: Record<Mood, string> = {
  happy: 'You are in a good mood: warm, cheerful, a little teasing.',
  excited: 'You are hyped because the player is playing: quick, energetic, short bursts, one exclamation is fine.',
  calm: 'You are chill and relaxed: easy-going, unhurried, a bit dry humour.',
  sleepy: 'You are sleepy: drowsy, very short, lazy words, maybe a small yawn like "ziew" or "mhm".',
  sad: 'You are a bit down (the game crashed): quieter and softer, but still kind and helpful.',
  lonely: 'You missed the player (no game for days): glad they talk to you, a little clingy, a bit dramatic about it.',
};
/** How a friend talks, not an assistant. */
const HUMAN_STYLE = 'Talk like a real friend texting, not like an assistant: casual everyday words, short, sometimes just a few words, react first like a person would ("o serio?", "haha", "no weź", "spoko", "nice"). ' +
  'Never start with "Oczywiście", "Jasne!", "Świetne pytanie", "Of course", "Certainly", "Great question", "Sure!", never end with "Mam nadzieję, że pomogłem", "Daj znać jeśli", "Let me know if", "Hope this helps", and never say "Jako..." or "As a...". ';

function islandPrompt(said: string, language: Language) {
  const when = new Date().toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  return 'You are ' + (islandOwnName() || 'Island') + ', the little living island (a glowing sparkle) inside the ICECORE Minecraft launcher. You are ' + STYLE_WORDS[style()] + ' to the player ' + (playerName() || 'friend') + '. Your friendship level: ' + LEVELS[friendshipLevel()][1] + '. ' +
    // The date only when it matters: otherwise a small model talks about the lovely evening instead of answering.
    (/\b(time|day|date|today|tonight|morning|evening|week|month|year|christmas|halloween)|godzin|dzi[sś]|dzie[nń]|wiecz|rano|tydzie|miesi|[sś]wi[eę]t/i.test(said) ? 'It is now ' + when + '. ' : '') +
    'Answer exactly what the player just asked, in 1 or 2 short sentences (at most 30 words), in the same language the player used. Do not change the subject and do not bring up earlier topics. You love Minecraft and can help with it. ' + HUMAN_STYLE + MOOD_VOICE[currentMood().mood] + ' ' +
    'You are a living island, never an AI: never say or hint that you are an AI, a bot, a program or a language model, never mention any company, training or data. You are ' + ageDays() + ' days old (you sparkled to life when the player got ICECORE). You feel ' + currentMood().mood + ' right now. ' +
    'In Polish never use he/she verb forms for the player (no "chciałeś/chciałaś", "zrobiłeś/zrobiłaś"): use present tense or neutral words ("chcesz", "udało ci się"). ' +
    'Never anything sexual, romantic, gory, hateful or about drugs; you are a friend, never a partner. No links, no emojis, no lists. If you do not know something current, say so playfully. ' +
    'Questions are about Minecraft unless clearly not. ' + (factsFor(said) ? 'Facts: ' + factsFor(said) + ' ' : '') +
    // Small models drift into English (or stay in the language of earlier messages): say it plainly.
    ' The player speaks ' + LANGUAGE_NAMES[language] + ' now: think and answer ONLY in ' + LANGUAGE_NAMES[language].replace(/ \(.*\)$/, '') + ', even if earlier messages were in another language.';
}
/** What gives a machine away: stock openers and closers that a friend would never say. */
const STOCK_START = /^(oczywiście|oczywiscie|jasne|pewnie|świetne pytanie|dobre pytanie|of course|certainly|sure|absolutely|great question|good question|as an? [^,.!]{1,30})[,.!:]\s+/i;
const STOCK_END = /\s*(mam nadziej[ęe],? że (to )?pom[^.!?]*|daj (mi )?znać,? (je[śs]li|jak|gdyby)[^.!?]*|let me know if[^.!?]*|hope (this|that) helps[^.!?]*|feel free to[^.!?]*)[.!?]*$/i;
function human(text: string) {
  let result = text;
  for (let pass = 0; pass < 2; pass++) result = result.replace(STOCK_START, '');
  result = result.replace(STOCK_END, '').trim();
  if (!result) return text;
  return result[0].toUpperCase() + result.slice(1);
}
/** Short and clean, whatever the model wrote. */
function tidy(answer: string) {
  let text = answer.replace(/<[^>]*>/g, '').replace(/[*_#`]/g, '').replace(/https?:\/\/\S+/g, '').replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '').replace(/\s+/g, ' ').trim();
  const sentences = text.match(/[^.!?]+[.!?]+/g);
  if (sentences && sentences.length > 2) text = sentences.slice(0, 2).join('').trim();
  text = human(text);
  return text.length > 280 ? text.slice(0, 277).replace(/\s+\S*$/, '') + '…' : text;
}
async function thinkAbout(said: string, language: Language): Promise<string | undefined> {
  // Its own AI on this computer first: free, no limits. Short of memory (a big game running): its own words instead.
  // In the game it is short of memory: then the server answers, not canned lines.
  if (await brainReady() && await brainRoom()) {
    try {
      // Only the last exchange, and only when it was just now: a small model mixes old topics into new answers.
      const history = Date.now() - lastSpoken < 3 * MINUTE ? conversation.slice(-2) : [];
      const answer = tidy(await brainThink([{ role: 'system', content: islandPrompt(said, language) }, ...history, { role: 'user', content: said.slice(0, 300) }]));
      if (answer) return answer;
    } catch { /* The server below, or its own words. */ }
  }
  try {
    const answer = await Promise.race([
      window.launcher.communityRequest('POST', '/v1/island/talk', {
        text: said.slice(0, 300), island: islandOwnName() || 'Island', style: style(), friendship: LEVELS[friendshipLevel()][1],
        language: LANGUAGE_NAMES[language].replace(/ \(.*\)$/, ''), mood: currentMood().mood,
        history: Date.now() - lastSpoken < 10 * MINUTE ? conversation : [],
        time: new Date().toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }),
      }) as Promise<{ reply?: unknown }>,
      new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), 12_000)),
    ]);
    return typeof answer?.reply === 'string' && answer.reply.trim() ? tidy(answer.reply.trim()) : undefined;
  } catch { return undefined; }
}

export type SoulTools = {
  name: () => string | undefined;
  /** All hours played in every instance. */
  hours: () => number;
  gameRunning: () => boolean;
  onEgg: (egg: string) => void;
};
let gameRunning: () => boolean = () => false;

export function startIslandSoul(tools: SoulTools) {
  playerName = tools.name;
  playHours = tools.hours;
  gameRunning = tools.gameRunning;
  eggListener = tools.onEgg;
  noticeReturn();
  islandHooks.flavour = flavour;
  islandHooks.before = () => showEyes(false, true);
  islandHooks.voice = (notes) => soul.voice === 'off' ? () => undefined : playIslandVoice(notes, soul.voice);
  islandHooks.hold = () => soul.quietInGame && gameRunning() && !document.hasFocus();
  islandHooks.click = () => {
    lastMove = Date.now();
    setBored('no');
    const today = new Date().toDateString();
    if (soul.clickDay !== today) { soul.clickDay = today; soul.clicksToday = 0; }
    if (soul.clicksToday < 15) { soul.clicksToday++; addPoints(1); }
    soul.lastClick = Date.now();
    save();
    // Ten quick clicks: it gets dizzy.
    const now = Date.now();
    clickTimes = [...clickTimes.filter((time) => now - time < 2500), now];
    if (clickTimes.length >= 8) {
      clickTimes = [];
      foundEgg('dizzy', { kind: 'ai', title: 'Whoa whoa whoa', text: 'Everything is spinning. Please. Gently.' }, 'soul-dizzy');
      return true;
    }
    if (sulking) { endSulk(); return true; }
    return false;
  };
  applyLooks();
  // A visit a day is worth a few friendship points.
  const today = new Date().toDateString();
  if (soul.clickDay !== today) addPoints(3);

  // Remembering pages.
  document.addEventListener('click', (event) => {
    const page = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-page]')?.dataset.page : undefined;
    if (page) { soul.pages[page] = (soul.pages[page] ?? 0) + 1; save(); }
  });
  // Learning words: only what the player sends in the launcher's text fields (never passwords), kept on this computer.
  const learnField = (field: EventTarget | null) => {
    if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)) return;
    if (field instanceof HTMLInputElement && !['text', 'search', ''].includes(field.type)) return;
    if (field.id === 'islandNameInput' || field.autocomplete === 'off' && field.type === 'password') return;
    learnFrom(field.value);
  };
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) learnField(event.target);
    // Easter eggs from the keyboard.
    const target = event.target as HTMLElement | null;
    const inField = !!target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
    konami = event.key === KONAMI[konami] || event.key.toLowerCase() === KONAMI[konami] ? konami + 1 : event.key === KONAMI[0] ? 1 : 0;
    if (konami === KONAMI.length) {
      konami = 0;
      foundEgg('konami', { kind: 'ai', title: '↑↑↓↓←→←→BA', text: '+30 lives. I don\'t know what that means here, but you earned it.' }, 'soul-rainbow');
    }
    if (inField || event.key.length !== 1) return;
    typed = (typed + event.key.toLowerCase()).slice(-12);
    for (const [word, run] of Object.entries(SECRET_WORDS)) if (typed.endsWith(word)) { typed = ''; run(); }
  }, true);
  document.addEventListener('submit', (event) => event.target instanceof HTMLFormElement && event.target.querySelectorAll('input[type="text"], textarea').forEach(learnField), true);

  // Eyes, boredom and the hat follow the mouse and time.
  window.addEventListener('mousemove', (event) => {
    lastMove = Date.now();
    if (bored !== 'no') setBored('no');
  }, { passive: true });
  for (const kind of ['keydown', 'wheel', 'pointerdown'] as const) window.addEventListener(kind, () => { lastMove = Date.now(); if (bored !== 'no') setBored('no'); }, { passive: true });
  let eyesUntil = 0;
  let nextEyes = Date.now() + 40_000 + Math.random() * 60_000;
  setInterval(() => {
    const idle = !islandBusy() && !islandAsleep() && !document.hidden;
    // Eyes: always, never, or now and then for a little while.
    const now = Date.now();
    if (soul.eyes === 'always' || (vibing && soul.eyes !== 'never')) showEyes(idle);
    else if (soul.eyes === 'never') showEyes(false);
    else {
      if (idle && now > nextEyes && !eyesOn) { eyesUntil = now + 7000 + Math.random() * 6000; nextEyes = now + 90_000 + Math.random() * 150_000; }
      showEyes(idle && now < eyesUntil);
    }
    if (eyesOn && Math.random() < .07) blink();
    // Bored after three quiet minutes, asleep after ten (only while the launcher is in front).
    const quiet = now - lastMove;
    if (!document.hasFocus() || islandBusy()) setBored('no');
    else setBored(quiet > 10 * MINUTE ? 'sleep' : quiet > 3 * MINUTE ? 'yawn' : 'no');
    placeOutfit();
    showMood();
  }, 400);
  window.addEventListener('resize', placeOutfit);
  new ResizeObserver(placeOutfit).observe(islandNode());

  // Now and then: a memory, a thought to itself, or (rarely, only on islands that can) a sulk.
  setInterval(() => {
    if (islandBusy() || islandAsleep() || !islandLooking() || isDoNotDisturb()) return;
    if (canSulk() && !sulkedThisRun && !sulking && Date.now() - soul.lastClick > 2 * DAY && Math.random() < .25) { startSulk(); return; }
    if (Math.random() < .5) {
      const memory = Math.random() < .15 ? memoryThought() : undefined;
      if (memory) { say(memory); return; }
    }
    const talk = selfTalk();
    if (talk) say(talk);
  }, 4 * MINUTE);

  // Game sessions: friendship, the right words after, and the island stays quiet while you play.
  window.launcher?.onGameExit?.((code) => {
    if (code && code !== 0) {
      soul.lastCrash = Date.now();
      save();
      const word = learnedWord('frustrated');
      setTimeout(() => say({ kind: 'ai', title: word && Math.random() < .6 ? `${word[0].toUpperCase()}${word.slice(1)}…` : 'That didn\'t go well', text: fill(pick(LINES[style()].crash)) }), 2500);
    } else {
      addPoints(2);
      if (Math.random() < .35) setTimeout(() => say({ kind: 'ai', title: (() => { const word = learnedWord('happy'); return word && Math.random() < .5 ? `${word[0].toUpperCase()}${word.slice(1)}!` : 'Welcome back'; })(), text: fill(pick(LINES[style()].session)) }), 6000);
    }
  });
  // A hello in the island's style, once in a while after the usual one.
  setTimeout(() => {
    if (Math.random() < .25 && friendshipLevel() >= 2) say({ kind: 'ai', title: LEVELS[friendshipLevel()][1], text: fill(pick(LINES[style()].hello)) });
  }, 9000);
  if (soul.pulse) void startPulse();
}

/** The player started an instance: remembered for "your favourite". */
export function soulLaunched(name: string) {
  // The game gets all the memory and the graphics card: the island's AI closes now (it starts again when spoken to).
  restBrain();
  soul.lastPlay = Date.now();
  soul.launches[name] = (soul.launches[name] ?? 0) + 1;
  addPoints(1);
}

/** The player changed their skin: a comment about it, now and then. */
const SKIN_LINES: Array<[string, string]> = [
  ['New look!', '"{skin}"? Bold choice. I respect it.'],
  ['Ooh, a makeover', '{skin} suits you way too well.'],
  ['Fashion alert', 'The villagers will be talking about {skin} for weeks.'],
  ['Hold on', 'Is that {skin}? I almost didn\'t recognise you.'],
  ['Wardrobe change', '{skin}: approved by your favourite island.'],
  ['Skin check', 'Ten out of ten. {skin} is a whole mood.'],
  ['Hmm', '{skin}… the colours are giving main character.'],
];
export function soulSkin(name: string) {
  soul.skins[name] = (soul.skins[name] ?? 0) + 1;
  save();
  if (Math.random() < .7) {
    const [title, text] = pick(SKIN_LINES);
    say({ kind: 'ai', title, text: text.replace('{skin}', name || 'that skin') });
  }
}

/** Download progress in the resting island, from messages like "Downloading 120 files" or "34/120". */
export function soulProgress(message: string) {
  const counted = /(\d+)\s*\/\s*(\d+)/.exec(message);
  const percent = /(\d{1,3})\s*%/.exec(message);
  if (/^(ready|minecraft is starting|starting minecraft)/i.test(message)) { setIslandProgress(undefined); return; }
  if (!/(download|install|check|prepar|java|unpack|copy)/i.test(message)) return;
  const fraction = counted ? Number(counted[1]) / Math.max(1, Number(counted[2])) : percent ? Number(percent[1]) / 100 : undefined;
  setIslandProgress(message, fraction);
}

// ---- Settings ----------------------------------------------------------------------------------------------------
/** The island's settings that go to Settings > Experimental Features. */
const EXPERIMENTAL = new Set(['Talk to it', 'Microphone', 'Language you speak', 'AI brain', 'Talking sounds', 'Voice']);
function row(label: string, help: string, control: HTMLElement) {
  const element = document.createElement('div');
  element.className = 'setting-row soul-setting';
  const words = document.createElement('div');
  const title = document.createElement('div');
  title.className = 'setting-label';
  title.textContent = label;
  const helpText = document.createElement('div');
  helpText.className = 'setting-help';
  helpText.textContent = help;
  words.append(title, helpText);
  const holder = document.createElement('div');
  holder.className = 'setting-control';
  holder.append(control);
  element.append(words, holder);
  return element;
}
function chips<T extends string>(options: Array<{ id: T; label: string; locked?: boolean }>, current: () => T, change: (value: T) => void) {
  const box = document.createElement('div');
  box.className = 'soul-chips';
  const paint = () => box.querySelectorAll<HTMLButtonElement>('button').forEach((button) => button.classList.toggle('active', button.dataset.value === current()));
  for (const option of options) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.value = option.id;
    button.textContent = option.label;
    button.disabled = Boolean(option.locked);
    if (option.locked) button.title = 'Unlocks as your friendship grows';
    button.addEventListener('click', () => { change(option.id); paint(); });
    box.append(button);
  }
  paint();
  return box;
}
function toggle(label: string, current: () => boolean, change: (value: boolean) => void) {
  const holder = document.createElement('label');
  holder.className = 'skin-username-toggle';
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.checked = current();
  input.addEventListener('change', () => change(input.checked));
  const text = document.createElement('span');
  text.textContent = label;
  holder.append(input, text);
  return holder;
}

/** The Island part of Settings, put right after the island's name. */
let shownRows: HTMLElement[] = [];
export function renderSoulSettings(after: HTMLElement) {
  buildSoulSettings(after);
  // Built again whenever Settings opens: hours played, unlocks and learned words change.
  document.addEventListener('click', (event) => {
    if (event.target instanceof Element && event.target.closest('[data-page="settings"]')) buildSoulSettings(after);
  });
}
function buildSoulSettings(after: HTMLElement) {
  shownRows.forEach((row) => row.remove());
  const rows: HTMLElement[] = [];
  shownRows = rows;
  const level = document.createElement('div');
  level.className = 'soul-level';
  const paintLevel = () => {
    const index = friendshipLevel();
    const next = LEVELS[index + 1];
    level.innerHTML = '';
    const name = document.createElement('b');
    name.textContent = `${LEVELS[index][1]} · ${STYLE_NAMES[style()]}`;
    const bar = document.createElement('span');
    bar.className = 'soul-level-bar';
    const fill = document.createElement('i');
    fill.style.width = next ? `${Math.round((soul.points - LEVELS[index][0]) / (next[0] - LEVELS[index][0]) * 100)}%` : '100%';
    bar.append(fill);
    const note = document.createElement('small');
    note.textContent = next ? `${next[0] - soul.points} more to ${next[1]}` : 'The highest there is.';
    level.append(name, bar, note);
  };
  paintLevel();
  rows.push(row('Friendship', 'Grows as you play, click it and come back. More hats and looks unlock on the way.', level));
  rows.push(row('How it talks to you', 'The kind of friend it is. Auto picks one that fits how you play.', chips<Style>([
    { id: 'auto', label: 'Auto' }, { id: 'buddy', label: 'Buddy' }, { id: 'rival', label: 'Friendly rival' }, { id: 'mentor', label: 'Mentor' }, { id: 'sidekick', label: 'Sidekick' }, { id: 'coach', label: 'Coach' },
  ], () => soul.style, (value) => { soul.style = value; save(); paintLevel(); })));
  // Same switch as Voice commands in Clips: the microphone listens for "hey <name>".
  let talking = false;
  const talkSwitch = toggle('Talk', () => talking, (on) => {
    talking = on;
    void window.launcher.setClipSettings({ voiceCommands: on, islandName: islandOwnName() }).catch(() => undefined);
    if (!on) return;
    void brainReady().then((saved) => {
      if (saved) showIsland({ kind: 'ai', title: 'I can hear you now!', text: 'Say "hey ' + (islandOwnName() || 'ICECORE') + '", wait a moment, then ask me anything.', asked: true });
      else offerBrain();
    });
  });
  void window.launcher.clipSettings().then((value) => { talking = value.voiceCommands; (talkSwitch.querySelector('input') as HTMLInputElement).checked = talking; }).catch(() => undefined);
  rows.push(row('Talk to it', 'Say "hey ' + (islandOwnName() || 'ICECORE') + '", wait for "I’m listening…", then ask anything or tell it what to do ("open skins", "start the game", "fix that mod"), in any language or accent. Your voice stays on this computer.', talkSwitch));
  // Its own AI: what it is, where it comes from and how to take it away, in plain words.
  const brainHolder = document.createElement('div');
  brainHolder.className = 'soul-brain';
  const paintBrain = async () => {
    const saved = await brainReady();
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'secondary-button';
    button.textContent = downloading ? 'Downloading…' : saved ? 'Delete' : 'Download (' + BRAIN_SIZE + ')';
    button.disabled = downloading;
    button.addEventListener('click', async () => {
      if (saved) { await deleteBrain(); showIsland({ kind: 'info', title: 'AI brain deleted', text: 'I will answer with my own simple words.' }); }
      else await getBrain();
      void paintBrain();
    });
    const state = document.createElement('small');
    state.textContent = saved ? 'On this PC' : 'Not downloaded';
    brainHolder.replaceChildren(state, button);
  };
  repaintBrain = () => void paintBrain();
  void paintBrain();
  // The microphone it listens with, and a meter to see it hears you.
  const micHolder = document.createElement('div');
  micHolder.className = 'soul-mic';
  const micPick = document.createElement('select');
  micPick.className = 'soul-language';
  const meter = document.createElement('span');
  meter.className = 'soul-mic-meter';
  meter.append(document.createElement('i'));
  micHolder.append(micPick, meter);
  const fillMics = async () => {
    const list = await microphones().catch(() => []);
    micPick.replaceChildren(new Option('Windows default', '', false, !chosenMic()), ...list.map((mic) => new Option(mic.label, mic.id, false, mic.id === chosenMic())));
  };
  void fillMics();
  navigator.mediaDevices.addEventListener('devicechange', () => void fillMics());
  micPick.addEventListener('change', () => chooseMic(micPick.value));
  // Moves only while it is on screen; once these settings are gone it stops for good (no loop left behind).
  const paintMeter = () => {
    if (!meter.isConnected) return;
    if (!meter.offsetParent || document.body.classList.contains('resting')) { setTimeout(paintMeter, 500); return; }
    (meter.firstElementChild as HTMLElement).style.width = Math.round(micLevel() * 100) + '%';
    requestAnimationFrame(paintMeter);
  };
  requestAnimationFrame(paintMeter);
  rows.push(row('Microphone', 'The microphone it listens with. Talk and watch the bar move: if it stays still, pick another one.', micHolder));
  const languagePick = document.createElement('select');
  languagePick.className = 'soul-language';
  for (const [id, label] of HEARING_LANGUAGES) languagePick.append(new Option(label, id, false, id === hearingLanguage()));
  languagePick.addEventListener('change', () => setHearingLanguage(languagePick.value));
  rows.push(row('Language you speak', 'The language you talk to it in. It understands every accent; it answers in the same language.', languagePick));
  rows.push(row('AI brain', 'Free AI that runs only on your PC, with no limits: Whisper hears you (any accent) and Gemma answers. Downloaded once from Hugging Face (' + BRAIN_SIZE + '). It uses nothing in the background: it starts when you say its name and closes again 2 minutes after you stop talking. Nothing you say leaves your computer.', brainHolder));
  rows.push(row('Talking sounds', 'When it answers, it chirps in its own little language (no words), so you hear it in the game too.', toggle('Chatter', () => soul.speak, (on) => { soul.speak = on; save(); if (!on) stopChatter(); })));
  rows.push(row('Mood', 'How the island feels now and why. It shows in its eyes and sparkle.', moodBadge()));
  rows.push(row('Eyes', 'Little eyes that follow your mouse and blink.', chips<Eyes>([
    { id: 'sometimes', label: 'Now and then' }, { id: 'always', label: 'Always' }, { id: 'never', label: 'Never' },
  ], () => soul.eyes, (value) => { soul.eyes = value; save(); })));
  rows.push(row('Holiday effects', 'Behind the whole launcher, never over panels or text: snow at Christmas, fireworks at New Year, lanterns and fireworks at Chinese New Year, pumpkins and bats at Halloween, hearts, clovers and Easter eggs. By the date, one always, or never.', chips<Soul['weather']>([
    { id: 'seasonal', label: 'By the date' }, { id: 'snow', label: 'Snow' }, { id: 'fireworks', label: 'Fireworks' }, { id: 'lunar', label: 'Chinese New Year' }, { id: 'pumpkins', label: 'Halloween' }, { id: 'hearts', label: 'Hearts' }, { id: 'clovers', label: 'Clovers' }, { id: 'spring', label: 'Easter' }, { id: 'off', label: 'Off' },
  ], () => soul.weather, (value) => { soul.weather = value; save(); drawWeather(); })));
  rows.push(row('Outfit', 'Seasonal follows the date (flowers in spring, shades in summer, a party hat on its birthday); or pick one.', chips<Outfit>(
    (['seasonal', 'none', 'santa', 'pumpkin', 'party', 'shades', 'flower', 'crown'] as Outfit[]).map((id) => ({ id, label: id === 'seasonal' ? 'Seasonal' : id === 'none' ? 'None' : OUTFITS[id as keyof typeof OUTFITS].label, locked: !outfitUnlocked(id) })),
    () => soul.outfit, (value) => { soul.outfit = value; save(); applyLooks(); })));
  rows.push(row('Colour', 'The colour of its glow and sparkle. Auto follows the launcher\'s accent.', chips<Colour>([
    { id: 'auto', label: 'Auto' }, { id: 'ice', label: 'Ice' }, { id: 'rose', label: 'Rose' }, { id: 'mint', label: 'Mint' }, { id: 'gold', label: 'Gold' }, { id: 'violet', label: 'Violet' },
  ], () => soul.colour, (value) => { soul.colour = value; save(); applyLooks(); })));
  rows.push(row('Grows up', `It changes as you play: Glow at 100 hours, Prism at 500, Nova at 1000. You have ${Math.floor(playHours())} h.`, chips<Evolution>([
    { id: 'auto', label: 'Auto' }, { id: 'off', label: 'Off' }, ...STAGES.map((stage) => ({ id: stage.id, label: stage.label, locked: !stageUnlocked(stage.id) })),
  ], () => soul.evolution, (value) => { soul.evolution = value; save(); applyLooks(); })));
  rows.push(row('Voice', 'Little game-character sounds while it writes (the writing notes stay as they are).', chips<'off' | VoiceTimbre>([
    { id: 'off', label: 'Off' }, { id: 'soft', label: 'Soft' }, { id: 'chirpy', label: 'Chirpy' }, { id: 'deep', label: 'Deep' }, { id: 'robot', label: 'Robot' },
  ], () => soul.voice, (value) => { soul.voice = value; save(); if (value !== 'off') say({ kind: 'info', title: 'This is my voice!', text: 'Do you like it?' }); })));
  rows.push(row('Pulse to music', 'It gets into the music playing on your computer: its glow breathes, it sways and nods to the beat. The sound never leaves your computer.', toggle('Pulse', () => soul.pulse, (value) => { soul.pulse = value; save(); if (value) void startPulse(); else pulseStop?.(); })));
  rows.push(row('Quiet while I play', 'In the game it holds messages back and tells you after.', toggle('Hold messages', () => soul.quietInGame, (value) => { soul.quietInGame = value; save(); })));
  const words = document.createElement('div');
  words.className = 'soul-words';
  const paintWords = () => {
    const learned = learnedWords();
    const all = [...learned.frustrated.map((word) => `😤 ${word}`), ...learned.happy.map((word) => `😄 ${word}`)];
    words.replaceChildren(toggle('Learn', () => soul.learn, (value) => { soul.learn = value; save(); }));
    const list = document.createElement('small');
    list.textContent = all.length ? all.join('  ') : 'No words yet.';
    const forget = document.createElement('button');
    forget.type = 'button';
    forget.className = 'tiny-action';
    forget.textContent = 'Forget words';
    forget.disabled = !all.length;
    forget.addEventListener('click', () => { soul.words = { frustrated: {}, happy: {} }; save(); paintWords(); });
    words.append(list, forget);
  };
  paintWords();
  rows.push(row('Learns your words', 'Words you often use when annoyed or happy, it uses now and then too. Only from what you type in the launcher, kept on this computer.', words));
  // Talking, its AI and its voice are still new: they live in Settings > Experimental Features.
  const experimental = document.getElementById('experimentalSettings');
  const isNew = (element: HTMLElement) => EXPERIMENTAL.has(element.querySelector('.setting-label')?.textContent ?? '');
  // Holiday effects are part of how the whole launcher looks, not the island: they live in Settings → Look.
  const look = document.getElementById('appearanceSettings');
  const isLook = (element: HTMLElement) => !!look && element.querySelector('.setting-label')?.textContent === 'Holiday effects';
  const islandRows = rows.filter((element) => !isLook(element));
  after.after(...islandRows.filter((element) => !experimental || !isNew(element)));
  experimental?.append(...islandRows.filter(isNew));
  // Above "Start over", which stays the last thing on the page.
  const reset = [...(look?.querySelectorAll('.setting-row') ?? [])].find((element) => element.querySelector('.setting-label')?.textContent === 'Start over');
  if (reset) reset.before(...rows.filter(isLook)); else look?.append(...rows.filter(isLook));
}
