package dev.icecore.client.mods;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.zip.GZIPInputStream;
import java.util.zip.GZIPOutputStream;

/**
 * What the player has seen of the world: the colour and height of every column, kept in config/icecore-map.
 * Also paints it, straight from above or at an angle.
 */
public final class IcecoreMap {
    /** One loaded chunk. Blocks are numbers of {@link IcecoreMapKinds}, 0 for what the map looks through. */
    public interface Blocks {
        int bottom();
        /** The highest block of a column. */
        int top(int x, int z);
        int at(int x, int y, int z);
        /** The colour of the biome for grass (1), leaves (2), water (3) or what the block itself says (4). */
        int tint(int x, int y, int z, int type);
        /** The texture of a flower or another small plant here, or null. */
        default String plant(int x, int y, int z) { return null; }
    }

    public static final int PLAYER = 0, HOSTILE = 1, PASSIVE = 2, ITEM = 3;

    public static final class Blip {
        public double x, y, z;
        public int kind;
        public String name = "";
    }

    /** What else a map can show about the moment. */
    public static final class Scene {
        public final List<Blip> blips = new ArrayList<Blip>();
        public String biome = "";
        /** 0 to 23999. */
        public long time;
        /** No light of the sky where the player stands. */
        public boolean dark;
        /** A dimension with a roof, such as the Nether. */
        public boolean roofed;

        public void add(double x, double y, double z, int kind, String name) {
            if (blips.size() >= 200) return;
            Blip blip = new Blip();
            blip.x = x;
            blip.y = y;
            blip.z = z;
            blip.kind = kind;
            blip.name = name;
            blips.add(blip);
        }
    }

    /** Pixels that each Minecraft version turns into a texture. */
    public static final class Picture {
        public final String name;
        public int[] argb = new int[0];
        public int width, height;
        /** The pixels changed since they were last uploaded. */
        public boolean dirty;
        /** Softly scaled instead of with sharp pixels. */
        public boolean smooth;
        /** Belongs to the version's canvas. */
        public Object texture;

        Picture(String name) {
            this.name = name;
        }
    }

    // ---- Storage

    private static final int SIZE = 256;

    /** Every column has what is seen from above, down to "low", and what is under that. */
    static final class Cells {
        final int[] color = new int[SIZE * SIZE], under = new int[SIZE * SIZE];
        final short[] height = new short[SIZE * SIZE], low = new short[SIZE * SIZE], floor = new short[SIZE * SIZE];
        final short[] kind = new short[SIZE * SIZE], underKind = new short[SIZE * SIZE];
        /** Where the blocks under the floor end above empty space, or UNKNOWN where they go on down. */
        final short[] deep = new short[SIZE * SIZE];

        Cells() {
            Arrays.fill(deep, UNKNOWN);
        }
    }

    static final short UNKNOWN = Short.MIN_VALUE;

    static final class Tile {
        final int x, z;
        volatile Cells cells;
        /** Sun and shade, 128 is normal. */
        volatile byte[] light;
        volatile boolean dirty, stale;
        private long lightAt;
        volatile long used = System.currentTimeMillis();

        Tile(int x, int z) {
            this.x = x;
            this.z = z;
        }

        synchronized Cells allocate() {
            if (cells == null) cells = new Cells();
            return cells;
        }
    }

    /** One dimension of one world, or its caves around one height. */
    static final class Level {
        final File folder;
        final ConcurrentHashMap<Long, Tile> tiles = new ConcurrentHashMap<Long, Tile>();

        Level(File folder) {
            this.folder = folder;
        }

        Tile tile(int x, int z) {
            Long key = (long) x << 32 | z & 0xFFFFFFFFL;
            Tile tile = tiles.get(key);
            if (tile == null) {
                final Tile made = new Tile(x, z);
                tile = tiles.putIfAbsent(key, made);
                if (tile == null) {
                    tile = made;
                    if (folder != null) DISK.execute(() -> {
                        read(folder, made);
                        shadowed(made);
                    });
                }
            }
            return tile;
        }

        /** The height at a column, or Integer.MIN_VALUE where nothing is known. */
        int height(int x, int z) {
            Cells cells = tile(x >> 8, z >> 8).cells;
            int index = (z & 255) << 8 | x & 255;
            return cells == null || cells.color[index] == 0 ? Integer.MIN_VALUE : cells.height[index];
        }

        /** Only what is in memory already. */
        Tile known(int x, int z) {
            return tiles.get((long) x << 32 | z & 0xFFFFFFFFL);
        }

        /** Shadows of a tile reach into the ones next to it. */
        void shadowed(Tile tile) {
            for (int x = -1; x <= 1; x++) {
                for (int z = -1; z <= 1; z++) {
                    Tile near = known(tile.x + x, tile.z + z);
                    if (near != null) near.stale = true;
                }
            }
        }
    }

    private static final ExecutorService DISK = thread("ICECORE map files");
    private static final ExecutorService PAINTER = thread("ICECORE map painter");
    private static final Map<String, Level> LEVELS = new ConcurrentHashMap<String, Level>();

    private static ExecutorService thread(String name) {
        return Executors.newSingleThreadExecutor(task -> {
            Thread thread = new Thread(task, name);
            thread.setDaemon(true);
            thread.setPriority(Thread.NORM_PRIORITY - 1);
            return thread;
        });
    }

    private static String safe(String text) {
        StringBuilder result = new StringBuilder();
        for (int index = 0; index < text.length() && result.length() < 40; index++) {
            char c = Character.toLowerCase(text.charAt(index));
            result.append(c >= 'a' && c <= 'z' || c >= '0' && c <= '9' || c == '-' ? c : '_');
        }
        return result + "-" + Integer.toHexString(text.hashCode());
    }

    static Level level(String world, String dimension, String layer) {
        String key = world + '\n' + dimension + '\n' + layer;
        Level level = LEVELS.get(key);
        if (level == null) {
            File base = IcecoreMods.directory();
            // A world without a name could be any world, so it is never saved.
            boolean kept = base != null && !world.isEmpty();
            level = new Level(kept ? new File(base, "icecore-map/" + safe(world) + "/" + safe(dimension) + "/" + layer) : null);
            LEVELS.put(key, level);
        }
        return level;
    }

    private static File file(File folder, Tile tile) {
        return new File(folder, tile.x + "_" + tile.z + ".map");
    }

    private static void read(File folder, Tile tile) {
        File file = file(folder, tile);
        if (!file.isFile()) return;
        Cells cells = new Cells();
        try (DataInputStream input = new DataInputStream(new BufferedInputStream(new GZIPInputStream(new FileInputStream(file)), 65536))) {
            int version = input.readInt();
            if (version < 1 || version > 4) return;
            for (int index = 0; index < cells.color.length; index++) cells.color[index] = input.readInt();
            read(input, cells.height);
            if (version >= 2) {
                short[] ids = new short[input.readUnsignedShort()];
                for (int index = 0; index < ids.length; index++) ids[index] = (short) IcecoreMapKinds.id(input.readUTF(), input.readInt(), input.readBoolean());
                for (int index = 0; index < cells.under.length; index++) cells.under[index] = input.readInt();
                read(input, cells.low);
                read(input, cells.floor);
                read(input, cells.kind);
                read(input, cells.underKind);
                if (version >= 4) read(input, cells.deep);
                for (int index = 0; index < cells.kind.length; index++) {
                    cells.kind[index] = ids[cells.kind[index]];
                    cells.underKind[index] = ids[cells.underKind[index]];
                    // Older files have flowers as whole blocks.
                    if (version == 2 && IcecoreMapKinds.get(cells.kind[index]).sparse) {
                        cells.kind[index] = cells.underKind[index];
                        cells.color[index] = cells.under[index];
                        cells.height[index] = cells.low[index] = cells.floor[index];
                        cells.floor[index]--;
                    }
                }
            } else {
                for (int index = 0; index < cells.under.length; index++) {
                    cells.under[index] = cells.color[index];
                    cells.low[index] = cells.height[index];
                    cells.floor[index] = (short) (cells.height[index] - 1);
                }
            }
        } catch (Exception broken) {
            return;
        }
        synchronized (tile) {
            Cells seen = tile.cells;
            if (seen != null) {
                // What was seen since is newer than the file.
                for (int index = 0; index < seen.color.length; index++) {
                    if (seen.color[index] == 0) continue;
                    cells.color[index] = seen.color[index];
                    cells.under[index] = seen.under[index];
                    cells.height[index] = seen.height[index];
                    cells.low[index] = seen.low[index];
                    cells.floor[index] = seen.floor[index];
                    cells.kind[index] = seen.kind[index];
                    cells.underKind[index] = seen.underKind[index];
                    cells.deep[index] = seen.deep[index];
                }
            }
            tile.cells = cells;
        }
    }

    private static void read(DataInputStream input, short[] into) throws java.io.IOException {
        for (int index = 0; index < into.length; index++) into[index] = input.readShort();
    }

    private static void write(File folder, Tile tile) {
        tile.dirty = false;
        if (!folder.isDirectory() && !folder.mkdirs()) return;
        File target = file(folder, tile);
        File part = new File(folder, target.getName() + ".part");
        try {
            try (DataOutputStream output = new DataOutputStream(new BufferedOutputStream(new GZIPOutputStream(new FileOutputStream(part)), 65536))) {
                Cells cells = tile.cells;
                short[] kind = cells.kind.clone(), under = cells.underKind.clone();
                // Numbers of kinds change with every start of the game, their names do not.
                Map<Short, Short> numbers = new java.util.LinkedHashMap<Short, Short>();
                for (short[] ids : new short[][] {kind, under}) {
                    for (int index = 0; index < ids.length; index++) {
                        Short number = numbers.get(ids[index]);
                        if (number == null) numbers.put(ids[index], number = (short) numbers.size());
                        ids[index] = number;
                    }
                }
                output.writeInt(4);
                for (int value : cells.color) output.writeInt(value);
                for (short value : cells.height) output.writeShort(value);
                output.writeShort(numbers.size());
                for (Short id : numbers.keySet()) {
                    IcecoreMapKinds.Kind one = IcecoreMapKinds.get(id);
                    output.writeUTF(one.key);
                    output.writeInt(one.map);
                    output.writeBoolean(one.fluid);
                }
                for (int value : cells.under) output.writeInt(value);
                for (short[] values : new short[][] {cells.low, cells.floor, kind, under, cells.deep}) for (short value : values) output.writeShort(value);
            }
            java.nio.file.Files.move(part.toPath(), target.toPath(), java.nio.file.StandardCopyOption.REPLACE_EXISTING);
        } catch (Exception failed) {
            tile.dirty = true;
        }
    }

    private static void saveAll() {
        for (final Level level : LEVELS.values()) {
            if (level.folder == null) continue;
            for (final Tile tile : level.tiles.values()) if (tile.dirty) DISK.execute(() -> write(level.folder, tile));
        }
    }

    /** Forgets tiles nobody looked at for a while, so that memory use stays small. */
    private static void tidy() {
        int count = 0;
        for (Level level : LEVELS.values()) count += level.tiles.size();
        if (count < 100) return;
        long old = System.currentTimeMillis() - 10000L;
        for (Level level : LEVELS.values()) {
            for (Map.Entry<Long, Tile> entry : level.tiles.entrySet()) {
                Tile tile = entry.getValue();
                if (!tile.dirty && tile.used < old) level.tiles.remove(entry.getKey());
            }
        }
    }

    /** Deletes one level from memory and disk. */
    static void clear(final Level level) {
        level.tiles.clear();
        if (level.folder == null) return;
        DISK.execute(() -> {
            File[] files = level.folder.listFiles();
            if (files != null) for (File file : files) if (file.getName().endsWith(".map")) file.delete();
            level.tiles.clear();
        });
    }

    // ---- Looking at the world

    static final Scene SCENE = new Scene();
    private static int ticks, spiral;
    private static int[] order = new int[0];
    private static final int RADIUS = 16;
    private static final int[] COLORS = new int[256], HEIGHTS = new int[256], LOWS = new int[256], FLOORS = new int[256], KINDS = new int[256], UNDERS = new int[256], UNDER_KINDS = new int[256], DEEPS = new int[256];
    static double lastX, lastY, lastZ;
    static long tickNanos;

    static boolean wanted() {
        return IcecoreMods.MINIMAP.enabled || IcecoreMods.WORLD_MAP.enabled;
    }

    /** "surface", "nether" or the caves around the player's height. */
    static String layer() {
        if (SCENE.roofed) return "roofed";
        return SCENE.dark && caves() ? caveLayer() : "surface";
    }

    static String caveLayer() {
        return "cave" + (int) Math.floor(IcecoreHud.data().y / 16.0);
    }

    private static boolean caves() {
        return IcecoreMods.MINIMAP.enabled ? IcecoreMods.MINIMAP.on("caves") : IcecoreMods.WORLD_MAP.on("caves");
    }

    static Level current() {
        IcecoreHud.Data data = IcecoreHud.data();
        return level(data.world, data.dimension, layer());
    }

    /** Once per tick in a world, with the player's place of the tick before. */
    static void tick(IcecoreHud.Game game, double beforeX, double beforeY, double beforeZ) {
        if (!wanted()) return;
        IcecoreHud.Data data = IcecoreHud.data();
        boolean jumped = Math.abs(data.x - beforeX) + Math.abs(data.z - beforeZ) > 20.0;
        lastX = jumped ? data.x : beforeX;
        lastY = jumped ? data.y : beforeY;
        lastZ = jumped ? data.z : beforeZ;
        tickNanos = System.nanoTime();
        if (ticks % 2 == 0) {
            SCENE.blips.clear();
            game.mapScene(SCENE);
        }
        ticks++;
        if (order.length == 0) order = spiral();
        Level level = current();
        String layer = layer();
        int centerX = (int) Math.floor(data.x) >> 4;
        int centerZ = (int) Math.floor(data.z) >> 4;
        // The closest chunks change the most, the others are looked at one after another.
        scan(game, level, layer, centerX + order[ticks % 9 * 2], centerZ + order[ticks % 9 * 2 + 1]);
        int done = 0;
        for (int tries = 0; tries < 24 && done < 3; tries++) {
            spiral = (spiral + 1) % (order.length / 2);
            if (scan(game, level, layer, centerX + order[spiral * 2], centerZ + order[spiral * 2 + 1])) done++;
        }
        if (ticks % 200 == 0) {
            saveAll();
            tidy();
        }
    }

    static void leave() {
        if (LEVELS.isEmpty()) return;
        saveAll();
        LEVELS.clear();
        SCENE.blips.clear();
        SCENE.dark = SCENE.roofed = false;
        spiral = 0;
    }

    private static int[] spiral() {
        List<int[]> all = new ArrayList<int[]>();
        for (int x = -RADIUS; x <= RADIUS; x++) for (int z = -RADIUS; z <= RADIUS; z++) if (x * x + z * z <= RADIUS * RADIUS) all.add(new int[] {x, z});
        all.sort((a, b) -> Integer.compare(a[0] * a[0] + a[1] * a[1], b[0] * b[0] + b[1] * b[1]));
        int[] result = new int[all.size() * 2];
        for (int index = 0; index < all.size(); index++) {
            result[index * 2] = all.get(index)[0];
            result[index * 2 + 1] = all.get(index)[1];
        }
        return result;
    }

    private static boolean scan(IcecoreHud.Game game, Level level, String layer, int chunkX, int chunkZ) {
        Blocks blocks = game.mapChunk(chunkX, chunkZ);
        if (blocks == null) return false;
        if (layer.equals("surface")) surface(blocks);
        else inside(blocks, (int) Math.floor(IcecoreHud.data().y) + 1);
        Tile tile = level.tile(chunkX >> 4, chunkZ >> 4);
        tile.used = System.currentTimeMillis();
        if (tile.cells == null) level.shadowed(tile);
        int base = (chunkZ & 15) << 12 | (chunkX & 15) << 4;
        synchronized (tile) {
            Cells cells = tile.allocate();
            for (int index = 0; index < 256; index++) {
                int spot = base + ((index >> 4) << 8) + (index & 15);
                if (COLORS[index] == 0 || cells.color[spot] == COLORS[index] && cells.height[spot] == HEIGHTS[index] && cells.kind[spot] == KINDS[index] && cells.under[spot] == UNDERS[index]
                    && cells.low[spot] == LOWS[index] && cells.floor[spot] == FLOORS[index] && cells.underKind[spot] == UNDER_KINDS[index] && cells.deep[spot] == DEEPS[index]) continue;
                if (cells.height[spot] != HEIGHTS[index] || cells.color[spot] == 0) tile.stale = true;
                cells.height[spot] = (short) HEIGHTS[index];
                cells.low[spot] = (short) LOWS[index];
                cells.floor[spot] = (short) FLOORS[index];
                cells.kind[spot] = (short) KINDS[index];
                cells.under[spot] = UNDERS[index];
                cells.underKind[spot] = (short) UNDER_KINDS[index];
                cells.deep[spot] = (short) DEEPS[index];
                cells.color[spot] = COLORS[index];
                tile.dirty = true;
            }
        }
        return true;
    }

    private static int scaled(int color, float amount) {
        int red = Math.min(255, Math.round((color >> 16 & 255) * amount));
        int green = Math.min(255, Math.round((color >> 8 & 255) * amount));
        int blue = Math.min(255, Math.round((color & 255) * amount));
        return 0xFF000000 | red << 16 | green << 8 | blue;
    }

    private static int color(Blocks blocks, int x, int y, int z, int id) {
        IcecoreMapKinds.Kind kind = IcecoreMapKinds.get(id);
        int tint = kind.tint == IcecoreMapKinds.NONE ? kind.fixed : blocks.tint(x, y, z, kind.tint);
        if (kind.top == null) return 0xFF000000 | kind.map;
        int color = 0xFF000000;
        for (int shift = 16; shift >= 0; shift -= 8) color |= (kind.average >> shift & 255) * (tint >> shift & 255) / 255 << shift;
        return color;
    }

    /** Fills in one column whose highest seen block is here. */
    private static void column(Blocks blocks, int index, int y, int id, int bottom) {
        int x = index & 15, z = index >> 4;
        boolean fluid = IcecoreMapKinds.get(id).fluid;
        HEIGHTS[index] = y;
        KINDS[index] = id;
        COLORS[index] = color(blocks, x, y, z, id);
        int low = y, next = 0, most = fluid ? 16 : 8;
        while (low > bottom && y - low < most && (next = blocks.at(x, low - 1, z)) == id) low--;
        LOWS[index] = low;
        int floor = low - 1;
        int end = Math.max(bottom, low - 40);
        while (next == 0 && floor > end) next = blocks.at(x, --floor, z);
        boolean hanging = next == 0;
        if (hanging) {
            // Nothing under it: it ends with its own lowest block instead of reaching down.
            next = id;
            floor = low - 1;
        }
        // Flowers are painted onto the ground they stand on.
        String plant = blocks.plant(x, y + 1, z);
        if (plant != null) KINDS[index] = IcecoreMapKinds.planted(id, plant);
        FLOORS[index] = floor;
        UNDER_KINDS[index] = next;
        UNDERS[index] = next == id ? COLORS[index] : color(blocks, x, floor, z, next);
        DEEPS[index] = hanging ? low : deep(blocks, x, floor, z, bottom);
    }

    /** The lowest block of the run under the floor, when only empty space is below it (a floating island). */
    private static final int CAVE = 6;

    private static int deep(Blocks blocks, int x, int floor, int z, int bottom) {
        int y = floor;
        while (y > bottom && floor - y < 128 && blocks.at(x, y - 1, z) != 0) y--;
        if (y <= bottom || floor - y >= 128) return UNKNOWN;
        // A cave under the ground (a few blocks of air with more ground under them) is not empty space below it; a
        // bigger gap is: an island over the ground or over other islands ends with its own lowest block.
        for (int air = y - 1; air > bottom && y - air <= CAVE; air--) if (blocks.at(x, air, z) != 0) return UNKNOWN;
        return y;
    }

    static void surface(Blocks blocks) {
        int bottom = blocks.bottom();
        for (int index = 0; index < 256; index++) {
            COLORS[index] = 0;
            for (int y = blocks.top(index & 15, index >> 4); y >= bottom; y--) {
                int id = blocks.at(index & 15, y, index >> 4);
                if (id == 0) continue;
                column(blocks, index, y, id, bottom);
                break;
            }
        }
    }

    /** Everything from this height down to the floor; rock at this height is a dark wall. */
    static void inside(Blocks blocks, int from) {
        int bottom = Math.max(blocks.bottom(), from - 40);
        for (int index = 0; index < 256; index++) {
            int x = index & 15;
            int z = index >> 4;
            COLORS[index] = 0;
            int wall = blocks.at(x, from, z);
            if (wall != 0 && !IcecoreMapKinds.get(wall).fluid) {
                COLORS[index] = UNDERS[index] = scaled(color(blocks, x, from, z, wall), 0.38F);
                HEIGHTS[index] = LOWS[index] = from + 1;
                FLOORS[index] = from;
                KINDS[index] = UNDER_KINDS[index] = wall;
                DEEPS[index] = UNKNOWN;
                continue;
            }
            for (int y = from; y >= bottom; y--) {
                int id = blocks.at(x, y, z);
                if (id == 0) continue;
                column(blocks, index, y, id, bottom);
                COLORS[index] = scaled(COLORS[index], 1.1F - (from - y) * 0.018F);
                break;
            }
        }
    }

    // ---- Light

    private static final int EDGE = 22;

    /** Sun from the north-west, shade in corners. */
    private static void light(Level level, Tile tile) {
        Cells cells = tile.cells;
        if (cells == null) return;
        tile.stale = false;
        tile.lightAt = System.currentTimeMillis();
        int wide = SIZE + EDGE * 2;
        short[] high = new short[wide * wide];
        for (int z = 0; z < wide; z++) {
            for (int x = 0; x < wide; x++) {
                int placeX = x - EDGE, placeZ = z - EDGE;
                Cells from = cells;
                if ((placeX >> 8 | placeZ >> 8) != 0) {
                    Tile near = level.known(tile.x + (placeX >> 8), tile.z + (placeZ >> 8));
                    from = near == null ? null : near.cells;
                }
                int index = (placeZ & 255) << 8 | placeX & 255;
                high[z * wide + x] = from == null || from.color[index] == 0 ? Short.MIN_VALUE : from.height[index];
            }
        }
        int[] steps = new int[EDGE + 1];
        for (int step = 1; step <= EDGE; step++) steps[step] = -(int) Math.round(step * 0.83) - (int) Math.round(step * 0.56) * wide;
        int[] round = {-1, 1, -wide, wide, -1 - wide, 1 - wide, wide - 1, wide + 1, -3, 3, -3 * wide, 3 * wide, -2 - 2 * wide, 2 - 2 * wide, 2 * wide - 2, 2 * wide + 2};
        byte[] light = new byte[SIZE * SIZE];
        for (int z = 0; z < SIZE; z++) {
            for (int x = 0; x < SIZE; x++) {
                int at = (z + EDGE) * wide + x + EDGE, here = high[at];
                if (here == Short.MIN_VALUE) continue;
                float shade = 0.0F;
                for (int step = 1; step <= EDGE && shade < 1.0F; step++) {
                    float over = high[at + steps[step]] - here - step * 0.8F;
                    if (over > 0.0F) shade = Math.max(shade, Math.min(1.0F, over * 0.6F));
                }
                int corner = 0;
                for (int near : round) {
                    int more = high[at + near] - here;
                    if (more > 0) corner += Math.min(4, more);
                }
                int before = high[at - 1 - wide], after = high[at + 1 + wide];
                float slope = before == Short.MIN_VALUE || after == Short.MIN_VALUE ? 0.0F : Math.max(-0.16F, Math.min(0.16F, (after - before) * -0.028F));
                float value = (1.06F + slope) * (1.0F - 0.40F * shade) * (1.0F - 0.5F * corner / 64.0F);
                light[z * SIZE + x] = (byte) Math.max(1, Math.min(255, Math.round(value * 128.0F)));
            }
        }
        tile.light = light;
    }

    private static final int HANDS = Math.max(1, Math.min(4, Runtime.getRuntime().availableProcessors() / 2));
    private static final ExecutorService HELPERS = Executors.newFixedThreadPool(HANDS, task -> {
        Thread thread = new Thread(task, "ICECORE map helper");
        thread.setDaemon(true);
        thread.setPriority(Thread.NORM_PRIORITY - 2);
        return thread;
    });

    private static void together(List<Runnable> tasks) {
        List<java.util.concurrent.Future<?>> running = new ArrayList<java.util.concurrent.Future<?>>();
        for (Runnable task : tasks) running.add(HELPERS.submit(task));
        try {
            for (java.util.concurrent.Future<?> one : running) one.get();
        } catch (Exception failed) {
            throw new IllegalStateException(failed);
        }
    }

    /** True when some light is still missing. */
    private static boolean light(View view) {
        double away = Math.hypot(view.width / 2.0, view.height / 2.0 / view.flat) / view.scale + 24.0;
        long now = System.currentTimeMillis();
        List<Runnable> tasks = new ArrayList<Runnable>();
        for (final Tile tile : view.level.tiles.values()) {
            if (tile.cells == null || tile.light != null && !(tile.stale && now - tile.lightAt > 800L)) continue;
            if (tile.x * 256.0 > view.x + away || tile.x * 256.0 + 256.0 < view.x - away || tile.z * 256.0 > view.z + away || tile.z * 256.0 + 256.0 < view.z - away) continue;
            if (tasks.size() >= 16) return run(tasks);
            tasks.add(() -> light(view.level, tile));
        }
        run(tasks);
        return false;
    }

    private static boolean run(List<Runnable> tasks) {
        if (!tasks.isEmpty()) together(tasks);
        return true;
    }

    // ---- Painting

    /** How a map is looked at. Sizes are in pixels of the picture. */
    static final class View {
        Level level;
        int width, height;
        double x, z, ground;
        /** Pixels for one block. */
        double scale = 1.0;
        /** Degrees the map is turned by; 0 is north at the top. */
        double turn;
        /** 1 is straight from above, less is more from the side. */
        double flat = 1.0;
        double light = 1.0;
        boolean grid;
        /** Set while painting: some light was not ready. */
        volatile boolean unlit;
        /** 0 leaves the picture square. */
        int round;
        int border, borderColor, background;

        private double upX() {
            return Math.sin(Math.toRadians(turn));
        }

        private double upZ() {
            return -Math.cos(Math.toRadians(turn));
        }

        double rise() {
            return Math.sqrt(Math.max(0.0, 1.0 - flat * flat));
        }

        /** Where a place is in the picture. */
        double[] point(double px, double py, double pz) {
            double dx = px - x, dz = pz - z;
            double upX = upX(), upZ = upZ();
            return new double[] {width / 2.0 + (dx * -upZ + dz * upX) * scale, height / 2.0 - (dx * upX + dz * upZ) * scale * flat - (py - ground) * scale * rise()};
        }

        /** Moves the middle by this many pixels. */
        void move(double right, double down) {
            double upX = upX(), upZ = upZ();
            double across = right / scale, ahead = -down / scale / flat;
            x += across * -upZ + ahead * upX;
            z += across * upX + ahead * upZ;
        }

        boolean same(View other) {
            return other != null && level == other.level && width == other.width && height == other.height && x == other.x && z == other.z && ground == other.ground
                && scale == other.scale && turn == other.turn && flat == other.flat && light == other.light && grid == other.grid && round == other.round
                && border == other.border && borderColor == other.borderColor && background == other.background;
        }
    }

    /** Blocks above and below the middle that are still found when looking from the side. */
    private static final int REACH = 120;

    static void paint(View view, int[] out) {
        view.unlit = light(view);
        List<Runnable> tasks = new ArrayList<Runnable>();
        final int strip = 16;
        final java.util.concurrent.atomic.AtomicInteger next = new java.util.concurrent.atomic.AtomicInteger();
        Runnable work = () -> {
            int[] columns = new int[strip * view.height];
            for (int from = next.getAndAdd(strip); from < view.width; from = next.getAndAdd(strip)) {
                int count = Math.min(strip, view.width - from);
                Arrays.fill(columns, 0);
                for (int column = 0; column < count; column++) walk(view, from + column, -1, columns, column * view.height);
                for (int row = 0; row < view.height; row++) for (int column = 0; column < count; column++) out[row * view.width + from + column] = columns[column * view.height + row];
            }
        };
        if (view.width * view.height < 150000) work.run();
        else {
            for (int hand = 0; hand < HANDS; hand++) tasks.add(work);
            together(tasks);
        }
        finish(view, out);
    }

    /** The block under a pixel as x, y, z; null where nothing is known. */
    static int[] pick(View view, int column, int row) {
        return row < 0 || row >= view.height ? null : walk(view, column, row, new int[view.height], 0);
    }

    /** Blocks of the edge of the known world that are seen from the side. */
    private static final double THICK = 14.0;

    /** Goes through one column of the picture from the front to the back; pixels that are painted stay. */
    private static int[] walk(View view, int column, int target, int[] out, int base) {
        double upX = view.upX(), upZ = view.upZ();
        double rise = view.rise();
        boolean flat = rise < 0.01;
        double across = (column + 0.5 - view.width / 2.0) / view.scale;
        double startX = view.x + across * -upZ;
        double startZ = view.z + across * upX;
        double pixel = view.scale * view.flat;
        double tall = view.scale * rise;
        double reach = flat ? 0.0 : REACH * rise / view.flat;
        double step = 1.0 / pixel;
        double near = -view.height / 2.0 / pixel - reach;
        double far = view.height / 2.0 / pixel + reach;
        // Starting on a multiple of the step keeps the picture still while it moves.
        near = Math.floor(near / step) * step;
        // Everything from this row down is painted.
        int filled = view.height;
        boolean before = false;
        Tile tile = null;
        int tileX = Integer.MIN_VALUE, tileZ = 0, lastX = Integer.MIN_VALUE, lastZ = 0;
        Cells cells = null;
        byte[] lights = null;
        double thin = 1.0 / view.scale;
        int detail = view.scale >= 13.0 ? 4 : view.scale >= 6.5 ? 3 : view.scale >= 3.2 ? 2 : view.scale >= 1.6 ? 1 : 0;
        int texels = 1 << detail;
        boolean edges = view.scale >= 6.0;
        IcecoreMapKinds.Kind kind = null, under = null;
        for (double ahead = near; ahead < far && filled > 0; ahead += step) {
            double placeX = startX + (ahead + step * 0.5) * upX;
            double placeZ = startZ + (ahead + step * 0.5) * upZ;
            int x = floor(placeX), z = floor(placeZ);
            if (x >> 8 != tileX || z >> 8 != tileZ || tile == null) {
                tileX = x >> 8;
                tileZ = z >> 8;
                tile = view.level.tile(tileX, tileZ);
                tile.used = System.currentTimeMillis();
                cells = tile.cells;
                lights = tile.light;
            }
            int index = (z & 255) << 8 | x & 255;
            int color = cells == null ? 0 : cells.color[index];
            boolean fresh = x != lastX || z != lastZ;
            boolean sideX = x != lastX;
            lastX = x;
            lastZ = z;
            if (color == 0) {
                before = false;
                continue;
            }
            int high = cells.height[index], low = cells.low[index], floor = cells.floor[index];
            if (fresh) {
                kind = IcecoreMapKinds.get(cells.kind[index]);
                under = IcecoreMapKinds.get(cells.underKind[index]);
            }
            double middle = view.height / 2.0 - ahead * pixel + view.ground * tall;
            int row = (int) Math.round(middle - (high + 1) * tall - 1.0);
            float lit = lights == null ? 1.0F : (lights[index] & 255) / 128.0F;
            if (lit == 0.0F) lit = 1.0F;
            lit *= (float) view.light;
            double partX = placeX - x, partZ = placeZ - z;
            if (row >= 0 && row < filled && out[base + row] == 0) {
                float shade = lit;
                int show = color, texel = 0x808080;
                if (kind.fluid && !kind.lava) {
                    int depth = Math.min(16, high - floor);
                    int ground = scaled(cells.under[index], 0.9F - depth * 0.03F);
                    show = mix(ground, color, Math.min(0.86, 0.46 + depth * 0.04));
                    if (depth <= 1) shade *= 1.06F;
                }
                if (detail > 0 && kind.top != null) texel = kind.top[detail][(int) (partZ * texels) * texels + (int) (partX * texels)];
                else shade *= 0.975F + ((x * 73856093 ^ z * 19349663) >>> 4 & 7) * 0.007F;
                int over = kind.over == null ? 0 : kind.over[detail][(int) (partZ * texels) * texels + (int) (partX * texels)];
                if (edges && !kind.fluid) {
                    // Bright edges towards the sun, dark ones on the other side.
                    if (partX < thin && lower(cells, index, -1, 0, high) || partZ < thin && lower(cells, index, 0, -1, high)) shade *= 1.16F;
                    else if (partX > 1.0 - thin && lower(cells, index, 1, 0, high) || partZ > 1.0 - thin && lower(cells, index, 0, 1, high)) shade *= 0.86F;
                }
                if (view.grid && (placeX - Math.floor(placeX / 16.0) * 16.0 < thin || placeZ - Math.floor(placeZ / 16.0) * 16.0 < thin)) shade *= 0.72F;
                int look = lit(show, texel, shade);
                if (over >>> 24 != 0) look = mix(look, lit(over, 0x808080, shade) & 0xFFFFFF | over & 0xFF000000, 1.0);
                out[base + row] = look;
                if (row == target) return new int[] {x, high, z};
            }
            if (flat) {
                if (row < filled) filled = Math.max(0, row);
                before = true;
                continue;
            }
            if (fresh) {
                float shade = lit * (sideX ? upX > 0.0 ? 0.80F : 0.62F : upZ > 0.0 ? 0.74F : 0.66F);
                double part = sideX ? partZ : partX;
                wall(out, base, row + 1, Math.min(filled, (int) Math.round(middle - low * tall)), middle, tall, kind, color, shade, part, detail, 0.0);
                if (target >= 0 && target < view.height && out[base + target] != 0) return new int[] {x, high, z};
                boolean gap = floor + 1 < low;
                int floorRow = (int) Math.round(middle - (floor + 1) * tall);
                if (gap) shade *= 0.72F;
                int deep = cells.deep[index];
                if (deep != UNKNOWN) {
                    // A floating island ends where its lowest block does.
                    wall(out, base, floorRow, Math.min(filled, (int) Math.round(middle - deep * tall)), middle, tall, under, cells.under[index], shade, part, detail, 0.0);
                } else {
                    wall(out, base, floorRow, before ? filled : (int) Math.min(filled, floorRow + THICK * tall), middle, tall, under, cells.under[index], shade, part, detail, before ? 0.0 : THICK * tall);
                    // Under the edge of the known world is nothing.
                    if (!before) filled = Math.min(filled, Math.max(0, (int) (floorRow + THICK * tall)));
                }
                if (target >= 0 && target < view.height && out[base + target] != 0) return new int[] {x, floor, z};
            }
            if (floor + 1 < low) {
                int floorRow = (int) Math.round(middle - (floor + 1) * tall - 1.0);
                if (floorRow >= 0 && floorRow < filled && out[base + floorRow] == 0) {
                    int texel = detail > 0 && under.top != null ? under.top[detail][(int) (partZ * texels) * texels + (int) (partX * texels)] : 0x808080;
                    out[base + floorRow] = lit(cells.under[index], texel, (float) view.light * 0.62F);
                    if (floorRow == target) return new int[] {x, floor, z};
                }
            }
            while (filled > 0 && out[base + filled - 1] != 0) filled--;
            before = true;
        }
        return null;
    }

    private static boolean lower(Cells cells, int index, int x, int z, int high) {
        int nearX = (index & 255) + x, nearZ = (index >> 8) + z;
        if ((nearX | nearZ) >> 8 != 0) return false;
        int near = nearZ << 8 | nearX;
        return cells.color[near] != 0 && cells.height[near] < high;
    }

    /** A side from one row to another; "fade" lets it end in nothing. */
    private static void wall(int[] out, int base, int from, int to, double middle, double tall, IcecoreMapKinds.Kind kind, int color, float shade, double part, int detail, double fade) {
        int texels = 1 << detail;
        int column = (int) (part * texels);
        int[] side = detail > 0 && kind.side != null ? kind.side[detail] : null;
        for (int row = Math.max(0, from); row < to; row++) {
            if (out[base + row] != 0) continue;
            int texel = 0x808080;
            if (side != null) {
                double y = (middle - row - 0.5) / tall;
                texel = side[(int) ((1.0 - (y - Math.floor(y))) * texels * 0.9999) * texels + column];
            }
            float now = shade;
            if (fade > 0.0) now *= (float) Math.max(0.08, 1.0 - (row - from) / fade);
            int look = lit(color, texel, now);
            // Earth under grass, soft enough not to draw lines all over the hills.
            if (side != null && kind.raw) look = mix(lit(color, 0x808080, now * 0.9F), lit(0xFF808080, texel, now), detail == 4 ? 0.75 : 0.4);
            out[base + row] = look;
        }
    }

    /** Shade is a little blue, as under a clear sky. */
    private static int lit(int color, int texel, float shade) {
        int warm = (int) (shade * 256.0F), cool = shade < 1.0F ? (int) ((shade * 0.86F + 0.14F) * 256.0F) : warm, mid = warm * 3 + cool >> 2;
        if (shade < 0.3F) cool = mid = warm;
        int red = ((color >> 16 & 255) * (texel >> 16 & 255) >> 7) * warm >> 8;
        int green = ((color >> 8 & 255) * (texel >> 8 & 255) >> 7) * mid >> 8;
        int blue = ((color & 255) * (texel & 255) >> 7) * cool >> 8;
        // A bit more colour than in the game, like a painted model.
        int grey = red * 77 + green * 151 + blue * 28 >> 8;
        red += (red - grey) * 5 >> 5;
        green += (green - grey) * 5 >> 5;
        blue += (blue - grey) * 5 >> 5;
        return 0xFF000000 | Math.max(0, Math.min(255, red)) << 16 | Math.max(0, Math.min(255, green)) << 8 | Math.max(0, Math.min(255, blue));
    }

    private static int floor(double value) {
        int whole = (int) value;
        return value < whole ? whole - 1 : whole;
    }

    /** Background, edge and corners. */
    private static void finish(View view, int[] out) {
        int width = view.width, height = view.height;
        int count = width * height;
        if (view.background != 0) for (int index = 0; index < count; index++) if (out[index] == 0) out[index] = view.background;
        if (view.round <= 0 && view.border <= 0) return;
        double radius = Math.min(view.round, Math.min(width, height) / 2.0);
        for (int row = 0; row < height; row++) {
            for (int column = 0; column < width; column++) {
                // How far inside the rounded edge this pixel is.
                double dx = Math.max(0.0, Math.max(radius - column - 0.5, column + 0.5 - (width - radius)));
                double dy = Math.max(0.0, Math.max(radius - row - 0.5, row + 0.5 - (height - radius)));
                double inside = dx > 0.0 && dy > 0.0 || radius > 0 && (dx > 0.0 || dy > 0.0) ? radius - Math.sqrt(dx * dx + dy * dy)
                    : Math.min(Math.min(column + 0.5, width - column - 0.5), Math.min(row + 0.5, height - row - 0.5));
                int index = row * width + column;
                if (inside <= -0.5) {
                    out[index] = 0;
                    continue;
                }
                int color = out[index];
                if (inside < view.border + 0.5) color = mix(color, view.borderColor, Math.min(1.0, view.border + 0.5 - inside));
                if (inside < 0.5) color = color & 0x00FFFFFF | (int) ((color >>> 24) * (inside + 0.5)) << 24;
                out[index] = color;
            }
        }
    }

    static int mix(int below, int above, double amount) {
        amount *= (above >>> 24) / 255.0;
        int red = (int) ((below >> 16 & 255) * (1 - amount) + (above >> 16 & 255) * amount);
        int green = (int) ((below >> 8 & 255) * (1 - amount) + (above >> 8 & 255) * amount);
        int blue = (int) ((below & 255) * (1 - amount) + (above & 255) * amount);
        int alpha = (int) ((below >>> 24) * (1 - amount) + 255 * amount);
        return alpha << 24 | red << 16 | green << 8 | blue;
    }

    /** A picture that is painted on another thread, so the game never waits for it. */
    static final class Screen {
        final Picture picture;
        /** What the picture shows now. */
        View shown;
        private View asked, finished;
        private long askedAt;
        private int[] spare = new int[0];
        private volatile int state;

        Screen(String name) {
            picture = new Picture(name);
        }

        void update(final View view, long maxAge) {
            if (state == 2) {
                int[] old = picture.argb;
                picture.argb = spare;
                spare = old;
                picture.width = finished.width;
                picture.height = finished.height;
                picture.dirty = true;
                shown = finished;
                state = 0;
            }
            long now = System.currentTimeMillis();
            if (state != 0 || view.same(asked) && now - askedAt < (shown != null && shown.unlit ? 60L : maxAge)) return;
            asked = view;
            askedAt = now;
            state = 1;
            PAINTER.execute(() -> {
                try {
                    int count = view.width * view.height;
                    if (spare.length != count) spare = new int[count];
                    else Arrays.fill(spare, 0);
                    paint(view, spare);
                    finished = view;
                    state = 2;
                } catch (Throwable error) {
                    System.out.println("[ICECORE] Map painting failed: " + error);
                    state = 0;
                }
            });
        }
    }

    // ---- Shared by both maps

    private static final double[] ANGLES = {1.0, 0.86, 0.71, 0.55};
    static final String[] ANGLE_NAMES = {"From above", "Slightly angled", "Angled", "Low"};

    static double flat(IcecoreMods.Mod mod) {
        return ANGLES[mod.get("angle").index()];
    }

    static double light(IcecoreMods.Mod mod) {
        if (!mod.on("night") || !"minecraft:overworld".equals(IcecoreHud.data().dimension) || SCENE.dark) return 1.0;
        long time = SCENE.time;
        double night = time < 12000 || time >= 23800 ? 0.0 : time < 13800 ? (time - 12000) / 1800.0 : time < 22200 ? 1.0 : (23800 - time) / 1600.0;
        // In steps, so the picture does not have to be painted again all the time.
        return Math.round((1.0 - night * 0.5) * 40.0) / 40.0;
    }

    /** From 0 to 1, between the last two ticks. */
    static double partial() {
        return Math.max(0.0, Math.min(1.0, (System.nanoTime() - tickNanos) / 5.0E7));
    }

    static double between(double before, double now) {
        return before + (now - before) * partial();
    }

    static String clock() {
        long time = SCENE.time;
        return String.format(Locale.ROOT, "%02d:%02d", (time / 1000 + 6) % 24, time % 1000 * 60 / 1000);
    }

    static int color(int kind) {
        return kind == PLAYER ? 0xFFFFFFFF : kind == HOSTILE ? 0xFFEF5B72 : kind == PASSIVE ? 0xFF7CFC6B : 0xFFFFD34D;
    }

    static boolean shows(IcecoreMods.Mod mod, Blip blip) {
        return mod.on(blip.kind == PLAYER ? "players" : blip.kind == HOSTILE ? "hostile" : blip.kind == PASSIVE ? "passive" : "items");
    }

    /** A player in the middle of a canvas. */
    static void player(IcecoreHud.Canvas canvas, IcecoreMods.Mod mod, Blip blip) {
        canvas.rect(-6, -5, 6, 5, 0xFF10161C);
        canvas.rect(-5, -6, 5, 6, 0xFF10161C);
        if (!mod.on("heads") || blip.name.isEmpty() || !canvas.head(blip.name, -5, -5, 10)) {
            canvas.rect(-4, -4, 4, 4, color(PLAYER));
        }
        if (!mod.on("playernames") || blip.name.isEmpty()) return;
        int wide = canvas.textWidth(blip.name);
        canvas.rect(-wide / 2 - 3, 8, wide - wide / 2 + 3, 20, 0xB0060A10);
        canvas.text(blip.name, -wide / 2, 10, 0xFFFFFFFF, true);
    }

    static float playerSize(IcecoreMods.Mod mod) {
        return mod.get("headsize").decimal() / 100.0F;
    }

    private static final double[] ARROW = {0.0, -11.0, 8.5, 9.0, 0.0, 4.5, -8.5, 9.0};

    /** The arrow of the player, smooth at every angle. Every map has its own. */
    static final class Arrow {
        private final Picture picture;
        private double degrees = Double.NaN;
        private int color;

        Arrow(String name) {
            picture = new Picture(name);
            picture.smooth = true;
        }

        /** In the middle of a canvas, pointing this many degrees to the right of up. */
        void draw(IcecoreHud.Canvas canvas, double turn, int tone) {
            if (!(Math.abs(turn - degrees) < 0.4) || tone != color) {
                degrees = turn;
                color = tone;
                paint();
            }
            canvas.picture(picture, -18.0F, -18.0F, 36.0F, 36.0F, 1.0F);
        }

        private void paint() {
            int size = 96;
            // A fresh array every time: the old one may be on its way to the graphics card.
            int[] out = new int[size * size];
            double sin = Math.sin(Math.toRadians(degrees)), cos = Math.cos(Math.toRadians(degrees)), unit = 36.0 / size;
            for (int row = 0; row < size; row++) {
                for (int column = 0; column < size; column++) {
                    double x = (column + 0.5) * unit - 18.0, y = (row + 0.5) * unit - 18.0;
                    double side = x * cos + y * sin, back = -x * sin + y * cos;
                    double away = away(side, back);
                    double shadowY = y - 1.2;
                    double shadow = 0.42 * Math.max(0.0, Math.min(1.0, (4.6 - away(x * cos + shadowY * sin, -x * sin + shadowY * cos)) / 4.0));
                    double outline = Math.max(0.0, Math.min(1.0, (1.9 - away) / unit + 0.5));
                    double fill = Math.max(0.0, Math.min(1.0, -away / unit + 0.5));
                    // Two faces, like a folded paper plane, and lighter towards the tip.
                    double left = Math.max(0.0, Math.min(1.0, 0.5 - side / unit));
                    double tone = (left * 1.16 + (1.0 - left) * 0.80) * (1.05 - (back + 11.0) / 20.0 * 0.12);
                    double alpha = outline + shadow * (1.0 - outline);
                    if (alpha <= 0.0) continue;
                    int value = (int) Math.round(alpha * 255.0) << 24;
                    for (int shift = 16; shift >= 0; shift -= 8) {
                        double part = Math.min(255.0, (color >> shift & 255) * tone);
                        double body = 255.0 + (part - 255.0) * fill;
                        value |= (int) Math.round(body * outline / alpha) << shift;
                    }
                    out[row * size + column] = value;
                }
            }
            picture.argb = out;
            picture.width = picture.height = size;
            picture.dirty = true;
        }

        /** How far a point is from the arrow; below 0 inside of it. */
        private static double away(double x, double y) {
            double best = Double.MAX_VALUE;
            boolean inside = false;
            for (int from = 0; from < 8; from += 2) {
                int to = (from + 2) % 8;
                double ax = ARROW[from], ay = ARROW[from + 1], bx = ARROW[to], by = ARROW[to + 1];
                double part = Math.max(0.0, Math.min(1.0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) * (bx - ax) + (by - ay) * (by - ay))));
                best = Math.min(best, Math.hypot(x - ax - (bx - ax) * part, y - ay - (by - ay) * part));
                if (ay > y != by > y && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
            }
            return inside ? -best : best;
        }
    }

    private IcecoreMap() {
    }
}
