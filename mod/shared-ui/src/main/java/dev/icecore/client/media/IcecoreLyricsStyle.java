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
    public static final String[] WIDGET = {"Off", "Top left", "Top right", "Bottom left", "Bottom right", "Your own place"};
    /** Your own place: set by dragging the card in Edit HUD. */
    public static final int OWN_PLACE = 5;
    public static final String[] LOOKS = {"Card", "Compact", "Text only", "Cover only", "Music icon"};
    public static final String[] ACCENTS = {"Like the lyrics", "Ice", "Album cover", "Your colour"};
    public static final String[] PRESETS = {"Frost", "Aurora", "Album", "Karaoke", "Minimal", "Crisp"};
    public static final String[] SHADOWS = {"Off", "Soft", "Sharp"};
    public static final String[] BACKDROPS = {"Off", "Behind the line", "Behind all lines", "Full width"};
    public static final String[] ALIGNS = {"Centre", "Left", "Right"};
    public static final String[] CASES = {"As written", "UPPERCASE", "lowercase"};
    public static final String[] GLOW_COLORS = {"Like the text", "Your colour"};
    public static final String[] QUALITIES = {"Normal", "High", "Ultra"};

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
    /** Lyrics: how see-through they are, and how high above the bottom of the screen they sit when on the screen. */
    public static float opacity = 1.0F;
    public static float screenLift = 72.0F;
    /** Text: letter and line spacing, case, alignment and the lines around the sung one. */
    public static float letterSpacing;
    public static float lineSpacing = 1.0F;
    public static int textCase;
    public static int align;
    public static float contextSize = 0.66F;
    public static float contextOpacity = 0.42F;
    public static int contextColor = 0xFFEDF6FF;
    public static boolean ownContextColor;
    /** Effects around the letters. */
    public static int shadow = 1;
    public static int shadowColor = 0xFF020812;
    public static float shadowOpacity = 0.55F;
    public static boolean outline;
    public static int outlineColor = 0xFF000000;
    public static float outlineWidth = 1.0F;
    public static float glowStrength = 1.0F;
    public static int glowSource;
    public static int glowColor = 0xFF55C8EF;
    /** A box behind the lyrics. */
    public static int backdrop;
    public static int backdropColor = 0xFF0A1624;
    public static float backdropOpacity = 0.6F;
    public static float backdropRound = 1.0F;
    public static float backdropPadding = 1.0F;
    public static boolean backdropBorder;
    public static int backdropBorderColor = 0xFF55C8EF;
    /** How many pixels the lyrics in the world are painted with: more is sharper and costs more. */
    public static int quality = 1;
    /** The now-playing card. */
    public static int look;
    public static float widgetX, widgetY = 1.0F;
    public static float widgetWidth = 176.0F;
    public static float widgetOpacity = 1.0F;
    public static float backgroundOpacity = 1.0F;
    public static float roundness = 1.0F;
    public static boolean border = true;
    public static boolean artist = true;
    public static boolean bar = true;
    public static boolean times = true;
    public static boolean hidePaused;
    public static int accent;
    public static int accentColor = 0xFF55B8F5;
    public static int background = 0xFF0A1624;
    public static int titleColor = 0xFFF3F8FF;
    public static int artistColor = 0xFF92A7B9;
    /** Grows with every change, so pictures of the card are painted again. */
    public static int changes;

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
        opacity = number(values, "opacity", opacity, 0.1F, 1.0F);
        screenLift = number(values, "screenLift", screenLift, 0.0F, 400.0F);
        letterSpacing = number(values, "letterSpacing", letterSpacing, -1.0F, 6.0F);
        lineSpacing = number(values, "lineSpacing", lineSpacing, 0.8F, 1.8F);
        textCase = index(values, "textCase", CASES.length, textCase);
        align = index(values, "align", ALIGNS.length, align);
        contextSize = number(values, "contextSize", contextSize, 0.4F, 1.0F);
        contextOpacity = number(values, "contextOpacity", contextOpacity, 0.0F, 1.0F);
        contextColor = color(values, "contextColor", contextColor);
        ownContextColor = Boolean.parseBoolean(values.getProperty("ownContextColor", Boolean.toString(ownContextColor)));
        shadow = index(values, "shadow", SHADOWS.length, shadow);
        shadowColor = color(values, "shadowColor", shadowColor);
        shadowOpacity = number(values, "shadowOpacity", shadowOpacity, 0.0F, 1.0F);
        outline = Boolean.parseBoolean(values.getProperty("outline", Boolean.toString(outline)));
        outlineColor = color(values, "outlineColor", outlineColor);
        outlineWidth = number(values, "outlineWidth", outlineWidth, 0.5F, 3.0F);
        glowStrength = number(values, "glowStrength", glowStrength, 0.2F, 3.0F);
        glowSource = index(values, "glowSource", GLOW_COLORS.length, glowSource);
        glowColor = color(values, "glowColor", glowColor);
        backdrop = index(values, "backdrop", BACKDROPS.length, backdrop);
        backdropColor = color(values, "backdropColor", backdropColor);
        backdropOpacity = number(values, "backdropOpacity", backdropOpacity, 0.0F, 1.0F);
        backdropRound = number(values, "backdropRound", backdropRound, 0.0F, 2.0F);
        backdropPadding = number(values, "backdropPadding", backdropPadding, 0.0F, 3.0F);
        backdropBorder = Boolean.parseBoolean(values.getProperty("backdropBorder", Boolean.toString(backdropBorder)));
        backdropBorderColor = color(values, "backdropBorderColor", backdropBorderColor);
        quality = index(values, "quality", QUALITIES.length, quality);
        look = index(values, "look", LOOKS.length, look);
        widgetX = number(values, "widgetX", widgetX, 0.0F, 1.0F);
        widgetY = number(values, "widgetY", widgetY, 0.0F, 1.0F);
        widgetWidth = number(values, "widgetWidth", widgetWidth, 120.0F, 320.0F);
        widgetOpacity = number(values, "widgetOpacity", widgetOpacity, 0.1F, 1.0F);
        backgroundOpacity = number(values, "backgroundOpacity", backgroundOpacity, 0.0F, 1.0F);
        roundness = number(values, "roundness", roundness, 0.0F, 2.0F);
        border = Boolean.parseBoolean(values.getProperty("border", Boolean.toString(border)));
        artist = Boolean.parseBoolean(values.getProperty("artist", Boolean.toString(artist)));
        bar = Boolean.parseBoolean(values.getProperty("bar", Boolean.toString(bar)));
        times = Boolean.parseBoolean(values.getProperty("times", Boolean.toString(times)));
        hidePaused = Boolean.parseBoolean(values.getProperty("hidePaused", Boolean.toString(hidePaused)));
        accent = index(values, "accent", ACCENTS.length, accent);
        accentColor = color(values, "accentColor", accentColor);
        background = color(values, "background", background);
        titleColor = color(values, "titleColor", titleColor);
        artistColor = color(values, "artistColor", artistColor);
    }

    /** The card was dropped with its top-left corner here; kept as a share of the free room, so it stays put at any window size. */
    public static void place(float left, float top, float width, float height, float screenWidth, float screenHeight) {
        widget = OWN_PLACE;
        widgetX = share(left, screenWidth - width);
        widgetY = share(top, screenHeight - height);
        save();
    }

    private static float share(float at, float room) {
        if (room <= 0.0F) return 0.0F;
        float value = Math.max(0.0F, Math.min(1.0F, at / room));
        // Close to an edge means at the edge.
        return value < 0.015F ? 0.0F : value > 0.985F ? 1.0F : value;
    }

    public static void save() {
        changes++;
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
        values.setProperty("opacity", Float.toString(opacity));
        values.setProperty("screenLift", Float.toString(screenLift));
        values.setProperty("letterSpacing", Float.toString(letterSpacing));
        values.setProperty("lineSpacing", Float.toString(lineSpacing));
        values.setProperty("textCase", Integer.toString(textCase));
        values.setProperty("align", Integer.toString(align));
        values.setProperty("contextSize", Float.toString(contextSize));
        values.setProperty("contextOpacity", Float.toString(contextOpacity));
        values.setProperty("contextColor", hex(contextColor));
        values.setProperty("ownContextColor", Boolean.toString(ownContextColor));
        values.setProperty("shadow", Integer.toString(shadow));
        values.setProperty("shadowColor", hex(shadowColor));
        values.setProperty("shadowOpacity", Float.toString(shadowOpacity));
        values.setProperty("outline", Boolean.toString(outline));
        values.setProperty("outlineColor", hex(outlineColor));
        values.setProperty("outlineWidth", Float.toString(outlineWidth));
        values.setProperty("glowStrength", Float.toString(glowStrength));
        values.setProperty("glowSource", Integer.toString(glowSource));
        values.setProperty("glowColor", hex(glowColor));
        values.setProperty("backdrop", Integer.toString(backdrop));
        values.setProperty("backdropColor", hex(backdropColor));
        values.setProperty("backdropOpacity", Float.toString(backdropOpacity));
        values.setProperty("backdropRound", Float.toString(backdropRound));
        values.setProperty("backdropPadding", Float.toString(backdropPadding));
        values.setProperty("backdropBorder", Boolean.toString(backdropBorder));
        values.setProperty("backdropBorderColor", hex(backdropBorderColor));
        values.setProperty("quality", Integer.toString(quality));
        values.setProperty("look", Integer.toString(look));
        values.setProperty("widgetX", Float.toString(widgetX));
        values.setProperty("widgetY", Float.toString(widgetY));
        values.setProperty("widgetWidth", Float.toString(widgetWidth));
        values.setProperty("widgetOpacity", Float.toString(widgetOpacity));
        values.setProperty("backgroundOpacity", Float.toString(backgroundOpacity));
        values.setProperty("roundness", Float.toString(roundness));
        values.setProperty("border", Boolean.toString(border));
        values.setProperty("artist", Boolean.toString(artist));
        values.setProperty("bar", Boolean.toString(bar));
        values.setProperty("times", Boolean.toString(times));
        values.setProperty("hidePaused", Boolean.toString(hidePaused));
        values.setProperty("accent", Integer.toString(accent));
        values.setProperty("accentColor", String.format("#%06X", accentColor & 0xFFFFFF));
        values.setProperty("background", String.format("#%06X", background & 0xFFFFFF));
        values.setProperty("titleColor", String.format("#%06X", titleColor & 0xFFFFFF));
        values.setProperty("artistColor", String.format("#%06X", artistColor & 0xFFFFFF));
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
            case 4: colorMode = 0; animation = 0; glow = false; font = 1; contextLines = 0; colorA = 0xFFFFFFFF; break;
            default:
                // Crisp: no soft edges at all, a thin dark outline keeps it readable on any background.
                colorMode = 0; animation = 0; glow = false; font = 2; contextLines = 1; colorA = 0xFFFFFFFF;
                shadow = 2; shadowOpacity = 0.7F; outline = true; outlineColor = 0xFF000000; outlineWidth = 1.0F; quality = 2;
                break;
        }
        save();
    }

    private static String hex(int color) {
        return String.format("#%06X", color & 0xFFFFFF);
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
