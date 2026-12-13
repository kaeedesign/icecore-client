// The servers saved in an instance (its servers.dat), and their live status: ping, players, version and message.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Socket } from 'node:net';
import { resolveSrv } from 'node:dns/promises';

// ---- NBT, the format of servers.dat. Every tag is kept with its type, so fields the launcher does not know survive a save.

type Tag =
  | { type: 1; value: number } | { type: 2; value: number } | { type: 3; value: number } | { type: 4; value: bigint }
  | { type: 5; value: number } | { type: 6; value: number } | { type: 7; value: Buffer } | { type: 8; value: string }
  | { type: 9; itemType: number; value: Tag[] } | { type: 10; value: Map<string, Tag> }
  | { type: 11; value: number[] } | { type: 12; value: bigint[] };

class Reader {
  at = 0;
  private readonly data: Buffer;
  constructor(data: Buffer) {
    this.data = data;
  }
  private need(size: number) {
    if (this.at + size > this.data.length) throw new Error('servers.dat is cut off.');
  }
  byte() { this.need(1); return this.data.readInt8(this.at++); }
  short() { this.need(2); const value = this.data.readInt16BE(this.at); this.at += 2; return value; }
  int() { this.need(4); const value = this.data.readInt32BE(this.at); this.at += 4; return value; }
  long() { this.need(8); const value = this.data.readBigInt64BE(this.at); this.at += 8; return value; }
  float() { this.need(4); const value = this.data.readFloatBE(this.at); this.at += 4; return value; }
  double() { this.need(8); const value = this.data.readDoubleBE(this.at); this.at += 8; return value; }
  string() {
    this.need(2);
    const length = this.data.readUInt16BE(this.at);
    this.at += 2;
    this.need(length);
    const value = this.data.toString('utf8', this.at, this.at + length);
    this.at += length;
    return value;
  }
  count() {
    const length = this.int();
    if (length < 0 || length > 1_000_000) throw new Error('servers.dat is not valid.');
    return length;
  }
  payload(type: number, depth = 0): Tag {
    if (depth > 64) throw new Error('servers.dat is nested too deep.');
    switch (type) {
      case 1: return { type, value: this.byte() };
      case 2: return { type, value: this.short() };
      case 3: return { type, value: this.int() };
      case 4: return { type, value: this.long() };
      case 5: return { type, value: this.float() };
      case 6: return { type, value: this.double() };
      case 7: { const length = this.count(); this.need(length); const value = Buffer.from(this.data.subarray(this.at, this.at + length)); this.at += length; return { type, value }; }
      case 8: return { type, value: this.string() };
      case 9: {
        const itemType = this.byte();
        const length = this.count();
        const value: Tag[] = [];
        for (let index = 0; index < length; index++) value.push(this.payload(itemType, depth + 1));
        return { type, itemType, value };
      }
      case 10: {
        const value = new Map<string, Tag>();
        for (;;) {
          const inner = this.byte();
          if (inner === 0) return { type, value };
          value.set(this.string(), this.payload(inner, depth + 1));
        }
      }
      case 11: { const length = this.count(); return { type, value: Array.from({ length }, () => this.int()) }; }
      case 12: { const length = this.count(); return { type, value: Array.from({ length }, () => this.long()) }; }
      default: throw new Error('servers.dat is not valid.');
    }
  }
}

function writeTag(tag: Tag, parts: Buffer[]) {
  const number = (size: number, write: (buffer: Buffer) => void) => { const buffer = Buffer.alloc(size); write(buffer); parts.push(buffer); };
  const text = (value: string) => { const bytes = Buffer.from(value, 'utf8'); number(2, (buffer) => buffer.writeUInt16BE(bytes.length)); parts.push(bytes); };
  switch (tag.type) {
    case 1: return number(1, (buffer) => buffer.writeInt8(tag.value));
    case 2: return number(2, (buffer) => buffer.writeInt16BE(tag.value));
    case 3: return number(4, (buffer) => buffer.writeInt32BE(tag.value));
    case 4: return number(8, (buffer) => buffer.writeBigInt64BE(tag.value));
    case 5: return number(4, (buffer) => buffer.writeFloatBE(tag.value));
    case 6: return number(8, (buffer) => buffer.writeDoubleBE(tag.value));
    case 7: number(4, (buffer) => buffer.writeInt32BE(tag.value.length)); parts.push(tag.value); return;
    case 8: return text(tag.value);
    case 9:
      number(1, (buffer) => buffer.writeInt8(tag.value.length ? tag.itemType : 0));
      number(4, (buffer) => buffer.writeInt32BE(tag.value.length));
      for (const item of tag.value) writeTag(item, parts);
      return;
    case 10:
      for (const [name, inner] of tag.value) {
        number(1, (buffer) => buffer.writeInt8(inner.type));
        text(name);
        writeTag(inner, parts);
      }
      number(1, (buffer) => buffer.writeInt8(0));
      return;
    case 11: number(4, (buffer) => buffer.writeInt32BE(tag.value.length)); for (const value of tag.value) number(4, (buffer) => buffer.writeInt32BE(value)); return;
    case 12: number(4, (buffer) => buffer.writeInt32BE(tag.value.length)); for (const value of tag.value) number(8, (buffer) => buffer.writeBigInt64BE(value)); return;
  }
}

// ---- Saved servers

export type SavedServer = { name: string; address: string; icon?: string };

const serversFile = (instanceFolder: string) => join(instanceFolder, 'servers.dat');

async function readServerTags(instanceFolder: string) {
  let data: Buffer;
  try {
    data = await readFile(serversFile(instanceFolder));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { root: new Map<string, Tag>(), list: [] as Tag[] };
    throw error;
  }
  if (data[0] === 0x1f && data[1] === 0x8b) throw new Error('This servers.dat is compressed, which the game never does. It was not changed.');
  const reader = new Reader(data);
  if (reader.byte() !== 10) throw new Error('servers.dat is not valid.');
  reader.string();
  const root = (reader.payload(10) as { type: 10; value: Map<string, Tag> }).value;
  const servers = root.get('servers');
  return { root, list: servers?.type === 9 ? servers.value : [] };
}

const text = (tag: Tag | undefined) => (tag?.type === 8 ? tag.value : '');

export async function listSavedServers(instanceFolder: string): Promise<SavedServer[]> {
  const { list } = await readServerTags(instanceFolder);
  return list.flatMap((entry) => {
    if (entry.type !== 10 || entry.value.get('hidden')?.value === 1) return [];
    const address = text(entry.value.get('ip')).trim();
    if (!address) return [];
    const icon = text(entry.value.get('icon'));
    return [{ name: text(entry.value.get('name')) || address, address, ...(/^[A-Za-z0-9+/=]{20,}$/.test(icon) ? { icon: `data:image/png;base64,${icon}` } : {}) }];
  });
}

async function saveServerTags(instanceFolder: string, root: Map<string, Tag>, list: Tag[]) {
  root.set('servers', { type: 9, itemType: 10, value: list });
  const parts: Buffer[] = [Buffer.from([10, 0, 0])];
  writeTag({ type: 10, value: root }, parts);
  // Written next to it first, so a crash never leaves half a file; the game keeps the old one as servers.dat_old too.
  const file = serversFile(instanceFolder);
  // An instance that was never started has no folder yet.
  await mkdir(instanceFolder, { recursive: true });
  await writeFile(`${file}.icecore`, Buffer.concat(parts));
  await rename(`${file}.icecore`, file);
}

/** Checks a server address as players type it: a host name or IP, with an optional port. */
export function cleanAddress(value: unknown) {
  const address = typeof value === 'string' ? value.trim() : '';
  const match = /^(\[[0-9a-fA-F:]+\]|[A-Za-z0-9.-]{1,253})(?::(\d{1,5}))?$/.exec(address);
  if (!match || (match[2] && (Number(match[2]) < 1 || Number(match[2]) > 65535))) throw new Error('Enter a server address like play.example.net or play.example.net:25565.');
  return address;
}

export async function addSavedServer(instanceFolder: string, name: unknown, address: unknown) {
  const clean = cleanAddress(address);
  const title = typeof name === 'string' && name.trim() ? name.trim().slice(0, 64) : clean;
  const { root, list } = await readServerTags(instanceFolder);
  if (list.some((entry) => entry.type === 10 && text(entry.value.get('ip')).trim().toLowerCase() === clean.toLowerCase())) throw new Error('That server is already in the list.');
  list.push({ type: 10, value: new Map<string, Tag>([['name', { type: 8, value: title }], ['ip', { type: 8, value: clean }]]) });
  await saveServerTags(instanceFolder, root, list);
  return listSavedServers(instanceFolder);
}

export async function removeSavedServer(instanceFolder: string, address: unknown) {
  const clean = cleanAddress(address).toLowerCase();
  const { root, list } = await readServerTags(instanceFolder);
  const kept = list.filter((entry) => !(entry.type === 10 && text(entry.value.get('ip')).trim().toLowerCase() === clean));
  if (kept.length !== list.length) await saveServerTags(instanceFolder, root, kept);
  return listSavedServers(instanceFolder);
}

// ---- Live status (the same "server list ping" the game uses)

/** What a modded server says about its mods. Forge lists them; NeoForge and others only say that mods are there. */
export type ServerMods = { loader: 'forge' | 'neoforge' | 'unknown'; listed: boolean; truncated: boolean; mods: Array<{ id: string; version: string; serverOnly: boolean }> };
export type ServerStatus = { online: true; latency: number; players: number; max: number; version: string; motd: string; favicon?: string; sample: string[]; modded?: ServerMods } | { online: false; error: string };

/** Forge 1.18+ packs its mod list into a string of 15-bit characters (ServerStatusPing.encodeOptimized). */
function decodeForgeData(text: string) {
  if (text.length < 2) return undefined;
  const size = text.charCodeAt(0) | (text.charCodeAt(1) << 15);
  if (size > 4 * 1024 * 1024) return undefined;
  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (let index = 2; index < text.length; index++) {
    while (bits >= 8) {
      bytes.push(buffer & 0xff);
      buffer >>>= 8;
      bits -= 8;
    }
    buffer |= (text.charCodeAt(index) & 0x7fff) << bits;
    bits += 15;
  }
  while (bytes.length < size) {
    bytes.push(buffer & 0xff);
    buffer >>>= 8;
    bits -= 8;
  }
  const data = Buffer.from(bytes.slice(0, size));
  let at = 0;
  const need = (count: number) => {
    if (at + count > data.length) throw new Error('short');
  };
  const varint = () => {
    const read = readVarInt(data, at);
    if (!read) throw new Error('short');
    at += read.size;
    return read.value;
  };
  const utf = () => {
    const length = varint();
    need(length);
    const value = data.toString('utf8', at, at + length);
    at += length;
    return value;
  };
  need(3);
  const truncated = data[at++] !== 0;
  const count = data.readUInt16BE(at);
  at += 2;
  const mods: ServerMods['mods'] = [];
  for (let index = 0; index < count; index++) {
    const flag = varint();
    const id = utf();
    const serverOnly = (flag & 1) !== 0;
    const version = serverOnly ? '' : utf();
    for (let channel = 0; channel < flag >>> 1; channel++) {
      utf();
      utf();
      need(1);
      at++;
    }
    mods.push({ id, version, serverOnly });
  }
  return { truncated, mods };
}

/** Reads the mod information servers add to their status, in the forms Forge, older Forge and NeoForge use. */
export function serverModsOf(status: Record<string, unknown> | undefined): ServerMods | undefined {
  const forge = status?.forgeData as { d?: unknown; mods?: unknown; truncated?: unknown } | undefined;
  if (forge && typeof forge === 'object') {
    if (typeof forge.d === 'string') {
      try {
        const decoded = decodeForgeData(forge.d);
        if (decoded) return { loader: 'forge', listed: true, ...decoded };
      } catch {
        return { loader: 'forge', listed: false, truncated: true, mods: [] };
      }
    }
    if (Array.isArray(forge.mods)) {
      const mods = forge.mods.flatMap((entry: { modId?: unknown; modmarker?: unknown }) => typeof entry?.modId === 'string'
        ? [{ id: entry.modId, version: String(entry.modmarker ?? ''), serverOnly: /IGNORESERVERONLY|OHNOES|not required/i.test(String(entry.modmarker ?? '')) }]
        : []);
      return { loader: 'forge', listed: true, truncated: forge.truncated === true, mods };
    }
  }
  const legacy = status?.modinfo as { modList?: unknown } | undefined;
  if (legacy && Array.isArray(legacy.modList)) {
    const mods = legacy.modList.flatMap((entry: { modid?: unknown; version?: unknown }) => (typeof entry?.modid === 'string' ? [{ id: entry.modid, version: String(entry.version ?? ''), serverOnly: false }] : []));
    return { loader: 'forge', listed: true, truncated: false, mods };
  }
  if (status?.isModded === true) return { loader: 'neoforge', listed: false, truncated: false, mods: [] };
  return undefined;
}

function varInt(value: number) {
  const bytes: number[] = [];
  let rest = value >>> 0;
  do {
    let byte = rest & 0x7f;
    rest >>>= 7;
    if (rest) byte |= 0x80;
    bytes.push(byte);
  } while (rest);
  return Buffer.from(bytes);
}

function packet(id: number, ...fields: Buffer[]) {
  const body = Buffer.concat([varInt(id), ...fields]);
  return Buffer.concat([varInt(body.length), body]);
}

/** Reads a VarInt at a position; undefined when more data is needed. */
function readVarInt(data: Buffer, at: number): { value: number; size: number } | undefined {
  let value = 0;
  for (let index = 0; index < 5; index++) {
    if (at + index >= data.length) return undefined;
    const byte = data[at + index];
    value |= (byte & 0x7f) << (7 * index);
    if (!(byte & 0x80)) return { value, size: index + 1 };
  }
  throw new Error('The server sent something unexpected.');
}

/** The plain text of a server message, which can be a string or a chat component with colours. */
function plainText(value: unknown, depth = 0): string {
  if (depth > 20) return '';
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map((part) => plainText(part, depth + 1)).join('');
  if (value && typeof value === 'object') {
    const part = value as { text?: unknown; translate?: unknown; extra?: unknown };
    return plainText(part.text ?? part.translate ?? '', depth + 1) + plainText(part.extra ?? '', depth + 1);
  }
  return '';
}

/** Where a server really is: Minecraft first asks DNS for a _minecraft._tcp record when no port is given. */
async function locate(address: string) {
  const match = /^(\[[0-9a-fA-F:]+\]|[^:]+)(?::(\d+))?$/.exec(address)!;
  const host = match[1].replace(/^\[|\]$/g, '');
  if (match[2]) return { host, port: Number(match[2]), shownHost: host };
  if (!/^[\d.]+$/.test(host) && !host.includes(':')) {
    try {
      const [record] = await resolveSrv(`_minecraft._tcp.${host}`);
      if (record) return { host: record.name, port: record.port, shownHost: host };
    } catch {
      // Most servers have no such record.
    }
  }
  return { host, port: 25565, shownHost: host };
}

export async function pingServer(address: unknown, timeoutMs = 5000): Promise<ServerStatus> {
  let clean: string;
  try {
    clean = cleanAddress(address);
  } catch (error) {
    return { online: false, error: (error as Error).message };
  }
  const { host, port, shownHost } = await locate(clean);
  return new Promise((resolve) => {
    const socket = new Socket();
    let data = Buffer.alloc(0);
    let status: Record<string, unknown> | undefined;
    let sent = 0;
    let done = false;
    const finish = (result: ServerStatus) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      socket.destroy();
      resolve(result);
    };
    const timer = setTimeout(() => finish({ online: false, error: 'No answer' }), timeoutMs);
    const answered = (latency: number) => {
      const players = (status?.players ?? {}) as { online?: unknown; max?: unknown; sample?: unknown };
      const favicon = typeof status?.favicon === 'string' && status.favicon.startsWith('data:image/png;base64,') && status.favicon.length < 200_000 ? status.favicon : undefined;
      const modded = serverModsOf(status);
      const sample = Array.isArray(players.sample) ? players.sample.flatMap((entry) => (typeof entry?.name === 'string' ? [plainText(entry.name).replace(/§./g, '')] : [])).slice(0, 12) : [];
      finish({
        online: true,
        latency: Math.max(0, Math.round(latency)),
        players: Number(players.online) || 0,
        max: Number(players.max) || 0,
        version: plainText((status?.version as { name?: unknown } | undefined)?.name ?? '').replace(/§./g, '').slice(0, 60),
        motd: plainText(status?.description ?? '').replace(/§./g, '').slice(0, 300),
        ...(favicon ? { favicon } : {}),
        sample,
        ...(modded ? { modded } : {}),
      });
    };
    socket.setNoDelay(true);
    socket.on('error', () => finish({ online: false, error: 'Offline' }));
    socket.on('close', () => { if (status) answered(Date.now() - sent); else finish({ online: false, error: 'Offline' }); });
    socket.connect(port, host, () => {
      const hostBytes = Buffer.from(shownHost, 'utf8');
      const portBytes = Buffer.alloc(2);
      portBytes.writeUInt16BE(port);
      // Handshake for "status" (next state 1), then the status request.
      socket.write(Buffer.concat([packet(0, varInt(767), varInt(hostBytes.length), hostBytes, portBytes, varInt(1)), packet(0)]));
    });
    socket.on('data', (chunk) => {
      data = Buffer.concat([data, chunk]);
      if (data.length > 4 * 1024 * 1024) return finish({ online: false, error: 'The server sent too much' });
      try {
        for (;;) {
          const length = readVarInt(data, 0);
          if (!length || data.length < length.size + length.value) return;
          const body = data.subarray(length.size, length.size + length.value);
          data = data.subarray(length.size + length.value);
          const id = readVarInt(body, 0);
          if (!id) return;
          if (id.value === 0 && !status) {
            const size = readVarInt(body, id.size);
            if (!size) throw new Error('bad');
            status = JSON.parse(body.toString('utf8', id.size + size.size, id.size + size.size + size.value)) as Record<string, unknown>;
            // The ping packet: the time it takes to come back is the latency the game shows.
            const payload = Buffer.alloc(8);
            payload.writeBigInt64BE(BigInt(Date.now()));
            sent = Date.now();
            socket.write(packet(1, payload));
          } else if (id.value === 1 && status) {
            return answered(Date.now() - sent);
          }
        }
      } catch {
        finish({ online: false, error: 'The server sent something unexpected' });
      }
    });
  });
}

/**
 * Game arguments that make the game join a server right away: quick play since 1.20, the old --server before.
 * Version names like 26.1 are newer than 1.20 too.
 */
export async function joinServerArgs(version: string, address: string) {
  const clean = cleanAddress(address);
  const [major, minor] = version.split('.').map(Number);
  // Quick play looks up the server itself, like the server list does.
  if (major > 1 || (major === 1 && minor >= 20)) return ['--quickPlayMultiplayer', clean];
  // The old way takes host and port as they are, so the DNS record is looked up here.
  const { host, port } = await locate(clean);
  return ['--server', host, '--port', String(port)];
}
