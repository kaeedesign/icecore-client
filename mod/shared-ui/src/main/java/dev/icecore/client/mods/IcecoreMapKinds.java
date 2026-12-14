package dev.icecore.client.mods;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

/** What the blocks on the map look like, read from the textures of the game and its resource packs. */
public final class IcecoreMapKinds {
    static final int NONE = 0, GRASS = 1, FOLIAGE = 2, WATER = 3, OWN = 4;

    static final class Kind {
        final String key;
        final int map;
        final boolean fluid, lava;
        /** Which colour of the biome it takes, or a fixed colour. */
        final int tint, fixed;
        /** Average colour of the top. */
        int average;
        /** How much brighter or darker each texel is, 128 for the same; one array for 1, 2, 4, 8 and 16 texels. */
        int[][] top, side;
        /** The side keeps its own colours. */
        boolean raw;
        /** Mostly holes, such as the picture of a flower. */
        boolean sparse;
        /** A plant on top, as colours with transparency; null without one. */
        int[][] over;

        Kind(String key, int map, boolean fluid) {
            this.key = key;
            this.map = map;
            this.fluid = fluid;
            average = map;
            String id = id(key);
            lava = id.contains("lava");
            int fixed = 0xFFFFFF, tint = NONE;
            if (old(key)) tint = id.equals("grass") || id.equals("leaves") || id.equals("leaves2") || id.equals("vine") || id.equals("tallgrass") || fluid && !lava ? OWN : NONE;
            else if (id.equals("grass_block") || id.equals("sugar_cane") || id.endsWith("fern")) tint = GRASS;
            else if (id.equals("water")) tint = WATER;
            else if (id.equals("birch_leaves")) fixed = 0x80A755;
            else if (id.equals("spruce_leaves")) fixed = 0x619961;
            else if (id.equals("lily_pad")) fixed = 0x208030;
            else if (id.equals("vine") || id.equals("oak_leaves") || id.equals("jungle_leaves") || id.equals("acacia_leaves") || id.equals("dark_oak_leaves") || id.equals("mangrove_leaves")) tint = FOLIAGE;
            this.tint = tint;
            this.fixed = fixed;
        }
    }

    private static final Map<String, Integer> IDS = new HashMap<String, Integer>();
    private static volatile Kind[] kinds = {new Kind("|", 0x808080, false)};

    /** The key is the block's name, a bar and the name of its texture: minecraft:oak_stairs|minecraft:block/oak_planks. */
    public static synchronized int id(String key, int map, boolean fluid) {
        Integer known = IDS.get(key);
        if (known != null) return known;
        Kind[] now = kinds;
        if (now.length >= 32000) return 0;
        Kind kind = new Kind(key, map & 0xFFFFFF, fluid);
        try {
            load(kind);
        } catch (Throwable broken) {
            kind.top = kind.side = null;
        }
        Kind[] more = java.util.Arrays.copyOf(now, now.length + 1);
        more[now.length] = kind;
        kinds = more;
        IDS.put(key, now.length);
        return now.length;
    }

    /** The same block with a plant on it. */
    static int planted(int id, String sprite) {
        Kind ground = get(id);
        return ground.key.indexOf('|') != ground.key.lastIndexOf('|') ? id : id(ground.key + "|" + sprite, ground.map, ground.fluid);
    }

    static Kind get(int id) {
        Kind[] now = kinds;
        return now[id >= 0 && id < now.length ? id : 0];
    }

    private static String id(String key) {
        String name = key.substring(0, key.indexOf('|'));
        return name.substring(name.indexOf(':') + 1);
    }

    /** Minecraft 1.8.9 calls its folder "blocks". */
    private static boolean old(String key) {
        return key.contains("blocks/");
    }

    private static void load(Kind kind) {
        String name = kind.key.substring(0, kind.key.indexOf('|'));
        String sprite = kind.key.substring(kind.key.indexOf('|') + 1);
        int bar = sprite.indexOf('|');
        if (bar >= 0) {
            String plant = sprite.substring(bar + 1);
            int[] texels = read(plant);
            if (texels != null && holes(texels) > 60) kind.over = over(texels, plant.endsWith("lily_pad") || plant.endsWith("waterlily") ? 0x208030 : plant.endsWith("sugar_cane") ? 0xB5E08A : 0xFFFFFF);
            sprite = sprite.substring(0, bar);
        }
        int colon = name.indexOf(':');
        if (colon < 0 || sprite.isEmpty()) return;
        boolean old = old(kind.key);
        String block = name.substring(0, colon + 1) + (old ? "blocks/" : "block/") + name.substring(colon + 1);
        String plain = sprite.endsWith("_side") ? sprite.substring(0, sprite.length() - 5) : sprite;
        boolean grass = name.endsWith(":grass") || name.endsWith(":grass_block") || name.endsWith(":mycelium") || name.endsWith(":podzol");
        // In 1.8.9 one block has many looks, so only its texture tells them apart.
        String id = name.substring(colon + 1);
        String ownTop = old ? null : ownTop(id), ownSide = old ? null : ownSide(id);
        String space = name.substring(0, colon + 1) + "block/";
        int[] top = kind.fluid ? read(sprite) : old && !grass ? read(plain + "_top", sprite)
            : ownTop != null ? read(space + ownTop, sprite) : read(block + "_top", block, plain + "_top", sprite);
        if (top == null) return;
        kind.sparse = !kind.fluid && !name.endsWith("leaves") && !name.endsWith("leaves2") && holes(top) > 128;
        long red = 0, green = 0, blue = 0, count = 0;
        for (int texel : top) {
            if (texel >>> 24 < 100) continue;
            red += texel >> 16 & 255;
            green += texel >> 8 & 255;
            blue += texel & 255;
            count++;
        }
        if (count == 0) return;
        kind.average = (int) (red / count) << 16 | (int) (green / count) << 8 | (int) (blue / count);
        kind.top = levels(top, kind.average);
        int[] side = kind.fluid ? null : old && !grass ? read(sprite) : ownSide != null ? read(space + ownSide, block + "_side", block, sprite) : read(block + "_side", block, sprite);
        kind.raw = side != null && grass;
        kind.side = side == null ? kind.top : levels(side, kind.raw ? 0x808080 : kind.average);
    }

    /**
     * Blocks whose top is not "name_top" and whose "name" texture is a side (or a face): guessing by name would put
     * books on top of a bookshelf, a face on top of a carved pumpkin and planks on a bed.
     */
    private static String ownTop(String id) {
        if (id.equals("bookshelf")) return "oak_planks";
        if (id.equals("dispenser") || id.equals("dropper")) return "furnace_top";
        if (id.equals("carved_pumpkin") || id.equals("jack_o_lantern")) return "pumpkin_top";
        if (id.equals("beehive")) return "beehive_end";
        if (id.equals("cut_sandstone") || id.equals("chiseled_sandstone")) return "sandstone_top";
        if (id.equals("cut_red_sandstone") || id.equals("chiseled_red_sandstone")) return "red_sandstone_top";
        if (id.endsWith("_bed")) return id.substring(0, id.length() - 4) + "_wool";
        return null;
    }

    private static String ownSide(String id) {
        if (id.equals("dispenser") || id.equals("dropper")) return "furnace_side";
        if (id.equals("carved_pumpkin") || id.equals("jack_o_lantern")) return "pumpkin_side";
        if (id.endsWith("_bed")) return id.substring(0, id.length() - 4) + "_wool";
        return null;
    }

    private static int[] read(String... names) {
        for (String name : names) {
            try (InputStream input = IcecoreHud.mapTexture(name)) {
                BufferedImage image = input == null ? null : ImageIO.read(input);
                if (image == null) continue;
                int size = image.getWidth();
                int[] result = new int[256];
                // Animations have their pictures below each other; the first one is enough.
                for (int index = 0; index < 256; index++) {
                    int x = (index & 15) * size / 16, y = (index >> 4) * size / 16;
                    result[index] = y < image.getHeight() ? image.getRGB(x, y) : 0;
                }
                return result;
            } catch (Exception missing) {
                // The next name may exist.
            }
        }
        return null;
    }

    private static int holes(int[] texels) {
        int count = 0;
        for (int texel : texels) if (texel >>> 24 < 100) count++;
        return count;
    }

    private static int[][] over(int[] texels, int tint) {
        int[][] result = new int[5][];
        for (int level = 4; level >= 0; level--) {
            int size = 1 << level, block = 16 >> level;
            result[level] = new int[size * size];
            for (int index = 0; index < size * size; index++) {
                long alpha = 0, red = 0, green = 0, blue = 0;
                for (int part = 0; part < block * block; part++) {
                    int texel = texels[(index / size * block + part / block) * 16 + index % size * block + part % block];
                    int weight = texel >>> 24 < 100 ? 0 : 255;
                    alpha += weight;
                    red += weight * (texel >> 16 & 255);
                    green += weight * (texel >> 8 & 255);
                    blue += weight * (texel & 255);
                }
                if (alpha == 0) continue;
                result[level][index] = (int) (alpha / (block * block)) << 24 | (int) (red / alpha) * (tint >> 16 & 255) / 255 << 16 | (int) (green / alpha) * (tint >> 8 & 255) / 255 << 8 | (int) (blue / alpha) * (tint & 255) / 255;
            }
        }
        return result;
    }

    private static int[][] levels(int[] texels, int average) {
        int[][] result = new int[5][];
        int[] now = new int[256];
        for (int index = 0; index < 256; index++) {
            int texel = texels[index], value = 0;
            // Holes in leaves look like the shade behind them.
            for (int shift = 16; shift >= 0; shift -= 8) value |= (texel >>> 24 < 100 ? 72 : Math.min(255, (texel >> shift & 255) * 128 / Math.max(1, average >> shift & 255))) << shift;
            now[index] = value;
        }
        result[4] = now;
        for (int level = 3; level >= 0; level--) {
            int size = 1 << level;
            int[] smaller = new int[size * size];
            for (int y = 0; y < size; y++) {
                for (int x = 0; x < size; x++) {
                    int at = y * 2 * size * 2 + x * 2, value = 0;
                    for (int shift = 16; shift >= 0; shift -= 8) value |= ((now[at] >> shift & 255) + (now[at + 1] >> shift & 255) + (now[at + size * 2] >> shift & 255) + (now[at + size * 2 + 1] >> shift & 255) >> 2) << shift;
                    smaller[y * size + x] = value;
                }
            }
            result[level] = now = smaller;
        }
        return result;
    }

    private IcecoreMapKinds() {
    }
}
