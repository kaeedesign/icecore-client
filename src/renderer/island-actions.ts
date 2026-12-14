// Things the island does when asked out loud, before (and instead of) its AI answering: "take me to the skins tab",
// "start the game", "fix that mod for me". English and Polish. Only launcher actions that can be undone.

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

/** A question about how to do something is answered, not done. */
const QUESTION = /^(how|why|what|where|when|can i|is it|jak|dlaczego|czemu|co |gdzie|kiedy|czy)\b/;

/** Does what was said, when it is something the launcher can do; the reply, or nothing when it was not. */
export async function islandAction(said: string, polish: boolean, working?: (text: string) => void): Promise<string | undefined> {
  if (!actions) return undefined;
  const text = said.toLowerCase().replace(/[.,!?]/g, ' ').replace(/\s+/g, ' ').trim();
  const words = text.split(' ').length;
  // Before the question check: "can you clip that?" / "czy możesz to zaklipować?" is a request too.
  // Heard with the words split wrong ("klip ujto", "zak lipuj") it is still a clip.
  const squashed = text.replace(/ /g, '');
  if (text && words <= 10 && (CLIP.test(text) || CLIP_SQUASHED.test(squashed)) && !/\b(how|jak)\b/.test(text)) return islandClip(polish);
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
