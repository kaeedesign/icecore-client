import { createPrivateKey, sign } from 'node:crypto';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { app, safeStorage, shell, type BrowserWindow } from 'electron';
import { getSelectedAccountId, getSelectedMinecraftCredential, getSettings } from './state';

/** The server every player uses. An administrator can try another address in Community. */
const defaultServerUrl = 'https://icecore-community.icecore-launcher.workers.dev';

type Session = { accountId: string; server: string; token: string };

const allowedRequests: Array<[string, RegExp]> = [
  ['GET', /^\/v1\/me$/],
  ['GET', /^\/v1\/friends$/],
  ['POST', /^\/v1\/friends\/(add|accept|decline|remove)$/],
  ['POST', /^\/v1\/presence$/],
  ['POST', /^\/v1\/hosting\/(open|close|join|name|invite)$/],
  ['POST', /^\/v1\/messages$/],
  ['POST', /^\/v1\/island\/talk$/],
  ['GET', /^\/v1\/(inbox|messages\/[0-9a-f]{32})$/],
  ['GET', /^\/v1\/gifs\?q=[^&#]{0,180}&offset=\d{1,3}$/],
  ['GET', /^\/v1\/hosting\/(joins|name)$/],
  ['GET', /^\/v1\/quests$/],
  ['POST', /^\/v1\/quests\/claim$/],
  ['GET', /^\/v1\/shop$/],
  ['POST', /^\/v1\/card\/picture$/],
  ['POST', /^\/v1\/shop\/(buy|equip|items|items\/change|background)$/],
  ['GET', /^\/v1\/groups(\?search=[^&#]{0,200})?$/],
  ['POST', /^\/v1\/groups$/],
  ['GET', /^\/v1\/groups\/[0-9a-f]{16}$/],
  ['POST', /^\/v1\/groups\/[0-9a-f]{16}\/(join|leave|show|delete|edit|invite|accept|remove|picture|ranks|rank)$/],
  ['GET', /^\/v1\/chat\/(community|[0-9a-f]{16})(\?after=\d{1,12})?$/],
  ['POST', /^\/v1\/chat\/(community|[0-9a-f]{16})$/],
  ['POST', /^\/v1\/messages\/\d{1,12}\/(delete|report)$/],
  ['POST', /^\/v1\/dm\/\d{1,12}\/delete$/],
  ['POST', /^\/v1\/admin\/(ban|staff|punish|resolve)$/],
  ['GET', /^\/v1\/admin\/(players|player\?q=[^\s/]{1,80})$/],
  ['POST', /^\/v1\/players\/report$/],
  ['GET', /^\/v1\/admin\/staff$/],
  ['GET', /^\/v1\/admin\/reports$/],
  ['GET', /^\/v1\/feed\?sort=(hot|new|top)&page=\d{1,2}$/],
  ['GET', /^\/v1\/posts\/(community|[0-9a-f]{16})\?sort=(hot|new|top)&page=\d{1,2}$/],
  ['POST', /^\/v1\/posts\/(community|[0-9a-f]{16})$/],
  ['GET', /^\/v1\/post\/\d{1,12}$/],
  ['POST', /^\/v1\/post\/\d{1,12}\/(vote|comment|delete|pin|lock|report)$/],
  ['POST', /^\/v1\/comment\/\d{1,12}\/(vote|delete|report)$/],
  ['POST', /^\/v1\/gifts$/],
  ['GET', /^\/v1\/builds\/week$/],
  ['GET', /^\/v1\/friends\/[0-9a-f]{32}\/history$/],
  ['GET', /^\/v1\/pins\?place=[^&#]{2,240}$/],
  ['POST', /^\/v1\/pins$/],
  ['POST', /^\/v1\/pins\/\d{1,12}\/remove$/],
];

let session: Session | undefined;
let sessionLoaded = false;
let signingIn: { accountId: string; server: string; promise: Promise<Session> } | undefined;

const sessionPath = () => join(app.getPath('userData'), 'community-session.bin');
const serverUrl = () => getSettings().communityServerUrl || defaultServerUrl;

export const isCommunityConfigured = () => Boolean(serverUrl());

/** The dev log of every launcher update, kept next to the installers (npm run release puts it there). */
export async function fetchDevlog(): Promise<unknown[] | null> {
  try {
    const answer = await fetch(`${defaultServerUrl}/updates/devlog.json`, { cache: 'no-store', signal: AbortSignal.timeout(6000) });
    if (!answer.ok) return null;
    const list = await answer.json() as unknown;
    return Array.isArray(list) ? list.slice(0, 200) : null;
  } catch { return null; }
}
/** The signed-in Community session, for the live connection (community-live.ts). */
export const communitySession = (window: BrowserWindow) => getSession(window);

class ServerError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

async function send(server: string, method: string, path: string, body?: unknown, token?: string, extra: Record<string, string> = {}, timeout?: number): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(server + path, {
      method,
      redirect: 'error',
      headers: { ...extra, ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body === undefined ? {} : { 'Content-Type': body instanceof Uint8Array ? 'application/octet-stream' : 'application/json' }) },
      body: body === undefined ? undefined : body instanceof Uint8Array ? body as Uint8Array<ArrayBuffer> : JSON.stringify(body),
      signal: AbortSignal.timeout(timeout ?? (body instanceof Uint8Array ? 90000 : 20000)),
    });
  } catch {
    throw new Error('The Community server cannot be reached.');
  }
  const value = await response.json().catch(() => undefined) as { error?: unknown } | undefined;
  if (!response.ok) throw new ServerError(response.status, typeof value?.error === 'string' ? value.error : `The Community server answered with an error (${response.status}).`);
  return value;
}

async function loadSession() {
  if (sessionLoaded) return;
  sessionLoaded = true;
  try {
    if (safeStorage.isEncryptionAvailable()) session = JSON.parse(safeStorage.decryptString(await readFile(sessionPath()))) as Session;
  } catch {
    session = undefined;
  }
}

const pemBody = (value: unknown) => String(value ?? '').replace(/-----[A-Z ]+-----/g, '').replace(/\s+/g, '');

async function fromMojang(url: string, init?: RequestInit): Promise<any> {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(15000) }).catch(() => undefined);
  if (response?.status === 429) throw new Error('Minecraft is busy. Wait a minute and try again.');
  if (response?.status !== 200) throw new Error('Minecraft could not confirm your account.');
  return response.json();
}

/**
 * Proves the account with the certificate Mojang gives every player. The access token only goes to Mojang and the
 * private key never leaves this computer; the Community server gets a signature and the player's public profile.
 */
async function signIn(window: BrowserWindow, server: string, accountId: string): Promise<Session> {
  const credential = await getSelectedMinecraftCredential(window);
  if (credential.accountId !== accountId) throw new Error('The account changed. Try again.');
  const uuid = credential.profile.id.replaceAll('-', '').toLowerCase();
  const [certificate, profile] = await Promise.all([
    fromMojang('https://api.minecraftservices.com/player/certificates', { method: 'POST', headers: { Authorization: `Bearer ${credential.accessToken}`, 'Content-Type': 'application/json' } }),
    fromMojang(`https://sessionserver.mojang.com/session/minecraft/profile/${uuid}?unsigned=false`, { cache: 'no-store' }),
  ]);
  const textures = profile?.properties?.find((property: { name?: string }) => property.name === 'textures');
  // Mojang labels the key "RSA PRIVATE KEY", but the content is PKCS#8.
  const privateKey = createPrivateKey({ key: Buffer.from(pemBody(certificate?.keyPair?.privateKey), 'base64'), format: 'der', type: 'pkcs8' });
  const { challenge } = await send(server, 'POST', '/v1/auth/challenge') as { challenge?: string };
  if (!/^[0-9a-f]{40}$/.test(challenge ?? '')) throw new Error('The Community server sent an invalid answer.');
  const { token } = await send(server, 'POST', '/v1/auth/verify', {
    challenge,
    uuid,
    expires: Date.parse(certificate.expiresAt),
    key: pemBody(certificate.keyPair.publicKey),
    keySignature: certificate.publicKeySignatureV2,
    signature: sign('sha256', Buffer.from(`icecore-community sign-in ${new URL(server).origin} ${challenge}`), privateKey).toString('base64'),
    textures: textures?.value,
    texturesSignature: textures?.signature,
  }) as { token?: string };
  if (!/^[0-9a-f]{64}$/.test(token ?? '')) throw new Error('The Community server sent an invalid answer.');
  session = { accountId, server, token: token! };
  if (safeStorage.isEncryptionAvailable()) await writeFile(sessionPath(), safeStorage.encryptString(JSON.stringify(session)));
  return session;
}

async function getSession(window: BrowserWindow) {
  const server = serverUrl();
  if (!server) throw new Error('Community is not set up yet.');
  const accountId = getSelectedAccountId();
  if (!accountId) throw new Error('Sign in to your Minecraft account first.');
  await loadSession();
  if (session?.accountId === accountId && session.server === server) return session;
  if (signingIn?.accountId === accountId && signingIn.server === server) return signingIn.promise;
  const promise = signIn(window, server, accountId);
  const attempt = { accountId, server, promise };
  signingIn = attempt;
  return promise.finally(() => { if (signingIn === attempt) signingIn = undefined; });
}

async function authorized(window: BrowserWindow, method: string, path: string, body?: unknown, extra?: Record<string, string>, timeout?: number) {
  const current = await getSession(window);
  try {
    return await send(current.server, method, path, body, current.token, extra, timeout);
  } catch (error) {
    if (!(error instanceof ServerError) || error.status !== 401) throw error;
    if (session === current) {
      session = undefined;
      await rm(sessionPath(), { force: true });
    }
    const renewed = await getSession(window);
    return send(renewed.server, method, path, body, renewed.token, extra, timeout);
  }
}

export function communityRequest(window: BrowserWindow, method: unknown, path: unknown, body: unknown) {
  if (typeof method !== 'string' || typeof path !== 'string' || !allowedRequests.some(([verb, pattern]) => verb === method && pattern.test(path))) throw new Error('Unknown Community request.');
  // Whoever does not share their game status looks offline to friends.
  if (path === '/v1/presence' && !getSettings().shareStatus && !(body as { offline?: unknown } | undefined)?.offline) return Promise.resolve({});
  return authorized(window, method, path, method === 'POST' ? body ?? {} : undefined);
}

// ---- Install codes: an .icepack kept on the server, installed by anyone who types its code.

export type PackCodeInfo = { code: string; name: string; minecraft: string; loader: 'fabric' | 'forge' | 'neoforge'; mods: number; size: number; installs: number; author: string };
const MAX_CODE_PACK = 8 * 1024 * 1024;

/** "k7qm-2xpa" and "K7QM2XPA" are the same code. There is no O, 0, I or 1, so they cannot be mixed up. */
function packCode(value: unknown) {
  const code = String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/.test(code)) throw new Error('An install code has 8 letters and digits.');
  return code;
}

/** Puts a pack on the server and answers with its code. Needs a signed-in Minecraft account. */
export async function shareIcepack(window: BrowserWindow, data: Uint8Array) {
  const { code } = await authorized(window, 'POST', '/v1/packs', data) as { code?: unknown };
  return packCode(code);
}

/** Mods found on CurseForge by fingerprint, through the server (which holds the CurseForge key). */
export async function curseForgeByFingerprint(window: BrowserWindow, fingerprints: number[]) {
  const { files } = await authorized(window, 'POST', '/v1/curseforge/fingerprints', { fingerprints }) as { files?: Array<{ fingerprint: number; name: string; size: number; sha1: string; url: string | null }> };
  return Array.isArray(files) ? files : [];
}

/** What a code installs. Works without signing in. */
export async function icepackCodeInfo(value: unknown) {
  const code = packCode(value);
  return await send(serverUrl(), 'GET', `/v1/packs/${code}`) as PackCodeInfo;
}

export async function downloadIcepackCode(value: unknown) {
  const code = packCode(value);
  const response = await fetch(`${serverUrl()}/v1/packs/${code}/file`, { redirect: 'error', signal: AbortSignal.timeout(60000) }).catch(() => undefined);
  if (!response) throw new Error('The Community server cannot be reached.');
  if (response.status === 404) throw new Error('There is no pack with that code.');
  if (!response.ok || !response.body) throw new Error(`The pack could not be downloaded (${response.status}).`);
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    if (size > MAX_CODE_PACK) throw new Error('The pack is too large.');
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

/** Sends a picture to the server, which checks it and answers with its name. */
export async function uploadCommunityPicture(window: BrowserWindow, bytes: unknown) {
  if (!(bytes instanceof Uint8Array) || bytes.length > 4 * 1024 * 1024) throw new Error('Choose a file up to 4 MB.');
  const { file } = await authorized(window, 'POST', '/v1/upload', bytes) as { file?: string };
  if (!/^[0-9a-f]{32}\.(jpg|gif)$/.test(file ?? '')) throw new Error('The Community server sent an invalid answer.');
  return file!;
}

/** A clip for a post: JPEG frames from it (the first is shown before it plays), then the MP4. The server checks the frames. */
export async function uploadCommunityClip(window: BrowserWindow, frames: Buffer[], video: Buffer) {
  const answer = await authorized(window, 'POST', '/v1/upload/clip', new Uint8Array(Buffer.concat([...frames, video])), { 'X-Clip-Frames': frames.map((frame) => frame.length).join(',') }, 600_000) as { file?: string };
  if (!/^[0-9a-f]{32}\.mp4$/.test(answer.file ?? '')) throw new Error('The Community server sent an invalid answer.');
  return answer.file!;
}

/** Turns an uploaded clip into a link whose page plays it inline in Discord, like Medal's. */
export async function shareCommunityClip(window: BrowserWindow, file: string, title: string, size: { width: number; height: number; seconds: number }) {
  const answer = await authorized(window, 'POST', '/v1/clips/share', { file, title, width: size.width, height: size.height, seconds: size.seconds, short: true }) as { url?: string };
  if (typeof answer.url !== 'string' || !/^https:\/\/[^\s/]+\/(clip\/[0-9a-f]{32}|c\/[a-zA-Z2-9]{8})$/.test(answer.url)) throw new Error('The Community server sent an invalid answer.');
  return answer.url;
}

/** A recorded voice message (WebM/Opus) to a friend. */
export async function sendVoiceMessage(window: BrowserWindow, to: unknown, seconds: unknown, bytes: unknown) {
  if (typeof to !== 'string' || !/^[0-9a-f]{32}$/.test(to)) throw new Error('Invalid friend.');
  const length = Math.round(Number(seconds));
  if (!(length >= 1 && length <= 60)) throw new Error('A voice message is 1 to 60 seconds long.');
  if (!(bytes instanceof Uint8Array) || bytes.length > 600_000) throw new Error('That voice message is too big.');
  return authorized(window, 'POST', '/v1/messages/voice?to=' + to + '&seconds=' + length, bytes);
}

/** A question said to the island (16 kHz WAV), turned into text on the server. */
export async function islandHear(window: BrowserWindow, bytes: unknown, language?: unknown) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 3_000 || bytes.length > 600_000) throw new Error('That recording could not be used.');
  if (String.fromCharCode(...bytes.subarray(0, 4)) !== 'RIFF') throw new Error('That recording could not be used.');
  const answer = await authorized(window, 'POST', '/v1/island/hear' + (typeof language === 'string' && /^[a-z]{2}$/.test(language) ? '?language=' + language : ''), bytes) as { heard?: unknown };
  return typeof answer.heard === 'string' ? answer.heard.slice(0, 300) : '';
}

/** The sound of a voice message, fetched here so the page never talks to the server itself. */
export async function readVoiceMessage(path: unknown) {
  if (typeof path !== 'string' || !/^\/voice\/[0-9a-f]{32}\.webm$/.test(path)) throw new Error('Invalid voice message.');
  const response = await fetch(serverUrl() + path, { redirect: 'error', signal: AbortSignal.timeout(30000) }).catch(() => undefined);
  if (!response?.ok) throw new Error('The voice message could not be loaded.');
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length > 600_000) throw new Error('The voice message is too big.');
  return bytes;
}

/** A model or texture for the shop (administrators only; the server checks). */
export async function uploadShopFile(window: BrowserWindow, kind: unknown, bytes: unknown) {
  if (kind !== 'model' && kind !== 'texture') throw new Error('Unknown file.');
  if (!(bytes instanceof Uint8Array) || bytes.length > 4 * 1024 * 1024) throw new Error('Choose a file up to 4 MB.');
  const answer = await authorized(window, 'POST', `/v1/shop/upload/${kind}`, bytes) as { file?: string; type?: string };
  if (!/^cosmetics\/[0-9a-f]{32}\.(bbmodel|gltf|glb|geo|png)$/.test(answer.file ?? '')) throw new Error('The Community server sent an invalid answer.');
  return { file: answer.file!, type: answer.type ?? '' };
}

/** Opens Stripe Checkout for a pack of IceCoins in the browser. */
export async function buyIceCoins(window: BrowserWindow, pack: unknown) {
  if (typeof pack !== 'string' || !/^coins-\d{1,6}$/.test(pack)) throw new Error('Unknown pack.');
  const { url } = await authorized(window, 'POST', '/v1/coins/checkout', { pack }) as { url?: string };
  const target = new URL(url ?? '');
  if (target.protocol !== 'https:' || target.hostname !== 'checkout.stripe.com') throw new Error('The Community server sent an unexpected payment address.');
  await shell.openExternal(target.href);
}

/** Payment pages open in the player's browser; the launcher never sees card details. */
export async function openCommunityBilling(window: BrowserWindow, kind: unknown) {
  if (kind !== 'checkout' && kind !== 'portal') throw new Error('Unknown page.');
  const { url } = await authorized(window, 'POST', `/v1/plus/${kind}`, {}) as { url?: string };
  const target = new URL(url ?? '');
  if (target.protocol !== 'https:' || !['checkout.stripe.com', 'billing.stripe.com'].includes(target.hostname)) throw new Error('The Community server sent an unexpected payment address.');
  await shell.openExternal(target.href);
}

/**
 * Lines the game reads: a group tag, "*" for a player with ICECORE, "+" for one with IceCore +, and "+0" to "+6" for
 * the colour of the plus, which changes after every year of IceCore +.
 */
type PlayerInfo = { tag: string; badge: '' | '*' | '+'; years: number | null };
const tagCache = new Map<string, PlayerInfo & { expires: number }>();
const PRESENCE_MS = 120000;
let lastPresence = 0;
let tagsPausedUntil = 0;

/**
 * Group tags and ICECORE badges for the players around. Asking also tells the server that this player is in the game,
 * which is how others see the badge. Failures only mean that nothing is shown.
 */
export async function communityTags(window: BrowserWindow, values: string[]): Promise<Array<[string, string]>> {
  if (!getSettings().shareStatus) return [];
  const ids = [...new Set(values.map((value) => value.replaceAll('-', '').toLowerCase()).filter((value) => /^[0-9a-f]{32}$/.test(value)))].slice(0, 300);
  const now = Date.now();
  const missing = ids.filter((id) => (tagCache.get(id)?.expires ?? 0) <= now);
  if (!missing.length && now - lastPresence >= PRESENCE_MS) missing.push(...ids.slice(0, 1));
  if ((missing.length || now - lastPresence >= PRESENCE_MS) && isCommunityConfigured() && now >= tagsPausedUntil) {
    try {
      for (let start = 0; start < Math.max(1, missing.length); start += 90) {
        const uuids = missing.slice(start, start + 90);
        const { tags, players, years } = await authorized(window, 'POST', '/v1/tags', { uuids }) as { tags?: Record<string, unknown>; players?: Record<string, unknown>; years?: Record<string, unknown> };
        lastPresence = now;
        for (const id of uuids) {
          const tag = tags?.[id];
          tagCache.set(id, { tag: typeof tag === 'string' && /^[A-Z0-9]{2,4}$/.test(tag) ? tag : '', badge: players?.[id] === 'plus' ? '+' : players?.[id] === 'icecore' ? '*' : '', years: Number.isInteger(years?.[id]) ? Math.max(0, Math.min(6, years![id] as number)) : null, expires: now + 50000 });
        }
      }
    } catch (error) {
      tagsPausedUntil = now + 120000;
      console.warn('Group tags are unavailable:', error instanceof Error ? error.message : error);
    }
    if (tagCache.size > 5000) for (const [id, entry] of tagCache) if (entry.expires <= now) tagCache.delete(id);
  }
  const result: Array<[string, string]> = [];
  for (const id of ids) {
    const info = tagCache.get(id);
    if (info?.tag) result.push([id, info.tag]);
    if (info?.badge) result.push([id, info.badge]);
    if (info?.badge === '+' && info.years !== null) result.push([id, `+${info.years}`]);
  }
  return result;
}
