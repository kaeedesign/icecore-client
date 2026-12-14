import { Client, type SetActivity } from '@xhayper/discord-rpc';
import type { LauncherSettings } from './state';

const discordApplicationId = '1573172811592245309';
const reconnectDelayMs = 12_000;

type PresenceState =
  | { kind: 'launcher'; startedAt: Date }
  | { kind: 'minecraft'; instanceName: string; version: string; loader: LauncherSettings['loader']; imageUrl?: string; server?: string; startedAt: Date };

const loaderNames: Record<string, string> = { vanilla: 'Vanilla', fabric: 'Fabric', forge: 'Forge', neoforge: 'NeoForge', quilt: 'Quilt' };

function loaderName(loader: string) {
  return loaderNames[loader] ?? loader.charAt(0).toUpperCase() + loader.slice(1);
}

/** "Playing on Hypixel", "Singleplayer" or "In the menu". */
function where(server: string | undefined) {
  if (!server) return 'In the menu';
  if (server === 'Singleplayer') return 'Playing Singleplayer';
  return `Playing on ${server}`;
}

// Shown under the status to other people (Discord hides them on your own profile).
const buttons = [{ label: 'Download', url: 'https://icecore.app' }];

let desiredPresence: PresenceState = { kind: 'launcher', startedAt: new Date() };
let client: Client | undefined;
let retryTimer: NodeJS.Timeout | undefined;
let connecting = false;
let shuttingDown = false;

function makeActivity(): SetActivity {
  if (desiredPresence.kind === 'minecraft') {
    return {
      name: desiredPresence.instanceName,
      type: 0,
      details: where(desiredPresence.server),
      state: `Minecraft ${desiredPresence.version} · ${loaderName(desiredPresence.loader)}`,
      startTimestamp: desiredPresence.startedAt,
      buttons,
      ...(desiredPresence.imageUrl ? { largeImageKey: desiredPresence.imageUrl, largeImageText: desiredPresence.instanceName } : {}),
    };
  }
  return {
    name: 'ICECORE Client',
    type: 0,
    details: 'Using ICECORE Client',
    state: 'Ready to play',
    startTimestamp: desiredPresence.startedAt,
    buttons,
  };
}

async function publishPresence(connectedClient: Client) {
  if (client !== connectedClient || !connectedClient.isConnected || !connectedClient.user) return;
  await connectedClient.user.setActivity(makeActivity()).catch(() => undefined);
}

function scheduleReconnect() {
  if (shuttingDown || retryTimer) return;
  retryTimer = setTimeout(() => {
    retryTimer = undefined;
    void connectToDiscord();
  }, reconnectDelayMs);
  retryTimer.unref();
}

async function connectToDiscord() {
  if (connecting || shuttingDown || client) return;
  connecting = true;
  const nextClient = new Client({ clientId: discordApplicationId });
  client = nextClient;
  nextClient.on('ready', () => { void publishPresence(nextClient); });
  nextClient.on('disconnected', () => {
    if (client !== nextClient) return;
    client = undefined;
    scheduleReconnect();
  });
  try {
    await nextClient.login();
  } catch {
    if (client === nextClient) client = undefined;
    await nextClient.destroy().catch(() => undefined);
    scheduleReconnect();
  } finally {
    connecting = false;
  }
}

export function startDiscordPresence() {
  shuttingDown = false;
  void connectToDiscord();
}

export function setLauncherPresence() {
  desiredPresence = { kind: 'launcher', startedAt: new Date() };
  if (client) void publishPresence(client);
}

export function setMinecraftPresence(instanceName: string, version: string, loader: LauncherSettings['loader'], imageUrl?: string) {
  desiredPresence = { kind: 'minecraft', instanceName, version, loader, imageUrl, startedAt: new Date() };
  if (client) void publishPresence(client);
}

/** The server the game is on now; only a change is sent to Discord. */
export function setMinecraftServer(server: string | undefined) {
  if (desiredPresence.kind !== 'minecraft' || desiredPresence.server === server) return;
  desiredPresence = { ...desiredPresence, server };
  if (client) void publishPresence(client);
}

export async function stopDiscordPresence() {
  shuttingDown = true;
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = undefined;
  const activeClient = client;
  client = undefined;
  if (!activeClient) return;
  if (activeClient.user) await activeClient.user.clearActivity().catch(() => undefined);
  await activeClient.destroy().catch(() => undefined);
}