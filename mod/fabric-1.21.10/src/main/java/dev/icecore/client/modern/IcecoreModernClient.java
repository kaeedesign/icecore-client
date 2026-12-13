package dev.icecore.client.modern;

import net.fabricmc.api.ClientModInitializer;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.util.Properties;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Entry point and settings of the built-in ICECORE client for Minecraft 1.21.11 (Fabric Loader only, no Fabric API). */
public final class IcecoreModernClient implements ClientModInitializer {
    private static final ExecutorService CONFIG_SAVER = Executors.newSingleThreadExecutor(task -> {
        Thread thread = new Thread(task, "ICECORE config saver");
        thread.setDaemon(true);
        return thread;
    });
    public static final String[] ANCHORS = {"TOP_LEFT", "TOP_RIGHT", "BOTTOM_LEFT", "BOTTOM_RIGHT"};
    public static final int[] ACCENTS = {0xFF38E7F2, 0xFF1689F8, 0xFF25C2A0, 0xFFFFB23F, 0xFFEF5B72, 0xFFE0E7EF};

    public static boolean clientMenuEnabled = true;
    public static String menuKey = "RSHIFT";
    public static int accentColor = 0xFF38E7F2;
    public static boolean menuAnimation = true;
    public static boolean musicHudEnabled = true;
    public static boolean musicHudHideWhenInactive = true;
    public static boolean musicHudHideWhenPaused;
    public static String musicHudAnchor = "BOTTOM_LEFT";
    public static int musicHudX = 14;
    public static int musicHudY = 14;
    public static float musicHudScale = 1.0F;
    public static boolean musicHudShowArtwork = true;
    public static boolean musicHudShowProgress = true;
    public static boolean lyricsHudEnabled;
    public static int lyricsOffsetMs;
    public static boolean badgeEnabled = true;
    /** Read by the launcher: when off, it does not record clips of this game. */
    public static boolean clipsEnabled = true;
    public static boolean ownNametag = true;
    public static boolean freelookEnabled = true;
    public static String freelookKey = "LMENU";
    public static boolean freelookHold = true;
    public static boolean freelookInvert;
    public static float freelookSensitivity = 1.0F;

    private static File configFile;
    private static Properties loaded = new Properties();

    @Override
    public void onInitializeClient() {
        String configPath = System.getProperty("icecore.config");
        configFile = configPath == null || configPath.trim().isEmpty()
            ? new File("config/icecore-client.properties") : new File(configPath);
        load();
        dev.icecore.client.media.IcecoreLyricsStyle.load(new File("config"));
        dev.icecore.client.ui.IcecoreHands.load(new File("config"));
        dev.icecore.client.mods.IcecoreMods.load(new File("config"));
        dev.icecore.client.mods.IcecoreHud.install(new IcecoreGame());
        dev.icecore.client.mods.IcecoreYourMods.install(IcecoreModList::list);
    }

    private static void load() {
        Properties values = new Properties();
        if (configFile.isFile()) {
            try (FileInputStream input = new FileInputStream(configFile)) {
                values.load(input);
            } catch (Exception ignored) {
                return;
            }
        }
        loaded = values;
        clientMenuEnabled = bool(values, "clientMenuEnabled", true);
        String configuredKey = values.getProperty("menuKey", "RSHIFT").trim().toUpperCase();
        if (IcecoreKeys.code(configuredKey) != IcecoreKeys.UNKNOWN) menuKey = configuredKey;
        menuAnimation = bool(values, "menuAnimation", true);
        accentColor = color(values.getProperty("accentColor", "#38E7F2"), 0xFF38E7F2);
        musicHudEnabled = bool(values, "musicHudEnabled", true);
        musicHudHideWhenInactive = bool(values, "musicHudHideWhenInactive", true);
        musicHudHideWhenPaused = bool(values, "musicHudHideWhenPaused", false);
        musicHudAnchor = anchor(values.getProperty("musicHudAnchor", "BOTTOM_LEFT"));
        musicHudX = integer(values, "musicHudX", 14, -2000, 2000);
        musicHudY = integer(values, "musicHudY", 14, -2000, 2000);
        musicHudScale = number(values, "musicHudScale", 1.0F, 0.5F, 2.0F);
        musicHudShowArtwork = bool(values, "musicHudShowArtwork", true);
        musicHudShowProgress = bool(values, "musicHudShowProgress", true);
        lyricsHudEnabled = bool(values, "lyricsHudEnabled", false);
        lyricsOffsetMs = integer(values, "lyricsOffsetMs", 0, -10000, 10000);
        badgeEnabled = bool(values, "badgeEnabled", true);
        clipsEnabled = bool(values, "clipsEnabled", true);
        ownNametag = bool(values, "ownNametag", true);
        freelookEnabled = bool(values, "freelookEnabled", true);
        String configuredFreelookKey = values.getProperty("freelookKey", "LMENU").trim().toUpperCase();
        if (configuredFreelookKey.equals("NONE") || IcecoreKeys.code(configuredFreelookKey) != IcecoreKeys.UNKNOWN) freelookKey = configuredFreelookKey;
        freelookHold = bool(values, "freelookHold", true);
        freelookInvert = bool(values, "freelookInvert", false);
        freelookSensitivity = number(values, "freelookSensitivity", 1.0F, 0.25F, 3.0F);
    }

    public static void save() {
        if (configFile == null) return;
        // Keep settings this client doesn't use (the 1.8.9 clients share the file format) instead of dropping them.
        Properties values = new Properties();
        values.putAll(loaded);
        values.setProperty("clientMenuEnabled", Boolean.toString(clientMenuEnabled));
        values.setProperty("menuKey", menuKey);
        values.setProperty("accentColor", String.format("#%06X", accentColor & 0xFFFFFF));
        values.setProperty("menuAnimation", Boolean.toString(menuAnimation));
        values.setProperty("musicHudEnabled", Boolean.toString(musicHudEnabled));
        values.setProperty("musicHudHideWhenInactive", Boolean.toString(musicHudHideWhenInactive));
        values.setProperty("musicHudHideWhenPaused", Boolean.toString(musicHudHideWhenPaused));
        values.setProperty("musicHudAnchor", musicHudAnchor);
        values.setProperty("musicHudX", Integer.toString(musicHudX));
        values.setProperty("musicHudY", Integer.toString(musicHudY));
        values.setProperty("musicHudScale", Float.toString(musicHudScale));
        values.setProperty("musicHudShowArtwork", Boolean.toString(musicHudShowArtwork));
        values.setProperty("musicHudShowProgress", Boolean.toString(musicHudShowProgress));
        values.setProperty("lyricsHudEnabled", Boolean.toString(lyricsHudEnabled));
        values.setProperty("lyricsOffsetMs", Integer.toString(lyricsOffsetMs));
        values.setProperty("badgeEnabled", Boolean.toString(badgeEnabled));
        values.setProperty("clipsEnabled", Boolean.toString(clipsEnabled));
        values.setProperty("ownNametag", Boolean.toString(ownNametag));
        values.setProperty("freelookEnabled", Boolean.toString(freelookEnabled));
        values.setProperty("freelookKey", freelookKey);
        values.setProperty("freelookHold", Boolean.toString(freelookHold));
        values.setProperty("freelookInvert", Boolean.toString(freelookInvert));
        values.setProperty("freelookSensitivity", Float.toString(freelookSensitivity));
        loaded = values;
        File file = configFile;
        Properties snapshot = new Properties();
        snapshot.putAll(values);
        CONFIG_SAVER.execute(() -> {
            File parent = file.getAbsoluteFile().getParentFile();
            if (parent != null && !parent.isDirectory() && !parent.mkdirs()) return;
            try (FileOutputStream output = new FileOutputStream(file)) {
                snapshot.store(output, "ICECORE client settings");
            } catch (Exception ignored) {
            }
        });
    }

    public static int menuKeyCode() {
        int code = IcecoreKeys.code(menuKey);
        return code == IcecoreKeys.UNKNOWN ? IcecoreKeys.code("RSHIFT") : code;
    }

    public static int freelookKeyCode() {
        int code = IcecoreKeys.code(freelookKey);
        return code;
    }

    private static String anchor(String value) {
        for (String item : ANCHORS) if (item.equals(value)) return value;
        if (value != null && value.startsWith("TOP")) return value.endsWith("RIGHT") ? "TOP_RIGHT" : "TOP_LEFT";
        return value != null && value.endsWith("RIGHT") ? "BOTTOM_RIGHT" : "BOTTOM_LEFT";
    }

    private static boolean bool(Properties values, String name, boolean fallback) {
        String value = values.getProperty(name);
        return value == null ? fallback : Boolean.parseBoolean(value.trim());
    }

    private static float number(Properties values, String name, float fallback, float minimum, float maximum) {
        try {
            return Math.max(minimum, Math.min(maximum, Float.parseFloat(values.getProperty(name, Float.toString(fallback)).trim())));
        } catch (NumberFormatException ignored) {
            return fallback;
        }
    }

    private static int integer(Properties values, String name, int fallback, int minimum, int maximum) {
        try {
            return Math.max(minimum, Math.min(maximum, Integer.parseInt(values.getProperty(name, Integer.toString(fallback)).trim())));
        } catch (NumberFormatException ignored) {
            return fallback;
        }
    }

    private static int color(String value, int fallback) {
        try {
            return 0xFF000000 | Integer.parseInt(value.trim().replace("#", ""), 16);
        } catch (NumberFormatException ignored) {
            return fallback;
        }
    }
}
