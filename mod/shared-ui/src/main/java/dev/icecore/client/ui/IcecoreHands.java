package dev.icecore.client.ui;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.util.Properties;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Where each first-person hand is drawn, stored in config/icecore-hands.properties. Only the picture changes. */
public final class IcecoreHands {
    public static final int RIGHT = 0;
    public static final int LEFT = 1;
    public static final int SIDE = 0;
    public static final int HEIGHT = 1;
    public static final int DISTANCE = 2;
    public static final int TILT = 3;
    public static final int SIZE = 4;
    public static final int COUNT = 5;
    private static final int[] MINIMUM = {-100, -100, -100, -90, 50};
    private static final int[] MAXIMUM = {100, 100, 100, 90, 150};
    private static final int[] DEFAULT = {0, 0, 0, 0, 100};
    /** Kinds of held items; the empty hand has none. */
    public static final int NOTHING = -1, WEAPON = 0, TOOL = 1, BLOCK = 2, FOOD = 3, OTHER = 4, SHIELD = 5;
    public static final String[] KINDS = {"Weapons", "Tools", "Blocks", "Food", "Other", "Shields"};
    private static final int[] ITEM_SIZES = {100, 100, 100, 100, 100, 100};
    private static final int ITEM_MINIMUM = 10;
    private static final int ITEM_MAXIMUM = 300;
    private static final String[] HANDS = {"right", "left"};
    private static final String[] KEYS = {"Side", "Height", "Distance", "Tilt", "Size"};

    /** Where the hand sits without changes; tilting and resizing happen around this point. */
    public static final float PIVOT_X = 0.56F;
    public static final float PIVOT_Y = -0.52F;
    public static final float PIVOT_Z = -0.72F;

    public static boolean enabled = true;
    /** Minecraft 1.8.9 has no off hand. */
    public static boolean offHand = true;
    private static final int[][] VALUES = {DEFAULT.clone(), DEFAULT.clone()};
    private static File file;
    private static final ExecutorService SAVER = Executors.newSingleThreadExecutor(task -> {
        Thread thread = new Thread(task, "ICECORE hands saver");
        thread.setDaemon(true);
        return thread;
    });

    public static void load(File configDirectory) {
        file = new File(configDirectory, "icecore-hands.properties");
        if (!file.isFile()) return;
        Properties values = new Properties();
        try (FileInputStream input = new FileInputStream(file)) {
            values.load(input);
        } catch (Exception ignored) {
            return;
        }
        enabled = Boolean.parseBoolean(values.getProperty("enabled", "true"));
        for (int kind = 0; kind < KINDS.length; kind++) {
            try {
                ITEM_SIZES[kind] = clampItem(Integer.parseInt(values.getProperty("item" + KINDS[kind], "100").trim()));
            } catch (NumberFormatException ignored) {
                ITEM_SIZES[kind] = 100;
            }
        }
        for (int hand = 0; hand < 2; hand++) {
            for (int setting = 0; setting < COUNT; setting++) {
                try {
                    VALUES[hand][setting] = clamp(setting, Integer.parseInt(values.getProperty(HANDS[hand] + KEYS[setting], Integer.toString(DEFAULT[setting])).trim()));
                } catch (NumberFormatException ignored) {
                    VALUES[hand][setting] = DEFAULT[setting];
                }
            }
        }
    }

    public static void save() {
        if (file == null) return;
        final Properties values = new Properties();
        values.setProperty("enabled", Boolean.toString(enabled));
        for (int kind = 0; kind < KINDS.length; kind++) values.setProperty("item" + KINDS[kind], Integer.toString(ITEM_SIZES[kind]));
        for (int hand = 0; hand < 2; hand++) {
            for (int setting = 0; setting < COUNT; setting++) values.setProperty(HANDS[hand] + KEYS[setting], Integer.toString(VALUES[hand][setting]));
        }
        final File target = file;
        SAVER.execute(() -> {
            File parent = target.getParentFile();
            if (parent != null && !parent.isDirectory() && !parent.mkdirs()) return;
            try (FileOutputStream output = new FileOutputStream(target)) {
                values.store(output, "ICECORE hand position");
            } catch (Exception ignored) {
            }
        });
    }

    private static int clampItem(int value) {
        return Math.max(ITEM_MINIMUM, Math.min(ITEM_MAXIMUM, value));
    }

    public static int kinds() {
        return offHand ? KINDS.length : SHIELD;
    }

    public static int item(int kind) {
        return ITEM_SIZES[kind];
    }

    public static void item(int kind, int value) {
        ITEM_SIZES[kind] = clampItem(value);
        save();
    }

    public static float itemFraction(int value) {
        return (value - ITEM_MINIMUM) / (float) (ITEM_MAXIMUM - ITEM_MINIMUM);
    }

    public static int itemAt(float fraction) {
        return clampItem(Math.round((ITEM_MINIMUM + fraction * (ITEM_MAXIMUM - ITEM_MINIMUM)) / 5.0F) * 5);
    }

    public static boolean changed(int hand, int kind) {
        return changed(hand) || enabled && kind >= 0 && ITEM_SIZES[kind] != 100;
    }

    public static float size(int hand, int kind) {
        return size(hand) * (kind < 0 ? 1.0F : ITEM_SIZES[kind] / 100.0F);
    }

    public static int get(int hand, int setting) {
        return VALUES[hand][setting];
    }

    public static void set(int hand, int setting, int value) {
        VALUES[hand][setting] = clamp(setting, value);
        save();
    }

    /** Position of the value on its slider, from 0 to 1. */
    public static float fraction(int hand, int setting) {
        return (VALUES[hand][setting] - MINIMUM[setting]) / (float) (MAXIMUM[setting] - MINIMUM[setting]);
    }

    public static int atFraction(int setting, float fraction) {
        float value = MINIMUM[setting] + fraction * (MAXIMUM[setting] - MINIMUM[setting]);
        return clamp(setting, Math.round(value / 5.0F) * 5);
    }

    /** Puts the other hand in the mirrored position. */
    public static void mirror(int from, int to) {
        for (int setting = 0; setting < COUNT; setting++) {
            VALUES[to][setting] = setting == SIDE || setting == TILT ? -VALUES[from][setting] : VALUES[from][setting];
        }
        save();
    }

    public static void reset() {
        java.util.Arrays.fill(ITEM_SIZES, 100);
        for (int hand = 0; hand < 2; hand++) System.arraycopy(DEFAULT, 0, VALUES[hand], 0, COUNT);
        save();
    }

    public static boolean changed(int hand) {
        return enabled && !java.util.Arrays.equals(VALUES[hand], DEFAULT);
    }

    public static float x(int hand) {
        return VALUES[hand][SIDE] * 0.005F;
    }

    public static float y(int hand) {
        return VALUES[hand][HEIGHT] * 0.005F;
    }

    public static float z(int hand) {
        return VALUES[hand][DISTANCE] * -0.005F;
    }

    /** Turn around the viewing axis in degrees; positive is anticlockwise on screen, as OpenGL counts it. */
    public static float tilt(int hand) {
        return -VALUES[hand][TILT];
    }

    public static float size(int hand) {
        return VALUES[hand][SIZE] / 100.0F;
    }

    public static float pivotX(int hand) {
        return hand == RIGHT ? PIVOT_X : -PIVOT_X;
    }

    private static int clamp(int setting, int value) {
        return Math.max(MINIMUM[setting], Math.min(MAXIMUM[setting], value));
    }

    private IcecoreHands() {
    }
}
