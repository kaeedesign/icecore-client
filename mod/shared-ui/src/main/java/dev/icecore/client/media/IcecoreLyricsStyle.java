package dev.icecore.client.media;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.util.Properties;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Lyrics look and placement shared by every loader, stored in config/icemedia-lyrics.properties. */
public final class IcecoreLyricsStyle {
    public static final String[] PLACEMENTS = {"Around you", "Above head", "On screen", "Left behind"};
    public static final String[] COLOR_MODES = {"Solid", "Gradient", "Rainbow", "Album cover", "Karaoke"};
    public static final String[] ANIMATIONS = {"Fade", "Slide", "Pop", "Typewriter"};
    public static final String[] FONTS = {"Regular", "Medium", "Bold"};
    public static final String[] WIDGET = {"Off", "Top left", "Top right", "Bottom left", "Bottom right"};
    public static final String[] PRESETS = {"Frost", "Aurora", "Album", "Karaoke", "Minimal"};

    public static boolean enabled = true;
    public static int placement;
    public static int colorMode = 1;
    public static int animation = 1;
    public static int font = 2;
    public static boolean glow = true;
    public static float scale = 1.0F;
    public static float distance = 3.4F;
    public static float height = 0.35F;
    public static int contextLines = 1;
    public static int offsetMs;
    public static int widget = 3;
    public static float widgetScale = 1.0F;
    public static int colorA = 0xFFEDF6FF;
    public static int colorB = 0xFF55C8EF;

    private static File file;
    private static final ExecutorService SAVER = Executors.newSingleThreadExecutor(task -> {
        Thread thread = new Thread(task, "ICEMEDIA lyrics config");
        thread.setDaemon(true);
        return thread;
    });

    public static void load(File configDirectory) {
        file = new File(configDirectory, "icemedia-lyrics.properties");
        if (!file.isFile()) return;
        Properties values = new Properties();
        try (FileInputStream input = new FileInputStream(file)) {
            values.load(input);
        } catch (Exception ignored) {
            return;
        }
        enabled = Boolean.parseBoolean(values.getProperty("enabled", "true"));
        placement = index(values, "placement", PLACEMENTS.length, placement);
        colorMode = index(values, "colorMode", COLOR_MODES.length, colorMode);
        animation = index(values, "animation", ANIMATIONS.length, animation);
        font = index(values, "font", FONTS.length, font);
        widget = index(values, "widget", WIDGET.length, widget);
        widgetScale = number(values, "widgetScale", widgetScale, 0.5F, 2.0F);
        glow = Boolean.parseBoolean(values.getProperty("glow", "true"));
        scale = number(values, "scale", scale, 0.5F, 2.5F);
        distance = number(values, "distance", distance, 1.5F, 8.0F);
        height = number(values, "height", height, -1.0F, 3.0F);
        contextLines = index(values, "contextLines", 3, contextLines);
        offsetMs = (int) number(values, "offsetMs", offsetMs, -5000.0F, 5000.0F);
        colorA = color(values, "colorA", colorA);
        colorB = color(values, "colorB", colorB);
    }

    public static void save() {
        if (file == null) return;
        final Properties values = new Properties();
        values.setProperty("enabled", Boolean.toString(enabled));
        values.setProperty("placement", Integer.toString(placement));
        values.setProperty("colorMode", Integer.toString(colorMode));
        values.setProperty("animation", Integer.toString(animation));
        values.setProperty("font", Integer.toString(font));
        values.setProperty("widget", Integer.toString(widget));
        values.setProperty("widgetScale", Float.toString(widgetScale));
        values.setProperty("glow", Boolean.toString(glow));
        values.setProperty("scale", Float.toString(scale));
        values.setProperty("distance", Float.toString(distance));
        values.setProperty("height", Float.toString(height));
        values.setProperty("contextLines", Integer.toString(contextLines));
        values.setProperty("offsetMs", Integer.toString(offsetMs));
        values.setProperty("colorA", String.format("#%06X", colorA & 0xFFFFFF));
        values.setProperty("colorB", String.format("#%06X", colorB & 0xFFFFFF));
        final File target = file;
        SAVER.execute(() -> {
            File parent = target.getParentFile();
            if (parent != null && !parent.isDirectory() && !parent.mkdirs()) return;
            try (FileOutputStream output = new FileOutputStream(target)) {
                values.store(output, "ICEMEDIA lyrics");
            } catch (Exception ignored) {
            }
        });
    }

    public static void applyPreset(int preset) {
        switch (preset) {
            case 0: colorMode = 1; animation = 1; glow = true; font = 2; contextLines = 1; colorA = 0xFFEDF6FF; colorB = 0xFF55C8EF; break;
            case 1: colorMode = 2; animation = 2; glow = true; font = 2; contextLines = 1; break;
            case 2: colorMode = 3; animation = 0; glow = true; font = 1; contextLines = 1; break;
            case 3: colorMode = 4; animation = 1; glow = false; font = 2; contextLines = 2; colorA = 0xFFEDF6FF; colorB = 0xFF8BE4FF; break;
            default: colorMode = 0; animation = 0; glow = false; font = 1; contextLines = 0; colorA = 0xFFFFFFFF; break;
        }
        save();
    }

    private static int index(Properties values, String key, int count, int fallback) {
        try {
            int value = Integer.parseInt(values.getProperty(key, Integer.toString(fallback)));
            return value >= 0 && value < count ? value : fallback;
        } catch (NumberFormatException ignored) {
            return fallback;
        }
    }

    private static float number(Properties values, String key, float fallback, float minimum, float maximum) {
        try {
            return Math.max(minimum, Math.min(maximum, Float.parseFloat(values.getProperty(key, Float.toString(fallback)))));
        } catch (NumberFormatException ignored) {
            return fallback;
        }
    }

    private static int color(Properties values, String key, int fallback) {
        try {
            return 0xFF000000 | Integer.parseInt(values.getProperty(key, "").replace("#", ""), 16);
        } catch (NumberFormatException ignored) {
            return fallback;
        }
    }

    private IcecoreLyricsStyle() {
    }
}
