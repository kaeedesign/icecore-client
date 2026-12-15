// The language the player talks to the island in. Whisper says which one it heard; otherwise (Windows' guess, the
// server) it is worked out from the words. The island answers in it, and its own little lines ("I'm listening…",
// "Thinking") follow the language the player used last.
import { HEARING_LANGUAGES, hearingLanguage } from './island-brain';

export type Language = 'en' | 'pl' | 'de' | 'es' | 'fr' | 'it' | 'pt' | 'nl' | 'cs' | 'uk' | 'ru' | 'tr';
const KNOWN = new Set(HEARING_LANGUAGES.map(([id]) => id).filter((id) => id !== 'auto'));
const KEY = 'islandSpoke';

/** The language the player spoke last (English until they say something). */
export function spokenLanguage(): Language {
  const picked = hearingLanguage();
  if (picked !== 'auto' && KNOWN.has(picked)) return picked as Language;
  try { const saved = localStorage.getItem(KEY); if (saved && KNOWN.has(saved)) return saved as Language; } catch { /* English. */ }
  return 'en';
}
/** The language to tell Whisper before it listens: the player's pick, else the one they spoke last, else Windows'.
 * Left to guess by itself, Whisper takes Polish said over game sound for English and writes nonsense. */
export function hearingHint(): string | undefined {
  const picked = hearingLanguage();
  if (picked !== 'auto' && KNOWN.has(picked)) return picked;
  try { const saved = localStorage.getItem(KEY); if (saved && KNOWN.has(saved)) return saved; } catch { /* Windows' language below. */ }
  const system = (navigator.language || '').slice(0, 2).toLowerCase();
  return KNOWN.has(system) ? system : undefined;
}
export function rememberLanguage(language: string) {
  if (!KNOWN.has(language)) return;
  try { localStorage.setItem(KEY, language); } catch { /* Not kept. */ }
}

/** Which language these words are in: the player's own pick first, then letters and common words. */
export function languageOf(text: string): Language {
  const picked = hearingLanguage();
  if (picked !== 'auto' && KNOWN.has(picked)) return picked as Language;
  const said = ` ${text.toLowerCase()} `;
  const has = (pattern: RegExp) => pattern.test(said);
  if (has(/[іїєґ]/)) return 'uk';
  if (has(/[а-яё]/)) return has(/\s(як|що|чому|де|коли|зробити|будь|привіт|дякую|мені|можеш|скажи)\s/) ? 'uk' : 'ru';
  if (has(/[ąćęłńśźż]/)) return 'pl';
  if (has(/[ěřůť]/)) return 'cs';
  if (has(/[ğış]/)) return 'tr';
  if (has(/[ãõ]/)) return 'pt';
  if (has(/[ñ¿¡]/)) return 'es';
  if (has(/ß|[äöü]/)) return 'de';
  const words: Array<[Language, RegExp]> = [
    ['pl', /\s(jak|co|czy|jest|nie|dlaczego|czemu|gdzie|kiedy|zrob|powiedz|siema|czesc|dzieki|jaki|jaka|mam|masz|ty|mnie|sie|to|mi|prosze|otw[oó]rz|pokaz|zr[oó]b|skiny|mody|zak[lł]adk\w*|ustawienia|galeri\w*)\s/],
    ['de', /\s(ich|und|nicht|wie|was|ist|bitte|warum|wo|kannst|du|mir|das|ein|eine)\s/],
    ['es', /\s(que|como|por|hola|es|el|la|los|las|puedes|quiero|donde|gracias|tengo)\s/],
    ['fr', /\s(je|tu|est|que|pourquoi|comment|bonjour|merci|peux|le|les|une|avec|moi)\s/],
    ['it', /\s(ciao|come|perch[eé]|sono|che|grazie|puoi|voglio|dove|il|gli|della)\s/],
    ['pt', /\s(ol[aá]|como|voc[eê]|obrigad[oa]|n[aã]o|quero|onde|est[aá]|pode)\s/],
    ['nl', /\s(ik|het|een|niet|wat|hoe|waarom|kun|jij|bedankt|hallo|mij)\s/],
    ['cs', /\s(jak|co|je|nen[ií]|pro[cč]|kde|ahoj|d[ií]ky|m[uů][zž]e[sš])\s/],
    ['tr', /\s(merhaba|nas[ıi]l|ne|neden|nerede|te[sş]ekk[üu]r|ben|sen|bu)\s/],
  ];
  let best: Language = 'en';
  let most = 0;
  for (const [language, pattern] of words) {
    const count = (said.match(new RegExp(pattern.source, 'g')) ?? []).length;
    if (count > most) { most = count; best = language; }
  }
  return best;
}

/** For the AI: the language by its English name, so a small model knows what to write. */
export const LANGUAGE_NAMES: Record<Language, string> = {
  en: 'English', pl: 'Polish (po polsku)', de: 'German (auf Deutsch)', es: 'Spanish (en español)', fr: 'French (en français)', it: 'Italian (in italiano)',
  pt: 'Portuguese (em português)', nl: 'Dutch (in het Nederlands)', cs: 'Czech (česky)', uk: 'Ukrainian (українською)', ru: 'Russian (по-русски)', tr: 'Turkish (Türkçe)',
};

type Line = 'listening' | 'listeningText' | 'thinking' | 'thinkingText' | 'sorry' | 'sorryText';
const LINES: Record<Language, Record<Line, string>> = {
  en: { listening: 'I’m listening…', listeningText: 'Ask me anything.', thinking: 'Hmm…', thinkingText: 'Thinking.', sorry: 'Sorry?', sorryText: 'I couldn’t catch that. Try again a bit closer to the mic.' },
  pl: { listening: 'Słucham…', listeningText: 'Pytaj, o co chcesz.', thinking: 'Hmm…', thinkingText: 'Myślę.', sorry: 'Słucham?', sorryText: 'Nie dosłyszałam. Spróbuj jeszcze raz, bliżej mikrofonu.' },
  de: { listening: 'Ich höre zu…', listeningText: 'Frag mich alles.', thinking: 'Hmm…', thinkingText: 'Ich denke nach.', sorry: 'Wie bitte?', sorryText: 'Das habe ich nicht verstanden. Versuch es näher am Mikro.' },
  es: { listening: 'Te escucho…', listeningText: 'Pregúntame lo que sea.', thinking: 'Mmm…', thinkingText: 'Pensando.', sorry: '¿Perdón?', sorryText: 'No lo entendí. Prueba otra vez más cerca del micro.' },
  fr: { listening: 'Je t’écoute…', listeningText: 'Demande-moi ce que tu veux.', thinking: 'Hmm…', thinkingText: 'Je réfléchis.', sorry: 'Pardon ?', sorryText: 'Je n’ai pas compris. Réessaie plus près du micro.' },
  it: { listening: 'Ti ascolto…', listeningText: 'Chiedimi quello che vuoi.', thinking: 'Mmm…', thinkingText: 'Sto pensando.', sorry: 'Come?', sorryText: 'Non ho capito. Riprova più vicino al microfono.' },
  pt: { listening: 'Estou ouvindo…', listeningText: 'Pergunte o que quiser.', thinking: 'Hmm…', thinkingText: 'Pensando.', sorry: 'Como?', sorryText: 'Não entendi. Tente de novo mais perto do microfone.' },
  nl: { listening: 'Ik luister…', listeningText: 'Vraag maar raak.', thinking: 'Hmm…', thinkingText: 'Even denken.', sorry: 'Sorry?', sorryText: 'Dat verstond ik niet. Probeer het dichter bij de microfoon.' },
  cs: { listening: 'Poslouchám…', listeningText: 'Ptej se na cokoli.', thinking: 'Hmm…', thinkingText: 'Přemýšlím.', sorry: 'Prosím?', sorryText: 'Nerozuměla jsem. Zkus to blíž u mikrofonu.' },
  uk: { listening: 'Слухаю…', listeningText: 'Питай що завгодно.', thinking: 'Хм…', thinkingText: 'Думаю.', sorry: 'Перепрошую?', sorryText: 'Я не розчула. Спробуй ближче до мікрофона.' },
  ru: { listening: 'Слушаю…', listeningText: 'Спрашивай что угодно.', thinking: 'Хм…', thinkingText: 'Думаю.', sorry: 'Что-что?', sorryText: 'Я не расслышала. Попробуй ближе к микрофону.' },
  tr: { listening: 'Dinliyorum…', listeningText: 'Bana her şeyi sorabilirsin.', thinking: 'Hmm…', thinkingText: 'Düşünüyorum.', sorry: 'Efendim?', sorryText: 'Anlayamadım. Mikrofona biraz daha yakın dene.' },
};
/** One of the island's own little lines, in the language the player used last. */
export const islandLine = (line: Line, language: Language = spokenLanguage()) => LINES[language][line];
