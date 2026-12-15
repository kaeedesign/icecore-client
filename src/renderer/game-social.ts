// The Friends page in the game asks the launcher, and the launcher does it the way its own friends panel does: the
// list, the chats, GIFs, emoji, voice messages and invites. The game draws everything itself; it never signs in.
import { loadFace } from './community';
import { playAddSynth, playPanelSwoosh, playUiClick } from './island-sound';
import { emojiCategories } from './emojis';
import { micConstraints } from './mic';

type Args = Record<string, unknown>;
const request = <T>(method: 'GET' | 'POST', path: string, body?: unknown) => window.launcher.communityRequest(method, path, body) as Promise<T>;
const uuidOf = (value: unknown) => { const uuid = String(value ?? '').replace(/-/g, '').toLowerCase(); if (!/^[0-9a-f]{32}$/.test(uuid)) throw new Error('Unknown player.'); return uuid; };

let me: { uuid: string; name: string } | undefined;
type Friend = { uuid: string; name: string; online: boolean; status: string; lastSeen: number | null; activity?: { version: string; loader?: string; server?: string }; hosting?: { world: string; version: string } };

/** Friends, who is playing what, and whether the player hosts a world (then friends can be invited). */
async function friends() {
  me ??= await request<{ uuid: string; name: string }>('GET', '/v1/me').then((answer) => ({ uuid: answer.uuid, name: answer.name })).catch(() => undefined);
  const data = await request<{ friends: Friend[]; incoming: Array<{ uuid: string; name: string }>; outgoing?: Array<{ uuid: string; name: string }> }>('GET', '/v1/friends');
  const hosting = await window.launcher.hostingState().then((value) => value.state.status === 'running').catch(() => false);
  return {
    me: me ?? null, hosting, incoming: data.incoming.length,
    requests: data.incoming.map((person) => ({ uuid: person.uuid, name: person.name })),
    sent: (data.outgoing ?? []).map((person) => ({ uuid: person.uuid, name: person.name })),
    friends: data.friends.map((friend) => ({ uuid: friend.uuid, name: friend.name, online: friend.online, status: friend.status, lastSeen: friend.lastSeen, activity: friend.activity ?? null, hosting: friend.hosting ?? null })),
  };
}

type Direct = { id: number; mine: boolean; text: string; gif?: string | null; voice?: { url: string; seconds: number } | null; created: number };
async function messages(args: Args) {
  const { messages: list } = await request<{ messages: Direct[] }>('GET', `/v1/messages/${uuidOf(args.uuid)}`);
  return { messages: list.map((message) => ({ id: message.id, mine: message.mine, text: message.text ?? '', gif: message.gif ?? null, voice: message.voice ?? null, created: message.created })) };
}

async function send(args: Args) {
  const text = String(args.text ?? '').trim().slice(0, 500);
  const gif = typeof args.gif === 'string' && args.gif ? args.gif : undefined;
  if (!text && !gif) throw new Error('Write something first.');
  return request('POST', '/v1/messages', { to: uuidOf(args.uuid), text, ...(gif ? { gif } : {}) });
}

async function gifs(args: Args) {
  const query = String(args.q ?? '').slice(0, 100);
  const offset = Math.max(0, Math.min(999, Number(args.offset) || 0));
  return request('GET', `/v1/gifs?q=${encodeURIComponent(query)}&offset=${offset}`);
}

// ---- Voice messages: recorded with the island's microphone, sent like in the launcher.
let recording: { uuid: string; recorder: MediaRecorder; stream: MediaStream; chunks: Blob[]; started: number; peak: () => number; done: () => void } | undefined;
async function voiceStart(args: Args) {
  const uuid = uuidOf(args.uuid);
  if (recording) throw new Error('Already recording.');
  let stream: MediaStream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: micConstraints() }); } catch { throw new Error('The microphone is not available.'); }
  const meter = new AudioContext();
  const analyser = meter.createAnalyser();
  analyser.fftSize = 1024;
  meter.createMediaStreamSource(stream).connect(analyser);
  const samples = new Float32Array(analyser.fftSize);
  let peak = 0;
  const listen = setInterval(() => { analyser.getFloatTimeDomainData(samples); for (const sample of samples) peak = Math.max(peak, Math.abs(sample)); }, 50);
  const chunks: Blob[] = [];
  const recorder = new MediaRecorder(stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 48_000 });
  recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
  const limit = setTimeout(() => void voiceStop({ cancel: false }).catch(() => undefined), 60_000);
  recording = { uuid, recorder, stream, chunks, started: Date.now(), peak: () => peak, done: () => { clearInterval(listen); clearTimeout(limit); void meter.close(); } };
  recorder.start();
  return { ok: true };
}
async function voiceStop(args: Args) {
  const current = recording;
  if (!current) return { sent: false };
  recording = undefined;
  await new Promise<void>((resolve) => { current.recorder.onstop = () => resolve(); if (current.recorder.state === 'recording') current.recorder.stop(); else resolve(); });
  current.done();
  current.stream.getTracks().forEach((track) => track.stop());
  if (args.cancel) return { sent: false };
  const seconds = Math.min(60, Math.round((Date.now() - current.started) / 1000));
  if (seconds < 1) throw new Error('Too short: say something, then press it again.');
  if (current.peak() < 0.02) throw new Error('Nothing could be heard, so it was not sent.');
  const bytes = new Uint8Array(await new Blob(current.chunks, { type: 'audio/webm' }).arrayBuffer());
  await window.launcher.sendVoiceMessage(current.uuid, seconds, bytes);
  return { sent: true };
}

let playing: HTMLAudioElement | undefined;
async function voicePlay(args: Args) {
  playing?.pause();
  playing = undefined;
  if (args.stop) return { ok: true };
  const bytes = await window.launcher.readVoiceMessage(String(args.url ?? ''));
  const audio = new Audio(URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'audio/webm' })));
  playing = audio;
  audio.addEventListener('ended', () => { if (playing === audio) playing = undefined; URL.revokeObjectURL(audio.src); });
  await audio.play();
  return { ok: true };
}

async function invite(args: Args) {
  await request('POST', '/v1/hosting/invite', { to: uuidOf(args.uuid) });
  return { ok: true };
}

/** A face as a 32x32 PNG (with the hat layer), base64. */
async function face(args: Args) {
  const image = await loadFace(uuidOf(args.uuid));
  if (!image) return { png: '' };
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 32;
  const context = canvas.getContext('2d');
  if (!context) return { png: '' };
  context.imageSmoothingEnabled = false;
  context.drawImage(image, 8, 8, 8, 8, 0, 0, 32, 32);
  if (image.height >= 64) context.drawImage(image, 40, 8, 8, 8, 0, 0, 32, 32);
  return { png: canvas.toDataURL('image/png').split(',')[1] };
}

/** Emoji drawn the way Windows draws them, in colour, as PNGs: the game's fonts have none. */
function emoji(args: Args) {
  const list = (Array.isArray(args.list) ? args.list : []).slice(0, 80).map(String).filter((item) => item.length <= 16);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 72;
  const context = canvas.getContext('2d');
  const result: Record<string, string> = {};
  if (!context) return { emoji: result };
  for (const item of list) {
    context.clearRect(0, 0, 72, 72);
    context.font = '58px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(item, 36, 40);
    result[item] = canvas.toDataURL('image/png').split(',')[1];
  }
  return { emoji: result };
}

const OPS: Record<string, (args: Args) => unknown> = {
  friends, messages, send, gifs, invite, face, emoji,
  unsend: (args) => request('POST', `/v1/dm/${Math.max(0, Number(args.id) || 0)}/delete`),
  emojiList: () => ({ categories: emojiCategories() }),
  voiceStart, voiceStop, voicePlay,
  // The same requests as the launcher's friends panel.
  friendAdd: (args) => request('POST', '/v1/friends/add', { name: String(args.name ?? '').trim().slice(0, 16) }),
  friendAccept: (args) => request('POST', '/v1/friends/accept', { uuid: uuidOf(args.uuid) }),
  friendDecline: (args) => request('POST', '/v1/friends/decline', { uuid: uuidOf(args.uuid) }),
  friendRemove: (args) => request('POST', '/v1/friends/remove', { uuid: uuidOf(args.uuid) }),
  // The launcher's own sounds for the friends panel, played by the launcher so they sound the same.
  sound: (args) => {
    const opening = Boolean(args.opening);
    if (args.name === 'panel') playPanelSwoosh(opening);
    else if (args.name === 'add') playAddSynth(opening);
    else playUiClick();
    return { ok: true };
  },
};

export function startGameSocial() {
  (window as unknown as { __icecoreSocial: (op: string, args: Args) => Promise<unknown> }).__icecoreSocial = async (op, args) => {
    const run = OPS[op];
    if (!run) return { error: 'Unknown request.' };
    try { return { value: await run(args ?? {}) }; } catch (error) { return { error: error instanceof Error ? error.message : String(error) }; }
  };
}

// ---- Asked out loud: "czy jey gra w coś? jak nie to go zaproś", "invite Steve", "is Alex online?" ------------------
/** How a name sounds, so "jey", "jeyie" and "Jey_07" meet: Polish and English spellings folded together. */
function sound(text: string) {
  return text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l')
    .replace(/[^a-z]/g, '').replace(/dz|dzi/g, 'j').replace(/y/g, 'i').replace(/w/g, 'v').replace(/ch/g, 'h').replace(/ph/g, 'f')
    .replace(/ck|c|q/g, 'k').replace(/x/g, 'ks').replace(/ie$|ei$|ii$/g, 'i').replace(/(.)\1+/g, '$1');
}
function distance(left: string, right: string) {
  let row = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 1; i <= left.length; i++) {
    const next = [i];
    for (let j = 1; j <= right.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (left[i - 1] === right[j - 1] ? 0 : 1));
    row = next;
  }
  return row[right.length];
}
const FILLER = new Set(['czy', 'jak', 'nie', 'to', 'go', 'ja', 'mi', 'weź', 'wez', 'zaproś', 'zapros', 'gra', 'grac', 'grać', 'coś', 'cos', 'w', 'na', 'is', 'the', 'him', 'her', 'them', 'invite', 'playing', 'online', 'if', 'not', 'then', 'jest', 'teraz', 'now', 'and', 'i', 'a', 'he', 'she', 'does', 'do', 'play', 'something', 'anything']);
/** The friend whose name sounds most like a word (or two) that was said. */
function heardFriend(text: string, list: Friend[]) {
  const words = text.split(/\s+/).filter((word) => word && !FILLER.has(word.replace(/[^\p{L}]/gu, '')));
  const pieces = [...words, ...words.slice(0, -1).map((word, index) => word + words[index + 1])].map(sound).filter((piece) => piece.length >= 2);
  let best: { friend: Friend; score: number } | undefined;
  for (const friend of list) {
    const name = sound(friend.name.replace(/[\d_]+/g, ' ').trim() || friend.name);
    if (!name) continue;
    for (const piece of pieces) {
      // Polish endings fall off ("Szymona", "Szymonowi" is Szymon), and a nick may wrap the name ("xXSzymonXx").
      const stem = piece.replace(/(owi|ego|emu|em|om|a|u|ie|i)$/, '');
      const inside = stem.length >= 4 && name.includes(stem);
      const score = inside ? 0.1 : distance(piece, name) / Math.max(name.length, piece.length) - (piece.length >= 3 && name.startsWith(piece) ? 0.15 : 0) - (friend.online ? 0.02 : 0);
      if (!best || score < best.score) best = { friend, score };
    }
  }
  return best && best.score <= 0.38 ? best.friend : undefined;
}
const INVITE = /zapro[sś]|zaprosz|invite|wbij|zawo[łl]aj|ask .* to (join|play)/;
const STATUS = /\b(czy|is|does|what is|co)\b.*\b(gra|grają|playing|play|online|robi|doing|jest)\b|\bgra w co[sś]|\bonline\b/;
const ONLY_IF_FREE = /jak nie|je[sś]li nie|je[zż]eli nie|if not|if (he|she|they)('s| is| are)? not/;

/** Answers about a friend and invites them; nothing when it was not about a friend. */
export async function islandFriend(text: string, polish: boolean): Promise<string | undefined> {
  const wantsInvite = INVITE.test(text);
  if (!wantsInvite && !STATUS.test(text)) return undefined;
  let data: Friend[];
  try { data = (await request<{ friends: Friend[] }>('GET', '/v1/friends')).friends; } catch { return wantsInvite ? (polish ? 'Nie mogę teraz sprawdzić znajomych. Zaloguj się w Community.' : 'I can\'t check your friends right now. Sign in to Community.') : undefined; }
  const friend = heardFriend(text, data);
  if (!friend) return wantsInvite ? (polish ? 'Nie wiem, kogo masz na myśli. Powiedz jego nick jeszcze raz?' : 'I\'m not sure who you mean. Say their name again?') : undefined;
  const playing = friend.online && friend.activity ? (friend.activity.server ?? `Minecraft ${friend.activity.version}`) : '';
  const now = friend.hosting ? (polish ? `${friend.name} hostuje swój świat „${friend.hosting.world}”` : `${friend.name} is hosting "${friend.hosting.world}"`)
    : playing ? (polish ? `${friend.name} gra teraz na ${playing}` : `${friend.name} is playing ${playing}`)
    : friend.online ? (polish ? `${friend.name} jest online, ale w nic nie gra` : `${friend.name} is online but not playing`)
    : (polish ? `${friend.name} jest offline` : `${friend.name} is offline`);
  if (!wantsInvite) return now + '.';
  if (ONLY_IF_FREE.test(text) && (playing || friend.hosting)) return polish ? `${now}, więc nie zapraszam.` : `${now}, so I won't invite them.`;
  const hosting = await window.launcher.hostingState().then((value) => value.state.status === 'running').catch(() => false);
  const lead = STATUS.test(text) || !friend.online ? now + '. ' : '';
  if (hosting) {
    try { await request('POST', '/v1/hosting/invite', { to: friend.uuid }); } catch (error) { return lead + (polish ? 'Nie wyszło z zaproszeniem: ' : 'The invite did not go through: ') + (error instanceof Error ? error.message : String(error)); }
    return lead + (polish ? `Wysłałem ${friend.name} zaproszenie do twojego świata!` : `Sent ${friend.name} an invite to your world!`);
  }
  // Playing on a server: the friend gets a message with where to come.
  const game = await window.launcher.gameActivity().catch(() => null);
  if (game?.server) {
    await request('POST', '/v1/messages', { to: friend.uuid, text: `Wbijaj do mnie! Gram na ${game.server} (Minecraft ${game.version}).` }).catch(() => undefined);
    return lead + (polish ? `Napisałem do ${friend.name}, żeby wbijał na ${game.server}.` : `Told ${friend.name} to join you on ${game.server}.`);
  }
  return lead + (polish ? 'Żeby kogoś zaprosić, odpal najpierw swój świat w Hosting albo wejdź na serwer.' : 'To invite someone, start your world in Hosting or join a server first.');
}
