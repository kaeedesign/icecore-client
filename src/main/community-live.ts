// Live chat: one WebSocket to the Community server for the player ("a friend wrote to you") and one for the chat room
// on screen ("someone wrote here"). The server only says that something changed; the window then fetches it the
// usual way. If the connection drops, it comes back by itself; the window's own checks keep working meanwhile.
import type { BrowserWindow } from 'electron';

type Poke = { kind: 'dm'; from: string; deleted?: string } | { kind: 'room'; channel: string } | { kind: 'inbox' };
type Link = { socket?: WebSocket; retry?: ReturnType<typeof setTimeout>; ping?: ReturnType<typeof setInterval>; wait: number; room?: string; closed: boolean };

let session: (() => Promise<{ server: string; token: string }>) | undefined;
let deliver: ((poke: Poke) => void) | undefined;
let player: Link | undefined;
let room: Link | undefined;

export function setupLive(getSession: (window: BrowserWindow) => Promise<{ server: string; token: string }>, window: () => BrowserWindow, send: (poke: Poke) => void) {
  session = () => getSession(window());
  deliver = send;
}

function connect(link: Link) {
  if (link.closed || !session) return;
  void session().then(({ server, token }) => {
    if (link.closed) return;
    const address = server.replace(/^http/, 'ws') + '/v1/live' + (link.room ? `?room=${encodeURIComponent(link.room)}` : '');
    const socket = new WebSocket(address, ['icecore-live', token]);
    link.socket = socket;
    socket.addEventListener('open', () => {
      link.wait = 2_000;
      clearInterval(link.ping);
      // Keeps the connection from being dropped as idle along the way.
      link.ping = setInterval(() => { try { socket.send('ping'); } catch { /* Closing. */ } }, 30_000);
    });
    socket.addEventListener('message', (event) => {
      if (typeof event.data !== 'string' || event.data === 'pong') return;
      try {
        const poke = JSON.parse(event.data) as Poke;
        if (poke && (poke.kind === 'dm' || poke.kind === 'room' || poke.kind === 'inbox')) deliver?.(poke);
      } catch { /* Not for us. */ }
    });
    socket.addEventListener('close', () => {
      clearInterval(link.ping);
      if (link.socket === socket) link.socket = undefined;
      later(link);
    });
    socket.addEventListener('error', () => { /* "close" follows. */ });
  }, () => later(link));
}

/** Tries again a bit later each time, up to a minute. */
function later(link: Link) {
  if (link.closed) return;
  clearTimeout(link.retry);
  link.retry = setTimeout(() => connect(link), link.wait);
  link.wait = Math.min(60_000, link.wait * 2);
}

function close(link: Link | undefined) {
  if (!link) return;
  link.closed = true;
  clearTimeout(link.retry);
  clearInterval(link.ping);
  try { link.socket?.close(1000); } catch { /* Already closed. */ }
}

/** Listens for the player's own news, and for the chat room on screen (undefined: none). */
export function liveListen(chatRoom: unknown) {
  if (!player || player.closed) { player = { wait: 2_000, closed: false }; connect(player); }
  const wanted = typeof chatRoom === 'string' && (chatRoom === 'community' || /^[0-9a-f]{16}$/.test(chatRoom)) ? chatRoom : undefined;
  if (room && room.room === wanted && !room.closed) return;
  close(room);
  room = undefined;
  if (wanted) { room = { wait: 2_000, closed: false, room: wanted }; connect(room); }
}

/** Signed out or another account: everything closes and starts again with the new session. */
export function liveRestart() {
  const chatRoom = room?.room;
  close(player);
  close(room);
  player = room = undefined;
  liveListen(chatRoom);
}
