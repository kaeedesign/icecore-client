// Draws one region file (512 × 512 blocks) of a Minecraft world from above, in a worker thread so the launcher stays
// responsive. Worlds from 1.18 on (sections with block and biome palettes and surface heightmaps) are drawn, one pixel
// per block: grass, leaves and water take the colour of their biome, water is see-through with its floor showing at the
// shallows, and slopes are lit from the north-west like a relief map.
import { parentPort } from 'node:worker_threads';
import { readFileSync } from 'node:fs';
import { gunzipSync, inflateSync } from 'node:zlib';

import { packed, readNbt, type Compound } from './nbt-lite';

// ---- Block colours. Tinted blocks get their colour from the biome below.

type Tint = 'grass' | 'foliage' | 'water' | undefined;
const COLOURS: Array<[RegExp, number, Tint?]> = [
  [/water|bubble_column|kelp|seagrass/, 0x3f76e4, 'water'],
  [/lava|magma/, 0xd96415],
  [/grass_block|^minecraft:(short_)?grass$|tall_grass|fern|vine|sugar_cane/, 0x91bd59, 'grass'],
  [/spruce_leaves/, 0x5f8f5a],
  [/birch_leaves/, 0x7fa350],
  [/cherry_leaves/, 0xf0b4cf],
  [/azalea_leaves/, 0x6a9a3a],
  [/pale_oak_leaves/, 0xa3a99a],
  [/leaves/, 0x77ab2f, 'foliage'],
  [/moss|azalea/, 0x5d7a2e],
  [/lily_pad/, 0x2f8a2a],
  [/bamboo/, 0x6c9a2c],
  [/powder_snow|snow/, 0xf4f9ff],
  [/packed_ice|blue_ice/, 0x8fb3f0],
  [/ice/, 0xa6c8fa],
  [/red_sand|red_sandstone/, 0xbd6b2f],
  [/terracotta/, 0xa05a3c],
  [/sand|sandstone|suspicious_sand/, 0xdcd2a0],
  [/gravel|suspicious_gravel/, 0x8c8682],
  [/mud/, 0x3c3539],
  [/podzol/, 0x6e4c22],
  [/mycelium/, 0x7a6574],
  [/dirt_path/, 0x9c8452],
  [/farmland/, 0x6b4a2a],
  [/dirt|rooted|coarse/, 0x8b6644],
  [/clay/, 0xa2a7b5],
  [/calcite/, 0xdfe0dc],
  [/tuff/, 0x6c6d66],
  [/dripstone/, 0x86705b],
  [/deepslate/, 0x4f4f55],
  [/basalt/, 0x4c4b52],
  [/blackstone/, 0x2f2a30],
  [/netherrack|nether_wart|crimson/, 0x7b2f2f],
  [/warped/, 0x2b6f6a],
  [/soul/, 0x51402f],
  [/end_stone/, 0xdcdb9e],
  [/purpur/, 0xa97ca9],
  [/obsidian/, 0x1c1428],
  [/cherry_(log|planks|wood)/, 0xd9a3a3],
  [/birch_(log|wood)/, 0xd6cfb4],
  [/(oak|spruce|jungle|acacia|dark_oak|mangrove|pale_oak)_(log|wood)/, 0x6b5232],
  [/mangrove_roots/, 0x4e3c27],
  [/planks|fence|door|trapdoor|stairs|slab|crafting|chest|barrel|bookshelf|ladder|lectern|composter/, 0xa88757],
  [/pumpkin/, 0xd98b24],
  [/melon/, 0x7c9e2a],
  [/poppy|rose|red_tulip/, 0xb3302a],
  [/dandelion|sunflower/, 0xe6cf33],
  [/cornflower|orchid/, 0x4d6fd1],
  [/allium|lilac|peony|pink/, 0xc27bc7],
  [/flower|tulip|bluet|daisy/, 0xdedede],
  [/wheat|carrots|potatoes|beetroots|hay/, 0xc8b55a],
  [/cactus/, 0x4c8a32],
  [/dead_bush/, 0x8b6a3a],
  [/brick/, 0x94533f],
  [/copper/, 0xb87150],
  [/gold/, 0xf0d24a],
  [/iron|anvil|chain|lantern/, 0xb8b8b8],
  [/diamond/, 0x5fd8d0],
  [/emerald/, 0x3fbf6a],
  [/glass/, 0xc8e0ea],
  [/white_(wool|concrete|carpet|bed)|quartz|bone_block|white_terracotta/, 0xe9e6df],
  [/black_(wool|concrete|carpet)/, 0x1d1d21],
  [/red_(wool|concrete|carpet|bed)/, 0xa12722],
  [/blue_(wool|concrete|carpet)/, 0x35399d],
  [/green_(wool|concrete|carpet)/, 0x546d1b],
  [/yellow_(wool|concrete|carpet)/, 0xf9c627],
  [/orange_(wool|concrete|carpet)/, 0xf07613],
  [/torch|campfire|glowstone|shroomlight|sea_lantern/, 0xf2c45a],
  [/andesite/, 0x888888],
  [/diorite/, 0xbcbcbc],
  [/granite/, 0x9a6b56],
  [/stone|cobble|ore|bedrock|smooth_stone/, 0x7d7d7d],
];
const blockCache = new Map<string, [number, Tint]>();
function blockColour(name: string): [number, Tint] {
  let found = blockCache.get(name);
  if (!found) {
    const entry = COLOURS.find(([pattern]) => pattern.test(name));
    found = entry ? [entry[1], entry[2]] : [0x8f8a7a, undefined];
    blockCache.set(name, found);
  }
  return found;
}

// ---- Biome colours (grass, foliage, water), as the game tints them.

type BiomeColours = [number, number, number];
const BIOMES: Array<[RegExp, BiomeColours]> = [
  [/warm_ocean/, [0x8eb971, 0x71a74d, 0x43d5ee]],
  [/lukewarm_ocean/, [0x8eb971, 0x71a74d, 0x45adf2]],
  [/frozen_(ocean|river)|deep_frozen_ocean/, [0x80b497, 0x60a17b, 0x3938c9]],
  [/cold_ocean/, [0x8eb971, 0x71a74d, 0x3d57d6]],
  [/mangrove_swamp/, [0x6a7039, 0x8db127, 0x3a7a6a]],
  [/swamp/, [0x6a7039, 0x6a7039, 0x617b64]],
  [/cherry_grove/, [0xb6db61, 0xb6db61, 0x5db7ef]],
  [/pale_garden/, [0x778272, 0x878d76, 0x76889d]],
  [/meadow/, [0x83bb6d, 0x63a948, 0x0e4ecf]],
  [/sparse_jungle/, [0x64c73f, 0x3eb80f, 0x3f76e4]],
  [/jungle/, [0x59c93c, 0x30bb0b, 0x3f76e4]],
  [/dark_forest/, [0x507a32, 0x59ae30, 0x3f76e4]],
  [/birch_forest/, [0x88bb67, 0x6ba941, 0x3f76e4]],
  [/snowy|ice_spikes|frozen_peaks|jagged_peaks|grove/, [0x80b497, 0x60a17b, 0x3d57d6]],
  [/taiga/, [0x86b783, 0x68a464, 0x3f76e4]],
  [/windswept|stony/, [0x8ab689, 0x6da36b, 0x3f76e4]],
  [/badlands/, [0x90814d, 0x9e814d, 0x3f76e4]],
  [/savanna|desert/, [0xbfb755, 0xaea42a, 0x3f76e4]],
  [/mushroom/, [0x55c93f, 0x2bbb0f, 0x3f76e4]],
  [/forest|flower/, [0x79c05a, 0x59ae30, 0x3f76e4]],
  [/beach/, [0x91bd59, 0x77ab2f, 0x3f76e4]],
];
const PLAINS: BiomeColours = [0x91bd59, 0x77ab2f, 0x3f76e4];
const biomeCache = new Map<string, BiomeColours>();
function biomeColours(name: string) {
  let found = biomeCache.get(name);
  if (!found) {
    found = BIOMES.find(([pattern]) => pattern.test(name))?.[1] ?? PLAINS;
    biomeCache.set(name, found);
  }
  return found;
}

const isWater = (name: string) => /water|bubble_column|kelp|seagrass/.test(name);
const isAir = (name: string) => /(^|:)(cave_|void_)?air$/.test(name);

type Palette = { palette: string[]; data?: Uint32Array; bits: number };
type Column = { height: number; colour: number; tint: number; biome: BiomeColours; depth: number; floor: number };

/** The top block of each of the 256 columns of a chunk, coloured by its biome. */
function chunkColumns(chunk: Compound): Column[] | undefined {
  const heightmaps = chunk.Heightmaps as Compound | undefined;
  const surface = (heightmaps?.MOTION_BLOCKING ?? heightmaps?.WORLD_SURFACE) as Uint32Array | undefined;
  const sections = chunk.sections as Compound[] | undefined;
  if (!surface || !Array.isArray(sections) || !sections.length) return undefined;
  const status = String(chunk.Status ?? '');
  if (status && !/full/.test(status)) return undefined;
  const minY = typeof chunk.yPos === 'number' ? chunk.yPos * 16 : -64;
  const blocks = new Map<number, Palette>();
  const biomes = new Map<number, Palette>();
  for (const section of sections) {
    const y = Number(section.Y);
    const states = section.block_states as Compound | undefined;
    const palette = (states?.palette as Compound[] | undefined)?.map((entry) => String(entry.Name));
    if (palette?.length) blocks.set(y, { palette, data: states?.data as Uint32Array | undefined, bits: Math.max(4, Math.ceil(Math.log2(palette.length))) });
    const biomeTag = section.biomes as Compound | undefined;
    const biomeList = (biomeTag?.palette as string[] | undefined)?.map(String);
    if (biomeList?.length) biomes.set(y, { palette: biomeList, data: biomeTag?.data as Uint32Array | undefined, bits: Math.max(1, Math.ceil(Math.log2(biomeList.length))) });
  }
  // 256 heights packed into the longs: their count gives the bits per entry (9 for a 384-block world).
  const heightBits = Math.floor(64 / Math.ceil(256 / (surface.length / 2)));
  const blockAt = (x: number, y: number, z: number) => {
    const section = blocks.get(Math.floor(y / 16));
    if (!section) return 'minecraft:air';
    if (!section.data || section.palette.length === 1) return section.palette[0];
    return section.palette[packed(section.data, ((y & 15) * 256) + (z * 16) + x, section.bits)] ?? 'minecraft:air';
  };
  const biomeAt = (x: number, y: number, z: number) => {
    const section = biomes.get(Math.floor(y / 16));
    if (!section) return 'minecraft:plains';
    if (!section.data || section.palette.length === 1) return section.palette[0];
    return section.palette[packed(section.data, (((y & 15) >> 2) * 16) + ((z >> 2) * 4) + (x >> 2), section.bits)] ?? 'minecraft:plains';
  };
  const colourOf = (name: string, x: number, y: number, z: number) => {
    const [base, tint] = blockColour(name);
    if (!tint) return base;
    const colours = biomeColours(biomeAt(x, y, z));
    return tint === 'grass' ? colours[0] : tint === 'foliage' ? colours[1] : colours[2];
  };
  const columns: Column[] = [];
  for (let z = 0; z < 16; z++) {
    for (let x = 0; x < 16; x++) {
      let y = packed(surface, z * 16 + x, heightBits) + minY - 1;
      let name = blockAt(x, y, z);
      for (let tries = 0; tries < 4 && isAir(name); tries++) name = blockAt(x, --y, z);
      let depth = 0;
      let floor = 0;
      if (isWater(name)) {
        while (depth < 30 && isWater(blockAt(x, y - depth - 1, z))) depth++;
        depth++;
        floor = colourOf(blockAt(x, y - depth, z), x, y - depth, z);
      }
      const tint = blockColour(name)[1];
      columns.push({ height: y, colour: colourOf(name, x, y, z), tint: tint === 'grass' ? 1 : tint === 'foliage' ? 2 : tint === 'water' ? 3 : 0, biome: biomeColours(biomeAt(x, y, z)), depth, floor });
    }
  }
  return columns;
}

const channel = (colour: number, shift: number) => (colour >> shift) & 0xff;

/** A box blur over the biome colours (radius 4, as wide as the game's biome blend), only over drawn blocks. */
function blendBiomes(biome: Float32Array, heights: Int16Array) {
  const radius = 4;
  const temp = new Float32Array(biome.length);
  const pass = (from: Float32Array, to: Float32Array, horizontal: boolean) => {
    for (let line = 0; line < 512; line++) {
      for (let step = 0; step < 512; step++) {
        const at = horizontal ? line * 512 + step : step * 512 + line;
        if (heights[at] === -32768) continue;
        const sum = new Float32Array(9);
        let count = 0;
        for (let offset = -radius; offset <= radius; offset++) {
          const near = step + offset;
          if (near < 0 || near >= 512) continue;
          const other = horizontal ? line * 512 + near : near * 512 + line;
          if (heights[other] === -32768) continue;
          for (let value = 0; value < 9; value++) sum[value] += from[other * 9 + value];
          count++;
        }
        for (let value = 0; value < 9; value++) to[at * 9 + value] = sum[value] / count;
      }
    }
  };
  pass(biome, temp, true);
  pass(temp, biome, false);
}

function render(path: string) {
  const file = readFileSync(path);
  const size = 512 * 512;
  const pixels = new Uint8Array(size * 4);
  const heights = new Int16Array(size).fill(-32768);
  const colours = new Uint32Array(size);
  const depths = new Uint8Array(size);
  const floors = new Uint32Array(size);
  const tints = new Uint8Array(size);
  // Biome colours per block (grass, foliage, water as r,g,b), blended later like the game blends biome edges.
  const biome = new Float32Array(size * 9);
  let chunks = 0;
  for (let slot = 0; slot < 1024; slot++) {
    const entry = file.length >= 4096 ? file.readUInt32BE(slot * 4) : 0;
    const offset = (entry >>> 8) * 4096;
    if (!offset || offset + 5 > file.length) continue;
    try {
      const length = file.readUInt32BE(offset);
      const kind = file[offset + 4];
      const body = file.subarray(offset + 5, offset + 4 + length);
      const raw = kind === 1 ? gunzipSync(body) : kind === 2 ? inflateSync(body) : kind === 3 ? body : undefined;
      if (!raw) continue;
      const columns = chunkColumns(readNbt(raw));
      if (!columns) continue;
      chunks++;
      const baseX = (slot % 32) * 16;
      const baseZ = Math.floor(slot / 32) * 16;
      columns.forEach((column, index) => {
        const at = (baseZ + Math.floor(index / 16)) * 512 + baseX + (index % 16);
        heights[at] = column.height;
        colours[at] = column.colour;
        depths[at] = column.depth;
        floors[at] = column.floor;
        tints[at] = column.tint;
        for (let kind = 0; kind < 3; kind++) {
          biome[at * 9 + kind * 3] = channel(column.biome[kind], 16);
          biome[at * 9 + kind * 3 + 1] = channel(column.biome[kind], 8);
          biome[at * 9 + kind * 3 + 2] = channel(column.biome[kind], 0);
        }
      });
    } catch {
      // A damaged chunk stays empty; the rest of the region is still drawn.
    }
  }
  blendBiomes(biome, heights);
  for (let at = 0; at < size; at++) {
    if (!tints[at] || heights[at] === -32768) continue;
    const base = at * 9 + (tints[at] - 1) * 3;
    colours[at] = (Math.round(biome[base]) << 16) | (Math.round(biome[base + 1]) << 8) | Math.round(biome[base + 2]);
  }
  const heightAt = (x: number, z: number, fallback: number) => {
    if (x < 0 || z < 0 || x >= 512 || z >= 512) return fallback;
    const value = heights[z * 512 + x];
    return value === -32768 ? fallback : value;
  };
  for (let z = 0; z < 512; z++) {
    for (let x = 0; x < 512; x++) {
      const at = z * 512 + x;
      const height = heights[at];
      if (height === -32768) continue;
      let red: number;
      let green: number;
      let blue: number;
      const colour = colours[at];
      if (depths[at]) {
        // See-through water: the floor shows in the shallows, deep water turns dark blue.
        // Shallow water turns light and turquoise, deep water dark; a little of the floor shows near the shore.
        const shallow = Math.max(0, 1 - (depths[at] - 1) / 7);
        const dark = 1.02 - Math.min(depths[at], 24) * 0.016;
        const lift = (shift: number, amount: number) => channel(colour, shift) + (255 - channel(colour, shift)) * amount * shallow;
        const floor = (shift: number) => channel(floors[at], shift);
        red = (lift(16, 0.22) * (1 - 0.12 * shallow) + floor(16) * 0.12 * shallow) * dark;
        green = (lift(8, 0.42) * (1 - 0.12 * shallow) + floor(8) * 0.12 * shallow) * dark;
        blue = (lift(0, 0.3) * (1 - 0.12 * shallow) + floor(0) * 0.12 * shallow) * dark;
      } else {
        // Light from the north-west: slopes facing it are brighter, slopes facing away darker.
        const slope = (height - heightAt(x, z - 1, height)) + (height - heightAt(x - 1, z, height)) * 0.6;
        const shade = 1 + Math.max(-5, Math.min(5, slope)) * 0.05 + Math.max(-40, Math.min(60, height - 64)) * 0.0012;
        red = channel(colour, 16) * shade;
        green = channel(colour, 8) * shade;
        blue = channel(colour, 0) * shade;
      }
      // BGRA, the order Electron's nativeImage wants on Windows.
      pixels[at * 4] = Math.max(0, Math.min(255, blue));
      pixels[at * 4 + 1] = Math.max(0, Math.min(255, green));
      pixels[at * 4 + 2] = Math.max(0, Math.min(255, red));
      pixels[at * 4 + 3] = 255;
    }
  }
  return { pixels, chunks };
}

parentPort?.on('message', (message: { id: number; path: string }) => {
  try {
    const { pixels, chunks } = render(message.path);
    parentPort?.postMessage({ id: message.id, pixels, chunks }, [pixels.buffer]);
  } catch (error) {
    parentPort?.postMessage({ id: message.id, error: error instanceof Error ? error.message : String(error) });
  }
});
