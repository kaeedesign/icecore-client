// What the player is doing in Minecraft right now, for the friend list: the version, and the server by its name (never
// its address) or Singleplayer. The server comes from the game log, which says "Connecting to host, port".
import { open, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { serverDisplayName } from './screenshot-places';
import { listSavedServers } from './servers';

type Playing = { version: string; loader: string; folder: string; started: number };
export type GameActivity = { version: string; loader: string; server?: string };

let playing: Playing | undefined;

export function setGamePlaying(next: Playing | undefined) {
  playing = next;
}

/** The end of the log is enough: the newest join is what counts. */
async function tail(path: string, bytes = 2 * 1024 * 1024) {
  const file = await open(path, 'r');
  try {
    const { size } = await file.stat();
    const length = Math.min(size, bytes);
    const buffer = Buffer.alloc(length);
    await file.read(buffer, 0, length, size - length);
    return buffer.toString('utf8');
  } finally {
    await file.close();
  }
}

export async function gameActivity(): Promise<GameActivity | null> {
  const game = playing;
  if (!game) return null;
  const activity: GameActivity = { version: game.version, loader: game.loader };
  const log = join(game.folder, 'logs', 'latest.log');
  try {
    // A log from before this start belongs to another session.
    if ((await stat(log)).mtimeMs < game.started - 5000) return activity;
    const lines = (await tail(log)).split('\n');
    for (let index = lines.length - 1; index >= 0; index--) {
      const line = lines[index];
      const connecting = /\]: Connecting to ([^,\s]+), (\d+)/.exec(line);
      if (connecting) {
        const saved = await listSavedServers(game.folder).catch(() => []);
        activity.server = serverDisplayName(connecting[1].toLowerCase().replace(/\.$/, ''), Number(connecting[2]), saved);
        break;
      }
      // Back in the menu after leaving a world.
      if (line.includes('Stopping singleplayer server') || line.includes('Stopping server')) break;
      if (line.includes('Starting integrated minecraft server')) {
        activity.server = 'Singleplayer';
        break;
      }
    }
  } catch { /* No log yet: the version is enough. */ }
  return activity;
}
