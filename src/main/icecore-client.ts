import { createHash, randomBytes } from 'node:crypto';
import { existsSync, rmSync } from 'node:fs';
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { join } from 'node:path';
import { app } from 'electron';
import { open as openZip, readAllEntries, readEntry } from '@xmcl/unzip';
import { handleSpotifyBridge } from './spotify';

const componentVersion = '0.1.0';
const forgeComponentFile = `icecore-client-1.8.9-forge-${componentVersion}.jar`;
const forgeComponentName = `dev.icecore:icecore-client-1.8.9-forge:${componentVersion}`;
const forgeComponentPath = `dev/icecore/icecore-client-1.8.9-forge/${componentVersion}/${forgeComponentFile}`;
const fabricComponentFile = (version: string) => `icecore-client-${version}-legacy-fabric-${componentVersion}.jar`;
const forgeMaven = 'https://maven.minecraftforge.net';
const legacyFabricMetaUrl = 'https://meta.legacyfabric.net';

type ForgeManifest = {
  id: string;
  mainClass: string;
  libraries?: Array<Record<string, unknown> & { name?: string }>;
  [key: string]: unknown;
};

type IcecoreLoaderComponent = {
  url: string;
  jvmArgs: string[];
  close: () => void;
};

/** A client component that only runs the bridge server; the loader itself is installed by the launcher as usual. */
type IcecoreBridgeComponent = {
  jvmArgs: string[];
  close: () => void;
};

type SkinVariant = 'classic' | 'slim';

function readSkinImage(request: IncomingMessage) {
  return new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    request.on('data', (value: Buffer) => {
      size += value.length;
      if (size > 4 * 1024 * 1024) {
        reject(new Error('Skin image exceeds the 4 MB limit.'));
        request.destroy();
        return;
      }
      chunks.push(value);
    });
    request.once('end', () => resolve(Buffer.concat(chunks)));
    request.once('error', reject);
  });
}

function validateSkinImage(image: Buffer) {
  if (image.length < 24 || image.length > 4 * 1024 * 1024 || !image.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) || image.toString('ascii', 12, 16) !== 'IHDR') {
    throw new Error('Choose a valid PNG skin image.');
  }
  const width = image.readUInt32BE(16);
  const height = image.readUInt32BE(20);
  if (width !== 64 || (height !== 32 && height !== 64)) throw new Error('Minecraft skins must be 64 by 64 or 64 by 32 pixels.');
}

function sendJson(response: ServerResponse, status: number, value: unknown) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(value));
}

export type IcecoreSkinLibrary = {
  list: () => Promise<Array<{ id: string; name: string; variant: SkinVariant; previewUrl: string; selected: boolean; capeId?: string | null }>>;
  capes: () => Array<{ id: string; name: string }>;
  /** Changes a saved skin's model and cape (null takes the cape off); a skin being worn is sent to Minecraft again. */
  update: (id: string, variant: SkinVariant, capeId: string | null) => Promise<unknown>;
  apply: (id: string) => Promise<unknown>;
  importImage: (image: Buffer, variant: SkinVariant, name: string) => Promise<unknown>;
  importUsername: (username: string) => Promise<unknown>;
};

const skinLibraryPaths = new Set(['/api/skins', '/api/skins/apply', '/api/skins/import', '/api/skins/import-username', '/api/skins/update']);

/** Lets the in-game menu browse the launcher's saved skins, add new ones and apply one to the Minecraft account. */
function handleSkinLibraryBridge(request: IncomingMessage, response: ServerResponse, bridgeToken: string, skins: IcecoreSkinLibrary) {
  const url = new URL(request.url ?? '/', 'http://127.0.0.1');
  if (!skinLibraryPaths.has(url.pathname)) return false;
  if (request.headers.authorization !== `Bearer ${bridgeToken}`) {
    sendJson(response, 401, { error: 'ICECORE bridge authorization failed.' });
    return true;
  }
  if (url.pathname === '/api/skins' && request.method === 'GET') {
    void skins.list()
      .then((library) => sendJson(response, 200, {
        skins: library.map(({ id, name, variant, previewUrl, selected, capeId }) => ({ id, name, variant, image: previewUrl, selected, capeId: capeId ?? null })),
        capes: (() => { try { return skins.capes(); } catch { return []; } })(),
      }))
      .catch((error: unknown) => sendJson(response, 500, { error: error instanceof Error ? error.message : 'Skins are unavailable.' }));
    return true;
  }
  if (request.method !== 'POST') {
    sendJson(response, 405, { error: 'Method not allowed.' });
    return true;
  }
  const fail = (error: unknown) => sendJson(response, 400, { error: error instanceof Error ? error.message : 'The skin request failed.' });
  if (url.pathname === '/api/skins/import') {
    const variant: SkinVariant = url.searchParams.get('variant') === 'slim' ? 'slim' : 'classic';
    const name = (url.searchParams.get('name') ?? '').trim().slice(0, 32) || 'Skin';
    void readSkinImage(request)
      .then((image) => {
        validateSkinImage(image);
        return skins.importImage(image, variant, name);
      })
      .then(() => sendJson(response, 200, { ok: true }))
      .catch(fail);
    return true;
  }
  if (url.pathname === '/api/skins/import-username') {
    const username = (url.searchParams.get('name') ?? '').trim();
    if (!/^[A-Za-z0-9_]{1,16}$/.test(username)) {
      sendJson(response, 400, { error: 'Enter a valid Minecraft username.' });
      return true;
    }
    void skins.importUsername(username).then(() => sendJson(response, 200, { ok: true })).catch(fail);
    return true;
  }
  const id = url.searchParams.get('id') ?? '';
  if (!id) {
    sendJson(response, 400, { error: 'Choose a skin first.' });
    return true;
  }
  if (url.pathname === '/api/skins/update') {
    const variant: SkinVariant = url.searchParams.get('variant') === 'slim' ? 'slim' : 'classic';
    const cape = url.searchParams.get('cape') ?? '';
    void skins.update(id, variant, cape && cape !== 'none' ? cape : null).then(() => sendJson(response, 200, { ok: true })).catch(fail);
    return true;
  }
  void skins.apply(id).then(() => sendJson(response, 200, { ok: true })).catch(fail);
  return true;
}

export type MenuHandlers = {
  look: () => unknown;
  wardrobe: () => Promise<unknown>;
  wearCape: (id: string | null) => Promise<unknown>;
};

let menuHandlers: MenuHandlers | undefined;

export function setMenuHandlers(handlers: MenuHandlers) {
  menuHandlers = handlers;
}

/** The in-game menu's colours (the launcher's theme) and its Capes page. */
function handleMenuBridge(request: IncomingMessage, response: ServerResponse, bridgeToken: string) {
  const url = new URL(request.url ?? '/', 'http://127.0.0.1');
  if (url.pathname !== '/api/look' && url.pathname !== '/api/capes' && url.pathname !== '/api/capes/wear') return false;
  if (request.headers.authorization !== `Bearer ${bridgeToken}`) {
    sendJson(response, 401, { error: 'ICECORE bridge authorization failed.' });
    return true;
  }
  const wear = url.pathname === '/api/capes/wear';
  if (request.method !== (wear ? 'POST' : 'GET')) {
    sendJson(response, 405, { error: 'Method not allowed.' });
    return true;
  }
  const handlers = menuHandlers;
  const id = url.searchParams.get('id') ?? '';
  void (async () => {
    if (!handlers) throw new Error('The launcher is still starting.');
    if (url.pathname === '/api/look') return handlers.look();
    if (!wear) return handlers.wardrobe();
    if (!id) throw new Error('Choose a cape first.');
    await handlers.wearCape(id === 'none' ? null : id);
    return { ok: true };
  })().then((answer) => sendJson(response, 200, answer))
    .catch((error: unknown) => sendJson(response, 400, { error: error instanceof Error ? error.message : 'The cape request failed.' }));
  return true;
}

export type ScreenshotHandlers = {
  copy: (path: string) => Promise<unknown>;
  open: (path: string) => Promise<unknown>;
};

let screenshotHandlers: ScreenshotHandlers | undefined;

export function setScreenshotHandlers(handlers: ScreenshotHandlers) {
  screenshotHandlers = handlers;
}

/** The buttons the game shows after a screenshot: copy it to the clipboard or show it in the launcher's gallery. */
function handleScreenshotBridge(request: IncomingMessage, response: ServerResponse, bridgeToken: string) {
  const url = new URL(request.url ?? '/', 'http://127.0.0.1');
  if (url.pathname !== '/api/screenshots/copy' && url.pathname !== '/api/screenshots/open') return false;
  if (request.headers.authorization !== `Bearer ${bridgeToken}`) {
    sendJson(response, 401, { error: 'ICECORE bridge authorization failed.' });
    return true;
  }
  if (request.method !== 'POST' || !screenshotHandlers) {
    sendJson(response, 405, { error: 'Method not allowed.' });
    return true;
  }
  const path = url.searchParams.get('path') ?? '';
  void (url.pathname.endsWith('/copy') ? screenshotHandlers.copy(path) : screenshotHandlers.open(path))
    .then(() => sendJson(response, 200, { ok: true }))
    .catch((error: unknown) => sendJson(response, 400, { error: error instanceof Error ? error.message : 'The screenshot is unavailable.' }));
  return true;
}

// The island's newest message and when it ended, for the island in the game.
let islandStart: unknown = null;
let islandEnd: unknown = null;
/** The launcher's colours and the island's name, so the island in the game looks the same between messages too. */
let islandLook: unknown = null;
/** When the game last asked: while it keeps asking, the island lives in the game. */
let islandAskedAt = 0;

export function setIslandLook(look: unknown) {
  if (look && typeof look === 'object') islandLook = look;
}

/** True while the game shows the island (it asks a few times a second while a world is open). */
export const islandInGame = () => Date.now() - islandAskedAt < 6000;

/** The game closed: the island comes home at once. */
export function forgetIslandGame() {
  islandAskedAt = 0;
}

export function setIslandMirror(message: unknown) {
  if (!message || typeof message !== 'object') return;
  const phase = (message as { phase?: unknown }).phase;
  if (phase === 'start') { islandStart = message; islandEnd = null; }
  else if (phase === 'end') islandEnd = message;
}

/** The game asks a few times a second what the island shows. */
function handleIslandBridge(request: IncomingMessage, response: ServerResponse, bridgeToken: string) {
  if (request.url !== '/api/island') return false;
  if (request.headers.authorization !== `Bearer ${bridgeToken}`) {
    sendJson(response, 401, { error: 'ICECORE bridge authorization failed.' });
    return true;
  }
  islandAskedAt = Date.now();
  sendJson(response, 200, { start: islandStart, end: islandEnd, look: islandLook });
  return true;
}

// ---- The game link: one small server for as long as the launcher runs, its address kept in a file. A game started
// before the launcher was closed and opened again finds the new launcher there, so the island never shows twice.
type LinkRoute = (request: IncomingMessage, response: ServerResponse, token: string) => boolean;
const linkRoutes: LinkRoute[] = [];
let linkStarted = false;
export const gameLinkFile = () => join(app.getPath('userData'), 'game-link.json');
/** One more thing the game can ask the launcher through the link. */
export function addGameLinkRoute(route: LinkRoute) { linkRoutes.push(route); }
export async function startGameLink() {
  if (linkStarted) return;
  linkStarted = true;
  const token = randomBytes(32).toString('hex');
  const server = createServer((request, response) => {
    if (handleIslandBridge(request, response, token)) return;
    if (handleSocialBridge(request, response, token)) return;
    for (const route of linkRoutes) if (route(request, response, token)) return;
    sendJson(response, 404, { error: 'Not found.' });
  });
  await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  const address = server.address();
  if (!address || typeof address === 'string') return;
  await writeFile(gameLinkFile(), JSON.stringify({ url: `http://127.0.0.1:${address.port}`, token }), { mode: 0o600 });
  // A closed launcher leaves no address behind.
  app.once('will-quit', () => { try { rmSync(gameLinkFile(), { force: true }); } catch { /* Left for the next launcher to replace. */ } });
}

/** The Friends page in the game: { op, ...args } in, { value } or { error } out, answered by the launcher window. */
let gameSocial: ((op: string, args: Record<string, unknown>) => Promise<unknown>) | undefined;
export function setGameSocial(handler: typeof gameSocial) { gameSocial = handler; }
function handleSocialBridge(request: IncomingMessage, response: ServerResponse, token: string) {
  if (request.url !== '/api/social') return false;
  if (request.headers.authorization !== `Bearer ${token}`) { sendJson(response, 401, { error: 'ICECORE bridge authorization failed.' }); return true; }
  if (request.method !== 'POST' || !gameSocial) { sendJson(response, 503, { error: 'Open the launcher to use friends.' }); return true; }
  const handler = gameSocial;
  const chunks: Buffer[] = [];
  let size = 0;
  request.on('data', (chunk: Buffer) => { size += chunk.length; if (size > 64 * 1024) request.destroy(); else chunks.push(chunk); });
  request.once('error', () => undefined);
  request.once('end', () => {
    let input: Record<string, unknown>;
    try { input = JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>; } catch { sendJson(response, 400, { error: 'Unreadable request.' }); return; }
    const op = typeof input.op === 'string' ? input.op : '';
    void handler(op, input).then((answer) => {
      const result = (answer ?? {}) as { value?: unknown; error?: string };
      if (result.error) sendJson(response, 400, { error: result.error });
      else sendJson(response, 200, { value: result.value ?? null });
    }).catch((error: unknown) => sendJson(response, 503, { error: error instanceof Error ? error.message : 'The launcher could not answer.' }));
  });
  return true;
}

let communityTagHandler: ((uuids: string[]) => Promise<Array<[string, string]>>) | undefined;

export function setCommunityTagHandler(handler: (uuids: string[]) => Promise<Array<[string, string]>>) {
  communityTagHandler = handler;
}

/** What to show next to players: lines of "uuid=TAG", "uuid=*" (plays with ICECORE), "uuid=+" (has IceCore +) and "uuid=+2" (its colour). */
function handleCommunityBridge(request: IncomingMessage, response: ServerResponse, bridgeToken: string) {
  if (request.url !== '/api/community/tags') return false;
  if (request.headers.authorization !== `Bearer ${bridgeToken}`) {
    sendJson(response, 401, { error: 'ICECORE bridge authorization failed.' });
    return true;
  }
  if (request.method !== 'POST' || !communityTagHandler) {
    sendJson(response, 405, { error: 'Method not allowed.' });
    return true;
  }
  const handler = communityTagHandler;
  const chunks: Buffer[] = [];
  let size = 0;
  request.on('data', (chunk: Buffer) => {
    size += chunk.length;
    if (size > 64 * 1024) request.destroy();
    else chunks.push(chunk);
  });
  request.once('error', () => undefined);
  request.once('end', () => {
    void handler(Buffer.concat(chunks).toString('utf8').split(/\s+/))
      .then((tags) => {
        response.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end(tags.map(([uuid, tag]) => `${uuid}=${tag}\n`).join(''));
      })
      .catch(() => sendJson(response, 503, { error: 'Group tags are unavailable.' }));
  });
  return true;
}

function getComponentJarPath() {
  const packagedPath = join(process.resourcesPath, 'client', forgeComponentFile);
  if (app.isPackaged && existsSync(packagedPath)) return packagedPath;
  return join(app.getAppPath(), 'mod', 'legacy-forge-1.8.9', 'build', 'libs', forgeComponentFile);
}

function getFabricComponentJarPath(version: string) {
  const packagedPath = join(process.resourcesPath, 'client', fabricComponentFile(version));
  if (app.isPackaged && existsSync(packagedPath)) return packagedPath;
  return join(app.getAppPath(), 'mod', `legacy-fabric-${version}`, 'build', 'libs', fabricComponentFile(version));
}

export type ModernClientLoader = 'fabric' | 'forge' | 'neoforge';

function modernComponentFile(loader: ModernClientLoader, version: string) {
  return `icecore-client-${version}-${loader}-${componentVersion}.jar`;
}

function getModernComponentJarPath(loader: ModernClientLoader, version: string) {
  const file = modernComponentFile(loader, version);
  const packagedPath = join(process.resourcesPath, 'client', file);
  if (app.isPackaged && existsSync(packagedPath)) return packagedPath;
  return join(app.getAppPath(), 'mod', `${loader}-${version}`, 'build', 'libs', file);
}

/** Whether a built-in ICECORE client exists for this modern Minecraft version and loader. */
export function hasModernClient(loader: ModernClientLoader, version: string) {
  return /^\d+(\.\d+)+$/.test(version) && version !== '1.8.9' && existsSync(getModernComponentJarPath(loader, version));
}

async function getForgeManifest(loaderVersion: string): Promise<ForgeManifest> {
  const cacheDirectory = join(app.getPath('userData'), 'client-cache');
  const installerPath = join(cacheDirectory, `forge-${loaderVersion}-installer.jar`);
  await mkdir(cacheDirectory, { recursive: true });
  try {
    await stat(installerPath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    const url = `${forgeMaven}/net/minecraftforge/forge/${loaderVersion}/forge-${loaderVersion}-installer.jar`;
    const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw new Error(`Could not download Forge metadata (${response.status}).`);
    const archive = Buffer.from(await response.arrayBuffer());
    if (archive.length < 1024 || archive.length > 64 * 1024 * 1024) throw new Error('The Forge installer has an unexpected size.');
    await writeFile(installerPath, archive);
  }

  const zip = await openZip(installerPath, { lazyEntries: true, autoClose: false });
  try {
    const entries = await readAllEntries(zip);
    const profileEntry = entries.find((entry) => entry.fileName === 'install_profile.json');
    if (!profileEntry || profileEntry.uncompressedSize > 1024 * 1024) throw new Error('Forge installer metadata is missing or too large.');
    const profile = JSON.parse((await readEntry(zip, profileEntry)).toString('utf8')) as {
      install?: { versionInfo?: ForgeManifest };
      versionInfo?: ForgeManifest;
      json?: string;
    };
    let manifest = profile.install?.versionInfo ?? profile.versionInfo;
    if (!manifest && profile.json) {
      // Modern installers name it "/version.json"; zip entries never start with a slash.
      const jsonName = profile.json.replace(/^\/+/, '');
      const versionEntry = entries.find((entry) => entry.fileName === jsonName || entry.fileName.endsWith(`/${jsonName}`));
      if (versionEntry && versionEntry.uncompressedSize <= 2 * 1024 * 1024) {
        manifest = JSON.parse((await readEntry(zip, versionEntry)).toString('utf8')) as ForgeManifest;
      }
    }
    if (!manifest?.id || !manifest.mainClass) throw new Error('Forge installer did not provide a valid client manifest.');
    return manifest;
  } finally {
    zip.close();
  }
}

export async function prepareIcecoreForgeClient(loaderVersion: string, onSkinUpload: (image: Buffer, variant: SkinVariant) => Promise<unknown>): Promise<IcecoreLoaderComponent> {
  const jarPath = getComponentJarPath();
  const jar = await readFile(jarPath).catch(() => {
    throw new Error('The ICECORE 1.8.9 client component has not been built.');
  });
  const sha1 = createHash('sha1').update(jar).digest('hex');
  const manifest = await getForgeManifest(loaderVersion);
  const bridgeToken = randomBytes(32).toString('hex');
  const server = createServer((request, response) => {
    if (handleSpotifyBridge(request, response, bridgeToken)) return;
    if (handleScreenshotBridge(request, response, bridgeToken)) return;
    if (handleMenuBridge(request, response, bridgeToken)) return;
    if (handleCommunityBridge(request, response, bridgeToken)) return;
    if (handleIslandBridge(request, response, bridgeToken)) return;
    if (request.url === '/api/skin') {
      if (request.method !== 'POST' || request.headers.authorization !== `Bearer ${bridgeToken}`) {
        sendJson(response, 401, { error: 'ICECORE skin bridge authorization failed.' });
        return;
      }
      const variant = request.headers['x-icecore-variant'];
      if (variant !== 'classic' && variant !== 'slim') {
        sendJson(response, 400, { error: 'Choose a classic or slim skin model.' });
        return;
      }
      void readSkinImage(request).then(async (image) => {
        validateSkinImage(image);
        await onSkinUpload(image, variant);
        sendJson(response, 200, { ok: true });
      }).catch((error: unknown) => {
        if (!response.destroyed) sendJson(response, 400, { error: error instanceof Error ? error.message : 'Skin upload failed.' });
      });
      return;
    }
    if (request.method !== 'GET') {
      sendJson(response, 405, { error: 'Method not allowed.' });
      return;
    }
    if (request.url === '/manifest.json') {
      sendJson(response, 200, manifest);
      return;
    }
    if (request.url?.startsWith('/api/loader/')) {
      sendJson(response, 200, {
        minecraftVersion: '1.8.9',
        type: 'FORGE',
        loaderVersion,
        file: { url: `http://127.0.0.1:${(server.address() as { port: number }).port}/manifest.json` },
      });
      return;
    }
    if (request.url?.startsWith('/api/files-updater/')) {
      sendJson(response, 200, { files: [] });
      return;
    }
    if (request.url === '/icecore-client.jar') {
      response.writeHead(200, { 'Content-Type': 'application/java-archive', 'Content-Length': jar.length, 'Cache-Control': 'no-store' });
      response.end(jar);
      return;
    }
    sendJson(response, 404, { error: 'Not found.' });
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  if (!address || typeof address === 'string') {
    server.close();
    throw new Error('Could not start the ICECORE component server.');
  }
  const baseUrl = `http://127.0.0.1:${address.port}`;
  const libraries = manifest.libraries ?? [];
  manifest.libraries = [
    ...libraries.filter((library) => library.name !== forgeComponentName),
    {
      name: forgeComponentName,
      clientreq: true,
      serverreq: false,
      downloads: {
        artifact: {
          path: forgeComponentPath,
          url: `${baseUrl}/icecore-client.jar`,
          sha1,
          size: jar.length,
        },
      },
    },
  ];

  return {
    url: baseUrl,
    jvmArgs: [`-Dicecore.bridge=${baseUrl}`, `-Dicecore.bridgeToken=${bridgeToken}`, `-Dicecore.link=${gameLinkFile()}`],
    close: () => { if (server.listening) server.close(); },
  };
}

export async function prepareIcecoreFabricClient(version: string, loaderVersion: string, modsDirectory: string, skins: IcecoreSkinLibrary): Promise<IcecoreLoaderComponent> {
  const jarPath = getFabricComponentJarPath(version);
  const jar = await readFile(jarPath).catch(() => {
    throw new Error(`The ICECORE ${version} Legacy Fabric client component has not been built.`);
  });
  // The client ships with the launcher: it's loaded from the launcher's own folder via fabric.addMods, so it never
  // appears in (or can be deleted from) the instance's mods folder. Older launches copied it there; remove that copy.
  await rm(join(modsDirectory, fabricComponentFile(version)), { force: true });
  const componentDirectory = join(app.getPath('userData'), 'client-components');
  await mkdir(componentDirectory, { recursive: true });
  const componentPath = join(componentDirectory, fabricComponentFile(version));
  await writeFile(componentPath, jar);
  const profileUrl = `${legacyFabricMetaUrl}/v2/versions/loader/${version}/${encodeURIComponent(loaderVersion)}/profile/json`;
  const profileResponse = await fetch(profileUrl, { signal: AbortSignal.timeout(15000) });
  if (!profileResponse.ok) throw new Error(`Legacy Fabric profile request failed (${profileResponse.status}).`);
  const manifest = await profileResponse.json() as ForgeManifest;
  if (!manifest.id || !manifest.mainClass) throw new Error('Legacy Fabric returned an invalid client profile.');
  const bridgeToken = randomBytes(32).toString('hex');
  const server = createServer((request, response) => {
    if (handleSpotifyBridge(request, response, bridgeToken)) return;
    if (handleScreenshotBridge(request, response, bridgeToken)) return;
    if (handleMenuBridge(request, response, bridgeToken)) return;
    if (handleCommunityBridge(request, response, bridgeToken)) return;
    if (handleIslandBridge(request, response, bridgeToken)) return;
    if (handleSkinLibraryBridge(request, response, bridgeToken, skins)) return;
    if (request.method !== 'GET') {
      sendJson(response, 405, { error: 'Method not allowed.' });
      return;
    }
    if (request.url === '/manifest.json') {
      sendJson(response, 200, manifest);
      return;
    }
    if (request.url?.startsWith('/api/loader/')) {
      sendJson(response, 200, {
        minecraftVersion: version,
        type: 'FABRIC',
        loaderVersion,
        file: { url: `http://127.0.0.1:${(server.address() as { port: number }).port}/manifest.json` },
      });
      return;
    }
    if (request.url?.startsWith('/api/files-updater/')) {
      sendJson(response, 200, { files: [] });
      return;
    }
    sendJson(response, 404, { error: 'Not found.' });
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  if (!address || typeof address === 'string') {
    server.close();
    throw new Error('Could not start the ICECORE Legacy Fabric component server.');
  }
  const baseUrl = `http://127.0.0.1:${address.port}`;

  return {
    url: baseUrl,
    jvmArgs: [`-Dicecore.bridge=${baseUrl}`, `-Dicecore.bridgeToken=${bridgeToken}`, `-Dicecore.link=${gameLinkFile()}`, `-Dfabric.addMods=${componentPath}`],
    close: () => { if (server.listening) server.close(); },
  };
}

const modernLoaderNames: Record<ModernClientLoader, string> = { fabric: 'Fabric', forge: 'Forge', neoforge: 'NeoForge' };

/**
 * Modern Fabric, Forge and NeoForge. The client jar ships with the launcher and can't be removed
 * through the launcher; a copy that isn't needed in the mods folder is removed. How it's loaded:
 * - Fabric: from userData/client-components via `-Dfabric.addMods`.
 * - NeoForge 1.21.1: copied into the mods folder (hidden in the launcher), its loader ignores the option below.
 * - Newer NeoForge: from userData/client-components via FancyModLoader's `-Dfml.modFolders=<modid>%%<path>`, read by its
 *   InDevFolderLocator, which runs in production too.
 * - Forge: FML has no extra-mods option; its ClasspathLocator loads every classpath jar with a META-INF/mods.toml (that's
 *   how Forge's own jar is found). The bridge therefore also serves the Forge version manifest with the client added as
 *   a library, the same way as the 1.8.9 Forge client; the launcher downloads it into its shared libraries folder.
 */
export async function prepareIcecoreModernClient(
  loader: ModernClientLoader,
  version: string,
  loaderVersion: string,
  modsDirectory: string,
  configPath: string,
  skins: IcecoreSkinLibrary,
): Promise<IcecoreBridgeComponent & { url?: string }> {
  const file = modernComponentFile(loader, version);
  const jar = await readFile(getModernComponentJarPath(loader, version)).catch(() => {
    throw new Error(`The ICECORE ${version} ${modernLoaderNames[loader]} client component has not been built.`);
  });
  // FancyModLoader before 1.21.2 has no way to load a mod from elsewhere.
  const inModsFolder = loader === 'neoforge' && version === '1.21.1';
  const modsCopy = join(modsDirectory, file);
  let componentPath: string | undefined;
  if (inModsFolder) {
    const same = await readFile(modsCopy).then((current) => current.equals(jar), () => false);
    if (!same) {
      await mkdir(modsDirectory, { recursive: true });
      await writeFile(modsCopy, jar);
    }
  } else await rm(modsCopy, { force: true });
  if (loader !== 'forge' && !inModsFolder) {
    const componentDirectory = join(app.getPath('userData'), 'client-components');
    await mkdir(componentDirectory, { recursive: true });
    componentPath = join(componentDirectory, file);
    await writeFile(componentPath, jar);
  }
  const manifest = loader === 'forge' ? await getForgeManifest(loaderVersion) : undefined;
  const bridgeToken = randomBytes(32).toString('hex');
  const server = createServer((request, response) => {
    if (handleSpotifyBridge(request, response, bridgeToken)) return;
    if (handleScreenshotBridge(request, response, bridgeToken)) return;
    if (handleMenuBridge(request, response, bridgeToken)) return;
    if (handleCommunityBridge(request, response, bridgeToken)) return;
    if (handleIslandBridge(request, response, bridgeToken)) return;
    if (handleSkinLibraryBridge(request, response, bridgeToken, skins)) return;
    if (manifest && request.method === 'GET') {
      if (request.url === '/manifest.json') {
        sendJson(response, 200, manifest);
        return;
      }
      if (request.url?.startsWith('/api/loader/')) {
        sendJson(response, 200, {
          minecraftVersion: version,
          type: 'FORGE',
          loaderVersion,
          file: { url: `http://127.0.0.1:${(server.address() as { port: number }).port}/manifest.json` },
        });
        return;
      }
      if (request.url?.startsWith('/api/files-updater/')) {
        sendJson(response, 200, { files: [] });
        return;
      }
      if (request.url === '/icecore-client.jar') {
        response.writeHead(200, { 'Content-Type': 'application/java-archive', 'Content-Length': jar.length, 'Cache-Control': 'no-store' });
        response.end(jar);
        return;
      }
    }
    sendJson(response, 404, { error: 'Not found.' });
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  if (!address || typeof address === 'string') {
    server.close();
    throw new Error(`Could not start the ICECORE ${modernLoaderNames[loader]} bridge server.`);
  }
  const baseUrl = `http://127.0.0.1:${address.port}`;
  const jvmArgs = [`-Dicecore.bridge=${baseUrl}`, `-Dicecore.bridgeToken=${bridgeToken}`, `-Dicecore.link=${gameLinkFile()}`];
  if (loader === 'fabric') jvmArgs.push(`-Dfabric.addMods=${componentPath}`);
  if (loader === 'neoforge' && !inModsFolder) jvmArgs.push(`-Dfml.modFolders=icecore_client%%${componentPath}`);
  jvmArgs.push(`-Dicecore.config=${configPath}`);

  if (manifest) {
    const artifact = `icecore-client-${version}-forge`;
    const name = `dev.icecore:${artifact}:${componentVersion}`;
    manifest.libraries = [
      ...(manifest.libraries ?? []).filter((library) => library.name !== name),
      {
        name,
        downloads: {
          artifact: {
            path: `dev/icecore/${artifact}/${componentVersion}/${file}`,
            url: `${baseUrl}/icecore-client.jar`,
            sha1: createHash('sha1').update(jar).digest('hex'),
            size: jar.length,
          },
        },
      },
    ];
  }

  return {
    ...(manifest ? { url: baseUrl } : {}),
    jvmArgs,
    close: () => { if (server.listening) server.close(); },
  };
}
