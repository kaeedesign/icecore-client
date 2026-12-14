// Things the island does when asked out loud, before (and instead of) its AI answering: "take me to the skins tab",
// "start the game", "fix that mod for me". English and Polish. Only launcher actions that can be undone.

import { islandFriend } from './game-social';

export type IslandActions = {
  setPage: (page: string) => void;
  play: () => void;
  /** Fixes the mods of the selected instance; says what it did. crashed: the player said it does not work. */
  fixMods: (polish: boolean, crashed: boolean) => Promise<string>;
};
let actions: IslandActions | undefined;
export function setIslandActions(given: IslandActions) { actions = given; }

const PAGES: Array<[RegExp, string, string, string]> = [
  [/\bskin|sk[óo]r(k|e|a)|wygl[ąa]d/, 'skins', 'Skins', 'Skiny'],
  [/\bmod(s|y|[óo]w|ami|ach)?\b/, 'mods', 'Mods', 'Mody'],
  [/galer|gallery|screenshot|zrzut|clip|klip/, 'gallery', 'Gallery', 'Galeria'],
  [/serv|serw/, 'servers', 'Servers', 'Serwery'],
  [/setting|option|ustawie|opcj/, 'settings', 'Settings', 'Ustawienia'],
  [/communit|spo[łl]eczno|forum|friend|znajom/, 'community', 'Community', 'Społeczność'],
  [/profil/, 'profile', 'Profile', 'Profil'],
  [/instanc|instancj/, 'instances', 'Instances', 'Instancje'],
  [/version|wersj/, 'versions', 'Versions', 'Wersje'],
  [/\bhome\b|main (page|screen)|g[łl][óo]wn|start(ow)?/, 'play', 'Home', 'Start'],
];
const GO = /\b(take|bring|go|open|show|switch|navigate|jump|head|move)\b|otw[óo]rz|poka[żz]|przejd[źz]|zabierz|id[źz]|wejd[źz]|w[łl][ąa]cz|prze[łl][ąa]cz|daj/;
const PLAY = /\b(play|launch|start|run|boot|open)\b.*\b(game|minecraft|mc)\b|^(let'?s )?play( now)?$|odpal|uruchom|w[łl][ąa]cz (gr[ęe]|minecraft|mc)|zagrajmy|graj(my)?\b/;
const FIX = /\b(fix|repair|sort out|solve)\b|napraw|popraw/;
const FIX_WHAT = /\bmod|crash|game|minecraft|it\b|that\b|this\b|gr[ęea]|crash|cra[sz]h|wywala|it for me|to\b/;
/** "My game doesn't work", "minecraft keeps crashing", "mody nie działają", "gra się wywala": something is broken. */
const BROKEN = /\b(does ?n[o']?t|do ?n[o']?t|wo ?n[o']?t|is ?n[o']?t|not|stopped|keeps?|keep on)\b.{0,12}\b(work|working|start|starting|launch|launching|load|loading|open|opening|crash|crashing|run|running)\b|\b(crash(es|ed|ing)?|broken|bugged)\b|nie (dzia[łl]a|chce|odpala|w[łl][ąa]cza|uruchamia|startuje|[łl]aduje|wchodzi)|wywala|crashuje|cra[sz]huje|zawiesza|zepsu[łl]|zbugowa|nie mog[ęe] (zagra|wej|odpali)/;
const ABOUT_GAME = /\bmods?\b|\bgame\b|minecraft|\bmc\b|modpack|instance|mod(y|[óo]w|em|a)\b|gr[ae]\b|gr[ęy]\b|instancj|paczk/;
/** "Can you fix my mods?", "czy możesz naprawić moda?": a question that asks for the fix. */
const ASK_FIX = /\b(can|could|would|will) you\b.{0,20}\b(fix|repair|sort|solve|help)|\b(mo[żz]esz|m[óo]g[łl]by[śs]|dasz rad[ęe]|umiesz|potrafisz)\b.{0,20}(napraw|popraw|ogarn)|(napraw|popraw|ogarnij)/;
/** "How do I fix…" stays a question for the island's AI. */
const HOW = /\b(how (do|can|to|should)|why)\b|\bjak (mam|mog[ęe]|to|si[ęe])|dlaczego|czemu/;
/** "Clip that", "make a clip", "zaklipuj to", "nagraj to": a clip of the last moments in the game. */
const CLIP = /\bclip (that|it|this)\b|\b(make|take|save|grab) (a |that |this )?clip\b|zaklip|sklip|klipnij|klipuj|nagraj (to|klip|ostatni|t[ęe])|zr[óo]b (z tego |mi )?klip|zapisz (to|klip|t[ęe])/;

/** The same requests with the spaces taken out. */
const CLIP_SQUASHED = /zaklipuj|klipuj|sklipuj|klipnij|zaklipowa[cć]|cliptha[td]|clipit|clipthis|makeaclip|takeaclip|nagrajto|zr[óo]bklip/;

/** Commands said on their own, as they should be written; a short sentence heard close to one of them is that command. */
const COMMANDS = ['klipuj to', 'sklipuj to', 'zaklipuj to', 'klipnij to', 'klipnij', 'zaklipuj', 'sklipuj', 'klipuj', 'nagraj to', 'zrób klipa', 'zrób klip', 'clip that', 'clip it', 'clip this'];
const plain = (text: string) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').replace(/[^a-z]/g, '');
function distance(left: string, right: string) {
  let row = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 1; i <= left.length; i++) {
    const next = [i];
    for (let j = 1; j <= right.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (left[i - 1] === right[j - 1] ? 0 : 1));
    row = next;
  }
  return row[right.length];
}
/** What Whisper wrote, with a misheard command put right: "klip ujta" is "klipuj to", "sklepuj to" is "sklipuj to". */
export function fixHeard(text: string) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!words.length || words.length > 5) return text;
  const heard = plain(text);
  if (heard.length < 5) return text;
  let best: { phrase: string; score: number } | undefined;
  for (const phrase of COMMANDS) {
    const target = plain(phrase);
    const score = distance(heard, target) / target.length;
    if (!best || score < best.score) best = { phrase, score };
  }
  if (!best || best.score > 0.3) return text;
  const fixed = best.phrase.charAt(0).toUpperCase() + best.phrase.slice(1);
  return /[.!?]$/.test(text.trim()) ? fixed + text.trim().slice(-1) : fixed;
}

/** Takes a clip and says how it went, in the player's language. */
export async function islandClip(polish: boolean): Promise<string> {
  const result = await window.launcher.takeClip('island').catch(() => 'off' as const);
  const lines = {
    taken: ['Clipped! It\'s in Gallery → Clips in a moment.', 'Zaklipowane! Za chwilę będzie w Galerii → Clips.'],
    again: ['Already clipping that moment!', 'Ten moment już się zapisuje!'],
    'not-playing': ['I can only clip while you play. Start the game first.', 'Klipuję tylko w trakcie gry. Najpierw odpal grę.'],
    off: ['Clips are turned off in Settings.', 'Klipy są wyłączone w Ustawieniach.'],
    'off-in-game': ['Clips are turned off in the game (ICECORE menu → Preferences → Clips).', 'Klipy są wyłączone w grze (menu ICECORE → Preferences → Clips).'],
  } as const;
  return lines[result][polish ? 1 : 0];
}

/** Music: "włącz spotify", "zatrzymaj muzykę", "następna piosenka", "pause the music", "skip this song". */
const MUSIC = /spotif|spotyf|muzyk|muzyczk|music|piosenk|song|utw[óo]r|track|kawa[łl]e?k|nut/;
const MUSIC_PAUSE = /zatrzyma|stop|pauz|pause|wy[łl][ąa]cz|wstrzymaj|przesta[ńn]|turn off|cisz/;
const MUSIC_NEXT = /nast[ęe]pn|next|skip|pomi[ńn]|przewi[ńn]|zmie[ńn]/;
const MUSIC_BACK = /poprzedni|previous|wr[óo][ćc]|cofnij|go back|last song|last track/;
const MUSIC_PLAY = /w[łl][ąa]cz|odpal|pu[śs][ćc]|zagraj|graj|play|start|resume|wzn[óo]w|open|otw[óo]rz|turn on/;
/** Said alone, these are about the music too. */
const MUSIC_ALONE = /^(pauza|pause|stop|wzn[óo]w|resume|skip|next|dalej|nast[ęe]pna|poprzednia)( to| it| this)?$/;

async function islandMusic(text: string, polish: boolean): Promise<string | undefined> {
  if (!(MUSIC.test(text) || MUSIC_ALONE.test(text)) || /\b(how|why|jak|dlaczego|czemu)\b/.test(text)) return undefined;
  const action = MUSIC_NEXT.test(text) ? 'next' : MUSIC_BACK.test(text) ? 'previous' : MUSIC_PAUSE.test(text) ? 'pause' : MUSIC_PLAY.test(text) || /^(wzn[óo]w|resume)/.test(text) ? 'play' : undefined;
  if (!action) return undefined;
  const result = await window.launcher.spotifyVoice(action).catch(() => 'none' as const);
  const lines = {
    play: { done: ['Music on!', 'Włączone, miłego słuchania!'], already: ['It\'s already playing.', 'Już gra!'], opened: ['Opening Spotify. Press play there if it doesn\'t start by itself.', 'Otwieram Spotify. Jak samo nie ruszy, kliknij tam play.'], none: ['I couldn\'t open Spotify. Is it installed?', 'Nie udało się otworzyć Spotify. Masz je zainstalowane?'] },
    pause: { done: ['Paused.', 'Zatrzymane.'], already: ['It\'s already paused.', 'Już jest zatrzymane.'], opened: ['Paused.', 'Zatrzymane.'], none: ['Nothing is playing on Spotify.', 'Na Spotify nic teraz nie gra.'] },
    next: { done: ['Next song!', 'Następna piosenka!'], already: ['Next song!', 'Następna piosenka!'], opened: ['Opening Spotify first.', 'Najpierw otwieram Spotify.'], none: ['I couldn\'t reach Spotify.', 'Nie mogę dosięgnąć Spotify.'] },
    previous: { done: ['Going back a song.', 'Wracam do poprzedniej.'], already: ['Going back a song.', 'Wracam do poprzedniej.'], opened: ['Opening Spotify first.', 'Najpierw otwieram Spotify.'], none: ['I couldn\'t reach Spotify.', 'Nie mogę dosięgnąć Spotify.'] },
  } as const;
  return lines[action][result][polish ? 1 : 0];
}

/** A question about how to do something is answered, not done. */
const QUESTION = /^(how|why|what|where|when|can i|is it|jak|dlaczego|czemu|co |gdzie|kiedy|czy)\b/;

/** Does what was said, when it is something the launcher can do; the reply, or nothing when it was not. */
export async function islandAction(said: string, polish: boolean, working?: (text: string) => void): Promise<string | undefined> {
  if (!actions) return undefined;
  const text = fixHeard(said).toLowerCase().replace(/[.,!?]/g, ' ').replace(/\s+/g, ' ').trim();
  const words = text.split(' ').length;
  // Before the question check: "can you clip that?" / "czy możesz to zaklipować?" is a request too.
  // Heard with the words split wrong ("klip ujto", "zak lipuj") it is still a clip.
  const squashed = text.replace(/ /g, '');
  if (text && words <= 10 && (CLIP.test(text) || CLIP_SQUASHED.test(squashed)) && !/\b(how|jak)\b/.test(text)) return islandClip(polish);
  // "Czy jey gra w coś? Jak nie to go zaproś": about a friend, also asked as a question.
  if (text && words <= 20) { const friend = await islandFriend(text, polish); if (friend) return friend; }
  // "Włącz spotify", "czy możesz zatrzymać muzykę": before the question check, a request too.
  if (text && words <= 10) { const music = await islandMusic(text, polish); if (music) return music; }
  // Asked to fix something, or told the game or mods do not work: it tries by itself and says what it did.
  const broken = BROKEN.test(text) && ABOUT_GAME.test(text);
  const wantsFix = (FIX.test(text) || ASK_FIX.test(text)) && (FIX_WHAT.test(text) || ABOUT_GAME.test(text));
  if (text && words <= 24 && (broken || wantsFix) && !HOW.test(text)) {
    working?.(polish ? 'Sprawdzam mody, crash i Javę… chwilka.' : 'Looking at your mods, the last crash and Java… one moment.');
    return actions.fixMods(polish, broken).catch(() => polish ? 'Próbowałem, ale coś poszło nie tak. Zajrzyj do zakładki Mods.' : 'I tried, but something went wrong. Have a look at the Mods tab.');
  }
  if (!text || words > 14 || QUESTION.test(text)) return undefined;
  if (PLAY.test(text) && !/\b(tab|page|zak[łl]adk)/.test(text)) {
    actions.play();
    return polish ? 'Już odpalam grę!' : 'On it, starting the game!';
  }
  if (GO.test(text) || /\b(tab|page)\b|zak[łl]adk|stron/.test(text)) {
    const page = PAGES.find(([pattern]) => pattern.test(text));
    if (page) {
      actions.setPage(page[1]);
      return polish ? `Proszę, ${page[3]}.` : `Here you go: ${page[2]}.`;
    }
  }
  return undefined;
}
