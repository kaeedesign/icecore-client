/** Turns any error into one short sentence for the player. The full text goes to the console. */
export function friendlyError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  const text = raw
    .replace(/^Error invoking remote method '[^']*': /, '')
    .replace(/^(?:Uncaught )?(?:\w*Error): /, '')
    .trim();
  const result = explain(text);
  if (result !== text) console.error(raw);
  return result;
}

function explain(text: string): string {
  const code = /\b(E[A-Z]{3,}|ERR_[A-Z_]+|UND_ERR_[A-Z_]+)\b/.exec(text)?.[1];
  const inside = /[\\/]instances[\\/].*[\\/](mods|resourcepacks|shaderpacks|datapacks|saves)(?:[\\/']|$)/i.exec(text)?.[1]?.toLowerCase();
  const names: Record<string, string> = { mods: 'mods', resourcepacks: 'resource packs', shaderpacks: 'shaders', datapacks: 'data packs', saves: 'worlds' };
  switch (code) {
    case 'EBUSY':
    case 'ETXTBSY':
    case 'EPERM':
    case 'EACCES':
      if (inside) return `Error: Close your instance to change ${names[inside]}.`;
      if (/[\\/]instances[\\/]/i.test(text)) return 'Error: Close your instance first.';
      return code === 'EPERM' || code === 'EACCES'
        ? `Error: Windows blocked access to a file. (${code})`
        : `Error: A file is in use. Close Minecraft and try again. (${code})`;
    case 'ENOENT': return 'Error: A file is missing. (ENOENT)';
    case 'EEXIST': return 'Error: A file with this name already exists. (EEXIST)';
    case 'ENOTEMPTY': return 'Error: The folder is not empty. Close your instance and try again. (ENOTEMPTY)';
    case 'ENOSPC': return 'Error: Your disk is full. (ENOSPC)';
    case 'EMFILE':
    case 'ENFILE': return `Error: Too many files are open. Restart the launcher. (${code})`;
    case 'EADDRINUSE': return 'Error: Another program is using the same port. Restart the launcher. (EADDRINUSE)';
    case 'ENOTFOUND':
    case 'EAI_AGAIN':
    case 'ENETUNREACH':
    case 'EHOSTUNREACH':
    case 'ERR_INTERNET_DISCONNECTED':
    case 'ERR_NAME_NOT_RESOLVED': return `Error: Check your internet connection. (${code})`;
  }
  if (code && /TIMEDOUT|TIMEOUT/.test(code) || /timed? ?out|aborted due to timeout/i.test(text)) return 'Error: The server took too long. Try again. (TIMEOUT)';
  if (code && /^(ECONN|EPIPE|UND_ERR|ERR_CONNECTION|ERR_NETWORK)/.test(code) || /fetch failed|failed to fetch/i.test(text)) return `Error: Could not connect. Try again. (${code ?? 'NETWORK'})`;
  const status = /\b(?:HTTP |error: |\()([45]\d\d)\)?/i.exec(text)?.[1];
  if (status === '401') return 'Error: Sign in again. (401)';
  if (status === '403') return 'Error: The server refused access. (403)';
  if (status === '404') return 'Error: Not found on the server. (404)';
  if (status === '429') return 'Error: Too many tries. Wait a minute. (429)';
  if (status?.startsWith('5')) return `Error: The server has a problem. Try again later. (${status})`;
  if (code) return `Error: Something went wrong. (${code})`;
  // Text written by a program instead of a person: no player needs to read it.
  if (!text || text.length > 160 || /\n|\[object |[A-Za-z]:\\|\bat \w+.*:\d+|undefined|is not a function|Cannot read|Unexpected token|JSON input|in JSON at/.test(text)) return 'Error: Something went wrong. (UNKNOWN)';
  return text;
}
