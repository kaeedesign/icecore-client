package dev.icecore.client.mods;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Properties;

/** The crosshairs: every shape becomes a list of rectangles, so the game and the menu preview look the same. */
final class IcecoreCrosshair {
    static final String[] SHAPES = {"Cross", "Cross + dot", "Dot", "Square", "T", "X", "Circle", "Circle + dot", "Diamond", "Arrow", "Corners", "Drawn"};
    private static final int DRAWN = 11;
    static final int SLOTS = 8;
    static final int MAXIMUM = 31;
    /** What a rectangle is painted with, besides a colour of the drawing itself. */
    private static final int MAIN = 1, OUTLINE = 2;

    /** A picture made by the player; 0 is an empty pixel. */
    static final class Design {
        int size;
        int[] pixels;

        Design(int size) {
            this.size = size;
            pixels = new int[size * size];
        }

        int get(int x, int y) {
            return x < 0 || y < 0 || x >= size || y >= size ? 0 : pixels[y * size + x];
        }

        void set(int x, int y, int color) {
            if (x >= 0 && y >= 0 && x < size && y < size) pixels[y * size + x] = color;
        }

        /** The same picture in the middle of a bigger or smaller grid. */
        void resize(int next) {
            Design result = new Design(next);
            int move = (next - size) / 2;
            for (int y = 0; y < size; y++) for (int x = 0; x < size; x++) result.set(x + move, y + move, get(x, y));
            size = next;
            pixels = result.pixels;
        }

        /** "ICX1;15;3*ffffffff,12*0,..." */
        String code() {
            StringBuilder result = new StringBuilder("ICX1;" + size + ";");
            for (int index = 0; index < pixels.length; ) {
                int end = index;
                while (end < pixels.length && pixels[end] == pixels[index]) end++;
                result.append(end - index).append('*').append(Integer.toHexString(pixels[index])).append(end < pixels.length ? "," : "");
                index = end;
            }
            return result.toString();
        }

        /** Null when the text is not a drawing. */
        static Design read(String code) {
            try {
                String[] parts = code == null || code.length() > 20000 ? new String[0] : code.trim().split(";");
                if (parts.length != 3 || !parts[0].equals("ICX1")) return null;
                int size = Integer.parseInt(parts[1]);
                if (size < 3 || size > MAXIMUM || size % 2 == 0) return null;
                Design result = new Design(size);
                int at = 0;
                for (String run : parts[2].split(",")) {
                    int star = run.indexOf('*');
                    int count = Integer.parseInt(run.substring(0, star));
                    if (count < 1 || count > result.pixels.length - at) return null;
                    Arrays.fill(result.pixels, at, at + count, (int) Long.parseLong(run.substring(star + 1), 16));
                    at += count;
                }
                return at == result.pixels.length ? result : null;
            } catch (RuntimeException ignored) {
                return null;
            }
        }
    }

    private static final Design[] DESIGNS = new Design[SLOTS];
    private static int version;
    private static File file;

    static {
        for (int slot = 0; slot < SLOTS; slot++) {
            DESIGNS[slot] = new Design(15);
            if (slot > 0) continue;
            for (int step = 2; step < 6; step++) {
                DESIGNS[0].set(7 - step, 7, 0xFFFFFFFF);
                DESIGNS[0].set(7 + step, 7, 0xFFFFFFFF);
                DESIGNS[0].set(7, 7 - step, 0xFFFFFFFF);
                DESIGNS[0].set(7, 7 + step, 0xFFFFFFFF);
            }
            DESIGNS[0].set(7, 7, 0xFF55B8F5);
        }
    }

    static Design design(int slot) {
        return DESIGNS[slot];
    }

    static void changed() {
        version++;
    }

    static void replace(int slot, Design design) {
        DESIGNS[slot] = design;
        version++;
    }

    static void load(File directory) {
        file = new File(directory, "icecore-crosshair.properties");
        if (!file.isFile()) return;
        Properties values = new Properties();
        try (FileInputStream input = new FileInputStream(file)) {
            values.load(input);
        } catch (Exception ignored) {
            return;
        }
        for (int slot = 0; slot < SLOTS; slot++) {
            Design read = Design.read(values.getProperty("design" + (slot + 1)));
            if (read != null) replace(slot, read);
        }
    }

    static void save() {
        if (file == null) return;
        final File target = file;
        final Properties values = new Properties();
        for (int slot = 0; slot < SLOTS; slot++) values.setProperty("design" + (slot + 1), DESIGNS[slot].code());
        IcecoreMods.SAVER.execute(() -> {
            try (FileOutputStream output = new FileOutputStream(target)) {
                values.store(output, "ICECORE crosshairs");
            } catch (Exception ignored) {
                // Tried again with the next change.
            }
        });
    }

    // ---- Shapes

    /** left, top, right, bottom, paint. */
    private static final class Shape {
        int[] key;
        List<int[]> rects = new ArrayList<int[]>();
        /** Where the middle is: 0 between two pixels, 0.5 in the middle of one. */
        float center;
        int reach;
    }

    private static final Shape[] CACHE = {new Shape(), new Shape()};

    private static Shape shape(IcecoreMods.Mod mod, int spread) {
        Shape cached = CACHE[mod == IcecoreMods.ENEMY ? 1 : 0];
        int arms = (mod.on("left") ? 1 : 0) | (mod.on("right") ? 2 : 0) | (mod.on("up") ? 4 : 0) | (mod.on("down") ? 8 : 0);
        int[] key = {mod.get("shape").index(), mod.get("size").number(), mod.get("height").number(), mod.get("gap").number() + spread, mod.get("thick").number(),
            mod.get("dot").number(), mod.on("outline") ? mod.get("outlinesize").number() : 0, arms, mod.get("design").index(), version, mod.on("tint") ? 1 : 0};
        if (!Arrays.equals(key, cached.key)) {
            cached.key = key;
            build(cached, DESIGNS[key[8]], key);
        }
        return cached;
    }

    private static void build(Shape target, Design design, int[] key) {
        int shape = key[0], length = key[1], height = key[2] == 0 ? length : key[2], gap = key[3], thick = key[4], outline = key[6], arms = key[7];
        int dot = key[5] == 0 ? thick : key[5];
        boolean drawn = shape == DRAWN;
        int low = -(thick / 2);
        int high = low + thick;
        float center = target.center = drawn ? 0.5F : (low + high) / 2.0F;
        int reach = target.reach = (drawn ? design.size / 2 : Math.max(Math.max(length, height) + gap + thick, dot)) + outline + 1;
        int wide = reach * 2 + 1;
        int[] cells = new int[wide * wide];
        float outer = length + gap + thick / 2.0F;
        for (int row = 0; row < wide; row++) {
            for (int column = 0; column < wide; column++) {
                int x = column - reach, y = row - reach;
                int paint = 0;
                if (drawn) {
                    int pixel = design.get(x + design.size / 2, y + design.size / 2);
                    paint = pixel >>> 24 == 0 ? 0 : key[10] == 1 ? MAIN : pixel;
                } else if (inside(shape, x, y, x + 0.5F - center, y + 0.5F - center, low, high, length, height, gap, thick, dot, outer, arms)) {
                    paint = MAIN;
                }
                cells[row * wide + column] = paint;
            }
        }
        if (outline > 0) outline(cells, wide, outline);
        target.rects.clear();
        // Neighbouring pixels of one colour become one rectangle.
        for (int row = 0; row < wide; row++) {
            for (int column = 0; column < wide; column++) {
                int paint = cells[row * wide + column];
                if (paint == 0) continue;
                int right = column;
                while (right < wide && cells[row * wide + right] == paint) right++;
                int bottom = row + 1;
                while (bottom < wide && same(cells, wide, bottom, column, right, paint)) bottom++;
                for (int clear = row; clear < bottom; clear++) Arrays.fill(cells, clear * wide + column, clear * wide + right, 0);
                target.rects.add(new int[] {column - reach, row - reach, right - reach, bottom - reach, paint});
            }
        }
    }

    private static boolean same(int[] cells, int wide, int row, int from, int to, int paint) {
        for (int column = from; column < to; column++) if (cells[row * wide + column] != paint) return false;
        return true;
    }

    private static boolean inside(int shape, int x, int y, float dx, float dy, int low, int high, int length, int height, int gap, int thick, int dot, float outer, int arms) {
        float ax = Math.abs(dx), ay = Math.abs(dy), far = Math.max(ax, ay);
        if ((shape == 1 || shape == 2 || shape == 7) && far < dot / 2.0F + 0.01F) return true;
        switch (shape) {
            case 0:
            case 1:
            case 4:
                if (y >= low && y < high) {
                    if ((arms & 1) != 0 && x >= low - gap - length && x < low - gap) return true;
                    if ((arms & 2) != 0 && x >= high + gap && x < high + gap + length) return true;
                }
                if (x >= low && x < high) {
                    if ((arms & 8) != 0 && y >= high + gap && y < high + gap + height) return true;
                    return shape != 4 && (arms & 4) != 0 && y >= low - gap - height && y < low - gap;
                }
                return false;
            case 3:
                return far < outer && far > outer - thick;
            case 5: {
                if (Math.abs(ax - ay) >= thick * 0.75F || far <= gap || far > gap + length) return false;
                int corner = dx < 0.0F ? dy < 0.0F ? 1 : 8 : dy < 0.0F ? 4 : 2;
                return (arms & corner) != 0;
            }
            case 6:
            case 7: {
                double distance = Math.sqrt(dx * dx + dy * dy);
                return distance < outer && distance >= outer - thick;
            }
            case 8:
                return ax + ay < outer && ax + ay >= outer - thick;
            case 9:
                return ax <= length && Math.abs(dy - gap - ax) < thick * 0.75F;
            case 10:
                return far < outer && far > outer - thick && Math.min(ax, ay) > outer * 0.45F;
            default:
                return false;
        }
    }

    private static void outline(int[] cells, int wide, int grow) {
        boolean[] rows = new boolean[cells.length];
        for (int index = 0; index < cells.length; index++) {
            if (cells[index] == 0) continue;
            int column = index % wide;
            for (int move = Math.max(-grow, -column); move <= Math.min(grow, wide - 1 - column); move++) rows[index + move] = true;
        }
        for (int index = 0; index < cells.length; index++) {
            if (!rows[index]) continue;
            int row = index / wide;
            for (int move = Math.max(-grow, -row); move <= Math.min(grow, wide - 1 - row); move++) if (cells[index + move * wide] == 0) cells[index + move * wide] = OUTLINE;
        }
    }

    // ---- Colours

    private static int faded(int color, float amount) {
        return Math.round((color >>> 24) * amount) << 24 | color & 0xFFFFFF;
    }

    private static int mixed(int from, int to, float amount) {
        int result = 0xFF000000;
        for (int shift = 0; shift <= 16; shift += 8) {
            int first = from >> shift & 255, second = to >> shift & 255;
            result |= Math.round(first + (second - first) * amount) << shift;
        }
        return result;
    }

    private static int paint(IcecoreMods.Mod mod, int[] rect, float center, int[] alerts, int alertCount) {
        float opacity = mod.get("opacity").decimal() / 100.0F;
        if (rect[4] == OUTLINE) return faded(mod.get("outlinecolor").color(), mod.get("outlineopacity").decimal() / 100.0F);
        if (alertCount > 0) {
            float x = (rect[0] + rect[2]) / 2.0F - center, y = (rect[1] + rect[3]) / 2.0F - center;
            int side = Math.abs(x) >= Math.abs(y) ? x <= 0.0F ? 0 : 1 : y > 0.0F ? 2 : 3;
            return faded(alerts[side % alertCount], opacity);
        }
        if (rect[4] != MAIN) return faded(rect[4], opacity);
        int color = mod.get("color").color();
        double time = System.currentTimeMillis() % 3600000L / 1000.0 * mod.get("speed").decimal() / 100.0;
        switch (mod.get("mode").index()) {
            case 1: return faded(mixed(color, mod.get("second").color(), (float) (0.5 - 0.5 * Math.cos(time * Math.PI))), opacity);
            case 2: return faded(0xFF000000 | java.awt.Color.HSBtoRGB((float) (time * 0.25 % 1.0), 0.75F, 1.0F), opacity);
            case 3: return faded(0xFF000000 | java.awt.Color.HSBtoRGB((float) (((rect[0] + rect[1]) * 0.03 + time * 0.25) % 1.0), 0.75F, 1.0F), opacity);
            case 4: return faded(mixed(0xFFEF4B4B, 0xFF3DDC84, Math.max(0.0F, Math.min(1.0F, IcecoreHud.data().health / 20.0F))), opacity);
            default: return faded(color, opacity);
        }
    }

    // ---- Drawing

    private static float spreadNow;
    private static long spreadAt;

    /** The gap grows while moving or attacking, and shrinks back softly. */
    private static int spread(IcecoreMods.Mod mod) {
        int kind = mod.get("dynamic").index();
        IcecoreHud.Data data = IcecoreHud.data();
        float target = 0.0F;
        if (kind == 1 || kind == 3) target = !data.onGround ? 1.0F : data.forward || data.left || data.back || data.right ? 0.6F : 0.0F;
        if (kind == 2 || kind == 3) target = Math.max(target, Math.max(1.0F - data.strength, System.currentTimeMillis() - IcecoreHud.lastSwing() < 120L ? 1.0F : 0.0F));
        target *= mod.get("spread").decimal();
        long now = System.nanoTime();
        spreadNow += (target - spreadNow) * (1.0F - (float) Math.exp(-Math.min(0.1F, (now - spreadAt) / 1.0E9F) * 16.0F));
        spreadAt = now;
        return kind == 0 ? 0 : Math.round(spreadNow);
    }

    static void draw(IcecoreHud.Canvas canvas, int width, int height, IcecoreMods.Mod mod, int[] alerts, int alertCount, double guiScale) {
        IcecoreMods.Mod main = IcecoreMods.CROSSHAIR;
        boolean own = main.enabled;
        if (own && main.on("hideuse") && IcecoreHud.data().use) return;
        Shape shape = shape(mod, own ? spread(main) : 0);
        float scale = mod.get("scale").decimal() / 100.0F;
        float x = width / 2.0F + mod.get("x").decimal();
        float y = height / 2.0F + mod.get("y").decimal();
        // On a whole screen pixel, so thin lines stay sharp.
        canvas.begin((float) (Math.round((x - shape.center * scale) * guiScale) / guiScale), (float) (Math.round((y - shape.center * scale) * guiScale) / guiScale), scale);
        for (int index = 0; index < shape.rects.size(); index++) {
            int[] rect = shape.rects.get(index);
            canvas.rect(rect[0], rect[1], rect[2], rect[3], paint(mod, rect, shape.center, alerts, alertCount));
        }
        canvas.end();
        if (!own) return;
        long hit = System.currentTimeMillis() - IcecoreHud.lastHit();
        if (main.on("hit") && hit >= 0L && hit < 300L) {
            int color = faded(main.get("hitcolor").color(), 1.0F - hit / 300.0F);
            int from = 4 + (int) (hit / 100L);
            canvas.begin(Math.round(x), Math.round(y), 1.0F);
            for (int step = from; step < from + 4; step++) {
                canvas.rect(step, step, step + 1, step + 1, color);
                canvas.rect(-step - 1, step, -step, step + 1, color);
                canvas.rect(step, -step - 1, step + 1, -step, color);
                canvas.rect(-step - 1, -step - 1, -step, -step, color);
            }
            canvas.end();
        }
        int bar = main.get("cooldown").index();
        float strength = IcecoreHud.data().strength;
        if (bar > 0 && strength < 1.0F) {
            int color = main.get("barcolor").color();
            int away = Math.round(shape.reach * scale) + 4;
            int filled = Math.round(16.0F * Math.max(0.0F, strength));
            canvas.begin(Math.round(x), Math.round(y), 1.0F);
            if (bar == 1) {
                canvas.rect(-9, away - 1, 9, away + 3, 0x90000000);
                canvas.rect(-8, away, -8 + filled, away + 2, color);
            } else {
                canvas.rect(away - 1, -9, away + 3, 9, 0x90000000);
                canvas.rect(away, 8 - filled, away + 2, 8, color);
            }
            canvas.end();
        }
    }

    interface Painter {
        void rect(float left, float top, float right, float bottom, int color);
    }

    /** The same picture for the menu, around 0 and no wider than the room there is. */
    static void preview(IcecoreMods.Mod mod, float unit, float room, Painter painter) {
        Shape shape = shape(mod, 0);
        float scale = Math.min(unit * mod.get("scale").decimal() / 100.0F, room / 2.0F / Math.max(1, shape.reach));
        for (int index = 0; index < shape.rects.size(); index++) {
            int[] rect = shape.rects.get(index);
            painter.rect((rect[0] - shape.center) * scale, (rect[1] - shape.center) * scale, (rect[2] - shape.center) * scale, (rect[3] - shape.center) * scale, paint(mod, rect, shape.center, null, 0));
        }
    }

    private IcecoreCrosshair() {
    }
}
