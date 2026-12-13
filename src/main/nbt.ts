// A small reader and writer for Minecraft's NBT files (level.dat, playerdata), enough to move a player between a
// singleplayer world and a hosted server. Values keep their exact tag types, so writing a file back changes nothing else.
import { gunzipSync, gzipSync } from 'node:zlib';

export type Tag =
  | { type: 1; value: number } // byte
  | { type: 2; value: number } // short
  | { type: 3; value: number } // int
  | { type: 4; value: bigint } // long
  | { type: 5; value: number } // float
  | { type: 6; value: number } // double
  | { type: 7; value: Buffer } // byte array
  | { type: 8; value: string }
  | { type: 9; value: { itemType: number; items: Tag[] } }
  | { type: 10; value: Compound }
  | { type: 11; value: Int32Array }
  | { type: 12; value: BigInt64Array };
export type Compound = Map<string, Tag>;

class Reader {
  private at = 0;
  constructor(private readonly data: Buffer) {}
  byte() { return this.data.readInt8(this.at++); }
  ubyte() { return this.data.readUInt8(this.at++); }
  short() { const value = this.data.readInt16BE(this.at); this.at += 2; return value; }
  ushort() { const value = this.data.readUInt16BE(this.at); this.at += 2; return value; }
  int() { const value = this.data.readInt32BE(this.at); this.at += 4; return value; }
  long() { const value = this.data.readBigInt64BE(this.at); this.at += 8; return value; }
  float() { const value = this.data.readFloatBE(this.at); this.at += 4; return value; }
  double() { const value = this.data.readDoubleBE(this.at); this.at += 8; return value; }
  bytes(length: number) { const value = Buffer.from(this.data.subarray(this.at, this.at + length)); this.at += length; return value; }
  // Java's "modified UTF-8" equals UTF-8 for everything a world name or item id holds.
  string() { const length = this.ushort(); return this.bytes(length).toString('utf8'); }
  payload(type: number, depth = 0): Tag {
    if (depth > 512) throw new Error('The NBT file is nested too deeply.');
    switch (type) {
      case 1: return { type, value: this.byte() };
      case 2: return { type, value: this.short() };
      case 3: return { type, value: this.int() };
      case 4: return { type, value: this.long() };
      case 5: return { type, value: this.float() };
      case 6: return { type, value: this.double() };
      case 7: return { type, value: this.bytes(this.int()) };
      case 8: return { type, value: this.string() };
      case 9: {
        const itemType = this.ubyte();
        const count = this.int();
        const items: Tag[] = [];
        for (let index = 0; index < count; index++) items.push(this.payload(itemType, depth + 1));
        return { type, value: { itemType, items } };
      }
      case 10: {
        const value: Compound = new Map();
        for (;;) {
          const child = this.ubyte();
          if (child === 0) break;
          const name = this.string();
          value.set(name, this.payload(child, depth + 1));
        }
        return { type, value };
      }
      case 11: { const count = this.int(); const value = new Int32Array(count); for (let index = 0; index < count; index++) value[index] = this.int(); return { type, value }; }
      case 12: { const count = this.int(); const value = new BigInt64Array(count); for (let index = 0; index < count; index++) value[index] = this.long(); return { type, value }; }
      default: throw new Error(`Unknown NBT tag ${type}.`);
    }
  }
}

class Writer {
  private parts: Buffer[] = [];
  private put(size: number, write: (buffer: Buffer) => void) { const buffer = Buffer.alloc(size); write(buffer); this.parts.push(buffer); }
  byte(value: number) { this.put(1, (buffer) => buffer.writeInt8(value)); }
  ubyte(value: number) { this.put(1, (buffer) => buffer.writeUInt8(value)); }
  string(value: string) { const bytes = Buffer.from(value, 'utf8'); this.put(2, (buffer) => buffer.writeUInt16BE(bytes.length)); this.parts.push(bytes); }
  payload(tag: Tag) {
    switch (tag.type) {
      case 1: return this.byte(tag.value);
      case 2: return this.put(2, (buffer) => buffer.writeInt16BE(tag.value));
      case 3: return this.put(4, (buffer) => buffer.writeInt32BE(tag.value));
      case 4: return this.put(8, (buffer) => buffer.writeBigInt64BE(tag.value));
      case 5: return this.put(4, (buffer) => buffer.writeFloatBE(tag.value));
      case 6: return this.put(8, (buffer) => buffer.writeDoubleBE(tag.value));
      case 7: this.put(4, (buffer) => buffer.writeInt32BE(tag.value.length)); this.parts.push(tag.value); return;
      case 8: return this.string(tag.value);
      case 9:
        this.ubyte(tag.value.itemType);
        this.put(4, (buffer) => buffer.writeInt32BE(tag.value.items.length));
        for (const item of tag.value.items) this.payload(item);
        return;
      case 10:
        for (const [name, child] of tag.value) { this.ubyte(child.type); this.string(name); this.payload(child); }
        this.ubyte(0);
        return;
      case 11: this.put(4, (buffer) => buffer.writeInt32BE(tag.value.length)); for (const value of tag.value) this.put(4, (buffer) => buffer.writeInt32BE(value)); return;
      case 12: this.put(4, (buffer) => buffer.writeInt32BE(tag.value.length)); for (const value of tag.value) this.put(8, (buffer) => buffer.writeBigInt64BE(value)); return;
    }
  }
  done() { return Buffer.concat(this.parts); }
}

/** Reads a gzipped (or plain) NBT file: the root compound and its name. */
export function readNbt(file: Buffer): { name: string; root: Compound } {
  const data = file[0] === 0x1f && file[1] === 0x8b ? gunzipSync(file) : file;
  const reader = new Reader(data);
  if (reader.ubyte() !== 10) throw new Error('This is not an NBT file.');
  const name = reader.string();
  const root = reader.payload(10);
  return { name, root: (root as { type: 10; value: Compound }).value };
}

export function writeNbt(root: Compound, name = ''): Buffer {
  const writer = new Writer();
  writer.ubyte(10);
  writer.string(name);
  writer.payload({ type: 10, value: root });
  return gzipSync(writer.done());
}

export const compoundAt = (root: Compound, ...path: string[]) => {
  let current: Compound | undefined = root;
  for (const key of path) {
    const tag: Tag | undefined = current?.get(key);
    current = tag?.type === 10 ? tag.value : undefined;
  }
  return current;
};
