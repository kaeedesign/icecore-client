package dev.icecore.client.ui;

import com.google.gson.JsonObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.util.Arrays;
import java.util.Properties;

/**
 * The colours of the menu: the launcher's theme (Settings, Look), one of the same themes picked on the Themes page, or
 * the player's own colours. The last look is remembered, so the menu never flashes in other colours.
 */
public final class IcecoreLook {
    public static final int ACCENT = 0, LEFT = 1, RIGHT = 2, BACKGROUND = 3;
    public static final String CUSTOM = "Custom";
    /** The launcher's themes: accent, left glow, right glow, window. */
    public static final String[] NAMES = {"Ice", "Emerald", "Sunset", "Sakura", "Amethyst", "Gold", "Nether", "Ocean", "Lime", "Mono", "Midnight"};
    private static final int[][] THEMES = {
        {0xFF6FC3FF, 0xFF2A7DFF, 0xFFA02FE8, 0xFF040507}, {0xFF4ADE80, 0xFF0F9D58, 0xFF14B8A6, 0xFF030805},
        {0xFFFF9D5C, 0xFFFF4D4D, 0xFFFF9D2E, 0xFF0A0504}, {0xFFFF8FC7, 0xFFE83E8C, 0xFFA56BFF, 0xFF0A0408},
        {0xFFB794FF, 0xFF6D3BFF, 0xFFD13BFF, 0xFF07040D}, {0xFFFFD35C, 0xFFB8860B, 0xFFFF8C1A, 0xFF090703},
        {0xFFFF5F5F, 0xFFC81E1E, 0xFF7A0F2B, 0xFF0A0303}, {0xFF4FE3E3, 0xFF006D8F, 0xFF1FB6A6, 0xFF02080B},
        {0xFFC4F042, 0xFF5C8F00, 0xFF2FAE5A, 0xFF060802}, {0xFFE6E6E6, 0xFF555555, 0xFF777777, 0xFF050505},
        {0xFF6FC3FF, 0xFF2A7DFF, 0xFFA02FE8, 0xFF030406}
    };
    private static final String[] KEYS = {"accent", "glowLeft", "glowRight", "background"};
    private static final File FILE = new File("config", "icecore-look.properties");
    private static final float FADE_MS = 280.0F;

    private static int[] launcher = THEMES[0].clone(), own = THEMES[0].clone();
    private static boolean follow = true;
    private static String name = NAMES[0];
    /** In percent: how strong the two lights are, and how much of the game shows through the window. */
    private static int glow = 100, glass = 50;
    /** How loud the menu is, in percent of the launcher's own sounds, and which sounds were chosen there ("off" for none). */
    private static int sound = 100;
    private static volatile String soundTheme = "synth";

    private static int[] shown, from, target;
    private static long since;
    private static int paintedGlass = -1;
    private static boolean loaded;
    private static volatile boolean asking;

    /** Asks the launcher for its theme; call when the menu opens. */
    public static void refresh() {
        load();
        if (asking || !IcecoreLink.available()) return;
        asking = true;
        Thread thread = new Thread(() -> {
            try {
                JsonObject look = IcecoreLink.request("GET", "/api/look");
                int[] colors = new int[KEYS.length];
                for (int index = 0; index < KEYS.length; index++) colors[index] = color(IcecoreLink.string(look, KEYS[index]), THEMES[0][index]);
                String sounds = IcecoreLink.string(look, "sounds");
                if (!sounds.matches("synth|lofi|noteblock|off")) sounds = soundTheme;
                synchronized (IcecoreLook.class) {
                    if (Arrays.equals(colors, launcher) && sounds.equals(soundTheme)) return;
                    launcher = colors;
                    soundTheme = sounds;
                    save();
                }
            } catch (Exception older) {
                // An older launcher, or none: the last known colours stay.
            } finally {
                asking = false;
            }
        }, "ICECORE menu colours");
        thread.setDaemon(true);
        thread.start();
    }

    /** The accent to paint with now. Call once for every frame: colours change softly from one theme to the next. */
    public static synchronized int use() {
        load();
        int[] wanted = follow ? launcher : own;
        long now = System.nanoTime();
        if (shown == null) {
            shown = wanted.clone();
            from = shown;
            target = shown;
        } else if (!Arrays.equals(wanted, target)) {
            from = shown.clone();
            target = wanted.clone();
            since = now;
        }
        boolean fading = !Arrays.equals(shown, target);
        if (fading) {
            float part = Math.min(1.0F, (now - since) / 1.0E6F / FADE_MS);
            part = part * part * (3.0F - 2.0F * part);
            shown = new int[target.length];
            for (int index = 0; index < target.length; index++) shown[index] = part >= 1.0F ? target[index] : IcecoreMenuLayout.mix(from[index], target[index], part);
        }
        if (fading || paintedGlass != glass) {
            paintedGlass = glass;
            IcecoreMenuLayout.paint(shown[ACCENT], shown[BACKGROUND], glass / 100.0F);
        }
        return shown[ACCENT];
    }

    static int light(boolean left) {
        int color = shown == null ? THEMES[0][left ? LEFT : RIGHT] : shown[left ? LEFT : RIGHT];
        return IcecoreMenuLayout.see(color, Math.min(255, 0x52 * glow / 100));
    }

    public static boolean follows() {
        return follow;
    }

    public static String name() {
        return name;
    }

    /** The colours of a theme, or those of the launcher for -1. */
    public static int[] theme(int index) {
        return index < 0 ? launcher : THEMES[index];
    }

    /** One of {@link #NAMES}, or -1 to look like the launcher. */
    public static synchronized void choose(int index) {
        follow = index < 0;
        if (index >= 0) {
            own = THEMES[index].clone();
            name = NAMES[index];
        }
        save();
    }

    public static synchronized int color(int part) {
        return (follow ? launcher : own)[part];
    }

    /** Changes one colour; it is saved with {@link #save()}. */
    public static synchronized void color(int part, int value) {
        if (color(part) == value) return;
        if (follow) own = launcher.clone();
        follow = false;
        name = CUSTOM;
        own[part] = 0xFF000000 | value;
    }

    public static int glow() {
        return glow;
    }

    public static void glow(int percent) {
        glow = Math.max(0, Math.min(200, percent));
    }

    public static int glass() {
        return glass;
    }

    public static void glass(int percent) {
        glass = Math.max(0, Math.min(100, percent));
    }

    public static int sound() {
        return sound;
    }

    public static void sound(int percent) {
        sound = Math.max(0, Math.min(200, percent));
    }

    static String soundTheme() {
        return soundTheme;
    }

    private static synchronized void load() {
        if (loaded) return;
        loaded = true;
        Properties values = new Properties();
        if (!FILE.isFile()) return;
        try (FileInputStream input = new FileInputStream(FILE)) {
            values.load(input);
        } catch (Exception unreadable) {
            return;
        }
        follow = !"false".equals(values.getProperty("followLauncher"));
        name = values.getProperty("theme", NAMES[0]);
        for (int index = 0; index < KEYS.length; index++) {
            launcher[index] = color(values.getProperty("launcher." + KEYS[index], ""), THEMES[0][index]);
            own[index] = color(values.getProperty("own." + KEYS[index], ""), THEMES[0][index]);
        }
        glow(number(values.getProperty("glow"), glow));
        glass(number(values.getProperty("glass"), glass));
        sound(number(values.getProperty("sound"), sound));
        String sounds = values.getProperty("sounds", "");
        if (sounds.matches("synth|lofi|noteblock|off")) soundTheme = sounds;
    }

    public static synchronized void save() {
        Properties values = new Properties();
        values.setProperty("followLauncher", Boolean.toString(follow));
        values.setProperty("theme", name);
        for (int index = 0; index < KEYS.length; index++) {
            values.setProperty("launcher." + KEYS[index], String.format("#%06X", launcher[index] & 0xFFFFFF));
            values.setProperty("own." + KEYS[index], String.format("#%06X", own[index] & 0xFFFFFF));
        }
        values.setProperty("glow", Integer.toString(glow));
        values.setProperty("glass", Integer.toString(glass));
        values.setProperty("sound", Integer.toString(sound));
        values.setProperty("sounds", soundTheme);
        try {
            if (!FILE.getParentFile().isDirectory() && !FILE.getParentFile().mkdirs()) return;
            try (FileOutputStream output = new FileOutputStream(FILE)) {
                values.store(output, "Look of the ICECORE menu");
            }
        } catch (Exception notSaved) {
            // The colours still show until the game is closed.
        }
    }

    private static int number(String value, int fallback) {
        try {
            return value == null ? fallback : Integer.parseInt(value.trim());
        } catch (NumberFormatException damaged) {
            return fallback;
        }
    }

    private static int color(String value, int fallback) {
        if (!value.matches("#[0-9a-fA-F]{6}")) return fallback;
        return 0xFF000000 | Integer.parseInt(value.substring(1), 16);
    }

    private IcecoreLook() {
    }
}
