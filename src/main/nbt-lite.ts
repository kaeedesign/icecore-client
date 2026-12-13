// A small, fast NBT reader for world files (level.dat, chunks). Read only.
export type Value = number | string | Value[] | { [key: string]: Value } | Uint32Array | Int8Array | Int32Array;
export type Compound = { [key: string]: Value };

/** A small NBT reader. Long arrays come back as Uint32Array pairs (high, low) so bits can be read without BigInt. */
export function readNbt(data: Buffer): Compound {
  let at = 0;
  const string = () => {
    const length = data.readUInt16BE(at);
    at += 2;
    const value = data.toString('utf8', at, at + length);
    at += length;
    return value;
  };
  const payload = (type: number): Value => {
    switch (type) {
      case 1: return data.readInt8(at++);
      case 2: { const value = data.readInt16BE(at); at += 2; return value; }
      case 3: { const value = data.readInt32BE(at); at += 4; return value; }
      case 4: { const value = data.readInt32BE(at + 4); at += 8; return value; }
      case 5: { const value = data.readFloatBE(at); at += 4; return value; }
      case 6: { const value = data.readDoubleBE(at); at += 8; return value; }
      case 7: { const length = data.readInt32BE(at); at += 4; const value = new Int8Array(data.buffer.slice(data.byteOffset + at, data.byteOffset + at + length)); at += length; return value; }
      case 8: return string();
      case 9: {
        const itemType = data.readInt8(at++);
        const length = data.readInt32BE(at);
        at += 4;
        const list: Value[] = [];
        for (let index = 0; index < length; index++) list.push(payload(itemType));
        return list;
      }
      case 10: {
        const compound: Compound = {};
        for (;;) {
          const inner = data.readInt8(at++);
          if (inner === 0) return compound;
          const key = string();
          compound[key] = payload(inner);
        }
      }
      case 11: {
        const length = data.readInt32BE(at);
        at += 4;
        const value = new Int32Array(length);
        for (let index = 0; index < length; index++, at += 4) value[index] = data.readInt32BE(at);
        return value;
      }
      case 12: {
        const length = data.readInt32BE(at);
        at += 4;
        const value = new Uint32Array(length * 2);
        for (let index = 0; index < length; index++, at += 8) {
          value[index * 2] = data.readUInt32BE(at);
          value[index * 2 + 1] = data.readUInt32BE(at + 4);
        }
        return value;
      }
      default: throw new Error(`Unknown NBT tag ${type}`);
    }
  };
  const type = data.readInt8(at++);
  if (type !== 10) throw new Error('Not a compound');
  string();
  return payload(10) as Compound;
}

/** Entry `index` of a packed long array whose entries never span two longs (1.16+). */
export function packed(longs: Uint32Array, index: number, bits: number) {
  const perLong = Math.floor(64 / bits);
  const long = Math.floor(index / perLong);
  const shift = (index - long * perLong) * bits;
  const high = longs[long * 2];
  const low = longs[long * 2 + 1];
  const mask = bits >= 32 ? 0xffffffff : (1 << bits) - 1;
  if (shift >= 32) return (high >>> (shift - 32)) & mask;
  if (shift + bits <= 32) return (low >>> shift) & mask;
  return ((low >>> shift) | (high << (32 - shift))) & mask;
}

