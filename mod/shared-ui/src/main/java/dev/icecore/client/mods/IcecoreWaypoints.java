package dev.icecore.client.mods;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Properties;

/** Places the player marked, kept per world or server and per dimension in config/icecore-waypoints.properties. */
public final class IcecoreWaypoints {
    public static final int[] COLORS = {0xFF55B8F5, 0xFF7CFC6B, 0xFFFFD34D, 0xFFFF9D3F, 0xFFEF5B72, 0xFFE07BFF, 0xFFFFFFFF, 0xFF25C2A0};

    public static final class Waypoint {
        public String name = "";
        public String world = "";
        public String dimension = "";
        public int x, y, z;
        public int color = COLORS[0];
        public boolean shown = true;
        public boolean death;
        public int icon = DIAMOND;
        /** Percent. */
        public int size = 100;
        /** Typed by the player; empty means made from the name. */
        public String letters = "";

        void copy(Waypoint other) {
            name = other.name;
            world = other.world;
            dimension = other.dimension;
            x = other.x;
            y = other.y;
            z = other.z;
            color = other.color;
            shown = other.shown;
            death = other.death;
            icon = other.icon;
            size = other.size;
            letters = other.letters;
        }

        /** "Waypoint 1" becomes "W1". */
        public String initials() {
            if (!letters.isEmpty()) return letters;
            StringBuilder result = new StringBuilder();
            for (String word : name.trim().split("\\s+")) if (!word.isEmpty() && result.length() < 2) result.append(Character.toUpperCase(word.charAt(0)));
            return result.toString();
        }
    }

    public static final int INITIALS = 0, DIAMOND = 1, DOT = 2, FLAG = 3;
    static final String[] ICONS = {"Initials", "Diamond", "Dot", "Flag"};

    /** Black or white, whatever can be read on this colour. */
    static int ink(int color) {
        return (color >> 16 & 255) * 0.299 + (color >> 8 & 255) * 0.587 + (color & 255) * 0.114 > 140.0 ? 0xFF10161C : 0xFFFFFFFF;
    }

    /** Where a place relative to the camera is on the screen (x, y); null when it is behind the camera. */
    public interface Projector {
        float[] at(double x, double y, double z);
    }

    public static final List<Waypoint> ALL = new ArrayList<Waypoint>();
    private static File file;
    private static boolean dead;

    static void load(File directory) {
        file = new File(directory, "icecore-waypoints.properties");
        if (!file.isFile()) return;
        Properties values = new Properties();
        try (FileInputStream input = new FileInputStream(file)) {
            values.load(input);
        } catch (Exception ignored) {
            return;
        }
        ALL.clear();
        for (int index = 0; index < 1000 && values.containsKey(index + ".name"); index++) {
            try {
                Waypoint point = new Waypoint();
                point.name = values.getProperty(index + ".name");
                point.world = values.getProperty(index + ".world", "");
                point.dimension = values.getProperty(index + ".dimension", "");
                point.x = Integer.parseInt(values.getProperty(index + ".x"));
                point.y = Integer.parseInt(values.getProperty(index + ".y"));
                point.z = Integer.parseInt(values.getProperty(index + ".z"));
                point.color = (int) Long.parseLong(values.getProperty(index + ".color", "ff55b8f5"), 16);
                point.shown = !"false".equals(values.getProperty(index + ".shown"));
                point.death = "true".equals(values.getProperty(index + ".death"));
                point.icon = Math.floorMod(Integer.parseInt(values.getProperty(index + ".icon", "1")), ICONS.length);
                point.size = Math.max(10, Math.min(500, Integer.parseInt(values.getProperty(index + ".size", "100"))));
                point.letters = values.getProperty(index + ".letters", "");
                ALL.add(point);
            } catch (NumberFormatException ignored) {
                // A line somebody broke by hand is skipped.
            }
        }
    }

    public static void save() {
        if (file == null) return;
        final Properties values = new Properties();
        for (int index = 0; index < ALL.size(); index++) {
            Waypoint point = ALL.get(index);
            values.setProperty(index + ".name", point.name);
            values.setProperty(index + ".world", point.world);
            values.setProperty(index + ".dimension", point.dimension);
            values.setProperty(index + ".x", Integer.toString(point.x));
            values.setProperty(index + ".y", Integer.toString(point.y));
            values.setProperty(index + ".z", Integer.toString(point.z));
            values.setProperty(index + ".color", String.format("%08x", point.color));
            values.setProperty(index + ".shown", Boolean.toString(point.shown));
            values.setProperty(index + ".death", Boolean.toString(point.death));
            values.setProperty(index + ".icon", Integer.toString(point.icon));
            values.setProperty(index + ".size", Integer.toString(point.size));
            values.setProperty(index + ".letters", point.letters);
        }
        final File target = file;
        IcecoreMods.SAVER.execute(() -> {
            File parent = target.getParentFile();
            if (parent != null && !parent.isDirectory() && !parent.mkdirs()) return;
            try (FileOutputStream output = new FileOutputStream(target)) {
                values.store(output, "ICECORE waypoints");
            } catch (Exception ignored) {
            }
        });
    }

    public static boolean inWorld() {
        return IcecoreHud.ready() && !IcecoreHud.data().world.isEmpty();
    }

    public static boolean here(Waypoint point) {
        IcecoreHud.Data data = IcecoreHud.data();
        return IcecoreHud.ready() && point.world.equals(data.world) && point.dimension.equals(data.dimension);
    }

    /** Marks the block the player stands on; null when there is no world. */
    public static Waypoint add(String name) {
        Waypoint point = create(name);
        if (point == null) return null;
        ALL.add(0, point);
        save();
        return point;
    }

    static void standHere(Waypoint point) {
        IcecoreHud.Data data = IcecoreHud.data();
        point.world = data.world;
        point.dimension = data.dimension;
        point.x = (int) Math.floor(data.x);
        point.y = (int) Math.floor(data.y);
        point.z = (int) Math.floor(data.z);
    }

    /** A waypoint where the player stands that is not in the list yet. */
    static Waypoint create(String name) {
        if (!inWorld()) return null;
        Waypoint point = new Waypoint();
        int number = 1;
        for (int index = 0; index < ALL.size(); index++) if (here(ALL.get(index)) && !ALL.get(index).death) number++;
        point.name = name == null ? "Waypoint " + number : name;
        standHere(point);
        point.color = COLORS[(number - 1) % COLORS.length];
        return point;
    }

    /** Once per tick in a world. */
    static void tick() {
        boolean now = IcecoreHud.data().health <= 0.0F;
        if (now && !dead && IcecoreMods.WAYPOINTS.enabled && IcecoreMods.WAYPOINTS.on("death")) {
            for (int index = ALL.size() - 1; index >= 0; index--) if (ALL.get(index).death && ALL.get(index).world.equals(IcecoreHud.data().world)) ALL.remove(index);
            Waypoint point = add("Last death");
            if (point != null) {
                point.death = true;
                point.color = 0xFFEF5B72;
                save();
            }
        }
        dead = now;
    }

    public static int distance(Waypoint point) {
        IcecoreHud.Data data = IcecoreHud.data();
        double dx = point.x + 0.5 - data.x, dy = point.y - data.y, dz = point.z + 0.5 - data.z;
        return (int) Math.round(Math.sqrt(dx * dx + dy * dy + dz * dz));
    }

    public static boolean visible() {
        return IcecoreMods.WAYPOINTS.enabled && !ALL.isEmpty() && IcecoreHud.ready();
    }

    public static void render(IcecoreHud.Canvas canvas, int width, int height, double cameraX, double cameraY, double cameraZ, Projector projector) {
        if (!visible()) return;
        IcecoreMods.Mod mod = IcecoreMods.WAYPOINTS;
        float scale = mod.get("size").decimal() / 100.0F;
        int limit = mod.get("range").number() == 0 ? Integer.MAX_VALUE : mod.get("range").number();
        boolean background = mod.on("background");
        for (int index = ALL.size() - 1; index >= 0; index--) {
            Waypoint point = ALL.get(index);
            if (!point.shown || !here(point)) continue;
            int distance = distance(point);
            if (distance > limit) continue;
            float[] spot = projector.at(point.x + 0.5 - cameraX, point.y + 1.2 - cameraY, point.z + 0.5 - cameraZ);
            if (spot == null || spot[0] < -60.0F || spot[0] > width + 60.0F || spot[1] < -30.0F || spot[1] > height + 30.0F) continue;
            // Looking straight at a waypoint always shows everything about it.
            boolean aimed = Math.abs(spot[0] - width / 2.0F) < 14.0F && Math.abs(spot[1] - height / 2.0F) < 14.0F;
            String label = mod.on("names") || aimed ? point.name : "";
            if (mod.on("distance") || aimed) label += (label.isEmpty() ? "" : "  ") + distance + " m";
            canvas.begin(spot[0], spot[1], scale * point.size / 100.0F);
            marker(canvas, point);
            if (!label.isEmpty()) {
                int wide = canvas.textWidth(label);
                if (background) canvas.rect(-wide / 2 - 3, 8, wide - wide / 2 + 3, 20, 0x70000000);
                canvas.text(label, -wide / 2, 10, 0xFFFFFFFF, true);
            }
            canvas.end();
        }
    }

    static void marker(IcecoreHud.Canvas canvas, Waypoint point) {
        int color = 0xFF000000 | point.color;
        if (point.icon == INITIALS) {
            String letters = point.initials();
            int half = Math.max(6, canvas.textWidth(letters) / 2 + 3);
            canvas.rect(-half, -8, half, 5, 0xC0000000);
            canvas.rect(-half + 1, -9, half - 1, 6, 0xC0000000);
            canvas.rect(-half + 1, -8, half - 1, 5, color);
            for (int row = 0; row < 3; row++) canvas.rect(row - 2, 5 + row, 3 - row, 6 + row, color);
            canvas.text(letters, -canvas.textWidth(letters) / 2, -5, ink(color), false);
        } else if (point.icon == DOT) {
            // Every row once, so that nothing is drawn twice.
            for (int row = -6; row <= 6; row++) {
                int wide = (int) Math.sqrt(43 - row * row), inner = row * row > 20 ? -1 : (int) Math.sqrt(24 - row * row);
                if (inner < 0) {
                    canvas.rect(-wide, row, wide + 1, row + 1, 0xFF10161C);
                    continue;
                }
                canvas.rect(-wide, row, -inner, row + 1, 0xFF10161C);
                canvas.rect(-inner, row, inner + 1, row + 1, color);
                canvas.rect(inner + 1, row, wide + 1, row + 1, 0xFF10161C);
            }
        } else if (point.icon == FLAG) {
            canvas.rect(-5, -8, -2, 7, 0xC0000000);
            canvas.rect(-2, -8, 7, 0, 0xC0000000);
            canvas.rect(-4, -7, -3, 6, 0xFFE8F3FB);
            canvas.rect(-3, -7, 6, -1, color);
        } else {
            for (int row = -5; row <= 5; row++) canvas.rect(Math.abs(row) - 5, row, 6 - Math.abs(row), row + 1, 0xC0000000);
            for (int row = -4; row <= 4; row++) canvas.rect(Math.abs(row) - 4, row, 5 - Math.abs(row), row + 1, color);
        }
    }

    // ---- Minecraft 1.8.9 has no simple camera, so it hands over the matrices of the world it just drew.

    private static final float[] MODEL = new float[16];
    private static final float[] PROJECTION = new float[16];
    private static double worldX, worldY, worldZ;
    private static boolean captured;

    public static void capture(java.nio.FloatBuffer model, java.nio.FloatBuffer projection, double x, double y, double z) {
        for (int index = 0; index < 16; index++) {
            MODEL[index] = model.get(index);
            PROJECTION[index] = projection.get(index);
        }
        worldX = x;
        worldY = y;
        worldZ = z;
        captured = true;
    }

    public static void renderCaptured(IcecoreHud.Canvas canvas, int width, int height) {
        if (!captured) return;
        captured = false;
        render(canvas, width, height, worldX, worldY, worldZ, (x, y, z) -> {
            double[] eye = multiply(MODEL, x, y, z, 1.0);
            double[] clip = multiply(PROJECTION, eye[0], eye[1], eye[2], eye[3]);
            if (clip[3] < 0.1) return null;
            return new float[] {(float) ((clip[0] / clip[3] + 1.0) * width / 2.0), (float) ((1.0 - clip[1] / clip[3]) * height / 2.0)};
        });
    }

    private static double[] multiply(float[] matrix, double x, double y, double z, double w) {
        double[] result = new double[4];
        for (int row = 0; row < 4; row++) result[row] = matrix[row] * x + matrix[4 + row] * y + matrix[8 + row] * z + matrix[12 + row] * w;
        return result;
    }

    private IcecoreWaypoints() {
    }
}
