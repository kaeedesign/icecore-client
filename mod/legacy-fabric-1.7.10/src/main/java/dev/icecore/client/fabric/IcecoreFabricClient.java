package dev.icecore.client.fabric;

import net.fabricmc.api.ClientModInitializer;
import dev.icecore.client.mods.IcecoreLegacyKeys;
import org.lwjgl.input.Keyboard;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.util.Properties;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class IcecoreFabricClient implements ClientModInitializer {
    private static final ExecutorService CONFIG_SAVER = Executors.newSingleThreadExecutor(task -> {
        Thread thread = new Thread(task, "ICECORE config saver");
        thread.setDaemon(true);
        return thread;
    });
    public static boolean clientMenuEnabled = true;
    public static String menuKey = "RSHIFT";
    public static int accentColor = 0xFF38E7F2;
    public static boolean menuAnimation = true;
    public static boolean musicHudEnabled = true;
    public static boolean musicHudHideWhenInactive = true;
    public static boolean musicHudHideWhenPaused;
    public static String musicHudPreset = "PLAYER";
    public static String musicHudAnchor = "BOTTOM_LEFT";
    public static int musicHudX = 14;
    public static int musicHudY = 14;
    public static float musicHudScale = 1.0F;
    public static int musicHudWidth = 280;
    public static float musicHudOpacity = 0.92F;
    public static boolean musicHudShowArtwork = true;
    public static boolean musicHudShowAlbum;
    public static boolean musicHudShowProgress = true;
    public static boolean musicHudShowTimes = true;
    public static boolean musicHudShowControls = true;
    public static boolean lyricsHudEnabled;
    public static String lyricsDisplayMode = "ATTACHED";
    public static float lyricsHudScale = 1.0F;
    public static int lyricsHudWidth = 420;
    public static float lyricsHudOpacity = 0.95F;
    public static int lyricsPreviousLines = 1;
    public static int lyricsUpcomingLines = 1;
    public static int lyricsOffsetMs;
    public static int lyricsColor = 0xFFDDE8F0;
    public static int lyricsHighlightColor = 0xFF38E7F2;
    public static boolean badgeEnabled = true;
    public static boolean ownNametag = true;
    public static boolean freelookEnabled = true;
    public static String freelookKey = "LMENU";
    public static boolean freelookHold = true;
    public static boolean freelookInvert;
    public static float freelookSensitivity = 1.0F;
    public static final String[] FREELOOK_KEYS = {"LMENU", "V", "C", "Z", "X", "B", "G", "R", "F4", "F6"};
    private static File configFile;

    @Override
    public void onInitializeClient() {
        String configPath = System.getProperty("icecore.config");
        configFile = configPath == null || configPath.trim().isEmpty()
                ? new File("config/icecore-client.properties") : new File(configPath);
        File configDirectory = configFile.getAbsoluteFile().getParentFile();
        dev.icecore.client.ui.IcecoreHands.offHand = false;
        dev.icecore.client.ui.IcecoreHands.load(configDirectory == null ? new File("config") : configDirectory);
        dev.icecore.client.mods.IcecoreMods.load(configDirectory == null ? new File("config") : configDirectory);
        dev.icecore.client.mods.IcecoreHud.install(new IcecoreFabricGame());
        dev.icecore.client.mods.IcecoreYourMods.install(target -> {
            for (net.fabricmc.loader.api.ModContainer mod : net.fabricmc.loader.api.FabricLoader.getInstance().getAllMods()) {
                String id = mod.getMetadata().getId();
                if (mod.getContainingMod().isPresent() || id.equals("java") || id.equals("minecraft") || id.equals("fabricloader") || id.equals("mixinextras") || id.startsWith("icecore")) continue;
                target.add(new dev.icecore.client.mods.IcecoreYourMods.Entry(id, mod.getMetadata().getName(), mod.getMetadata().getVersion().getFriendlyString(), mod.getMetadata().getDescription(), null).icon(() -> {
                java.util.Optional<java.nio.file.Path> picture = mod.getMetadata().getIconPath(64).flatMap(mod::findPath);
                return picture.isPresent() ? java.nio.file.Files.newInputStream(picture.get()) : null;
            }).search(() -> {
                net.minecraft.client.MinecraftClient client = net.minecraft.client.MinecraftClient.getInstance();
                return dev.icecore.client.mods.IcecoreModScreens.find(id, mod.getRootPaths(), net.minecraft.client.gui.screen.Screen.class, () -> client.currentScreen, client.options, screen -> client.setScreen((net.minecraft.client.gui.screen.Screen) screen));
            }));
            }
        });
        dev.icecore.client.media.IcecoreLyricsStyle.load(configDirectory == null ? new File("config") : configDirectory);
        Properties values = new Properties();
        if (configFile.isFile()) {
            try (FileInputStream input = new FileInputStream(configFile)) {
                values.load(input);
            } catch (Exception ignored) {
                return;
            }
        }
        try {
            clientMenuEnabled = Boolean.parseBoolean(values.getProperty("clientMenuEnabled", "true"));
            String configuredKey = values.getProperty("menuKey", "RSHIFT").trim().toUpperCase();
            if (IcecoreLegacyKeys.code(configuredKey) != Keyboard.KEY_NONE) menuKey = configuredKey;
            menuAnimation = Boolean.parseBoolean(values.getProperty("menuAnimation", "true"));
            String color = values.getProperty("accentColor", "#1689F8").replace("#", "");
            accentColor = 0xFF000000 | Integer.parseInt(color, 16);
            musicHudEnabled = Boolean.parseBoolean(values.getProperty("musicHudEnabled", "true"));
            musicHudHideWhenInactive = Boolean.parseBoolean(values.getProperty("musicHudHideWhenInactive", "true"));
            musicHudHideWhenPaused = Boolean.parseBoolean(values.getProperty("musicHudHideWhenPaused", "false"));
            musicHudPreset = choice(values.getProperty("musicHudPreset", "PLAYER"), new String[] {"COMPACT", "PLAYER", "MINIMAL", "LYRICS", "CUSTOM"}, "PLAYER");
            musicHudAnchor = choice(values.getProperty("musicHudAnchor", "BOTTOM_LEFT"), new String[] {"TOP_LEFT", "TOP_CENTER", "TOP_RIGHT", "CENTER_LEFT", "CENTER", "CENTER_RIGHT", "BOTTOM_LEFT", "BOTTOM_CENTER", "BOTTOM_RIGHT"}, "BOTTOM_LEFT");
            musicHudX = integer(values, "musicHudX", 14, -2000, 2000);
            musicHudY = integer(values, "musicHudY", 14, -2000, 2000);
            musicHudScale = number(values, "musicHudScale", 1.0F, 0.5F, 2.0F);
            musicHudWidth = integer(values, "musicHudWidth", 280, 160, 600);
            musicHudOpacity = number(values, "musicHudOpacity", 0.92F, 0.1F, 1.0F);
            musicHudShowArtwork = Boolean.parseBoolean(values.getProperty("musicHudShowArtwork", "true"));
            musicHudShowAlbum = Boolean.parseBoolean(values.getProperty("musicHudShowAlbum", "false"));
            musicHudShowProgress = Boolean.parseBoolean(values.getProperty("musicHudShowProgress", "true"));
            musicHudShowTimes = Boolean.parseBoolean(values.getProperty("musicHudShowTimes", "true"));
            musicHudShowControls = Boolean.parseBoolean(values.getProperty("musicHudShowControls", "true"));
            lyricsHudEnabled = Boolean.parseBoolean(values.getProperty("lyricsHudEnabled", "false"));
            lyricsDisplayMode = choice(values.getProperty("lyricsDisplayMode", "ATTACHED"), new String[] {"SUBTITLE", "ATTACHED", "MINIMAL", "CUSTOM"}, "ATTACHED");
            lyricsHudScale = number(values, "lyricsHudScale", 1.0F, 0.5F, 2.0F);
            lyricsHudWidth = integer(values, "lyricsHudWidth", 420, 160, 800);
            lyricsHudOpacity = number(values, "lyricsHudOpacity", 0.95F, 0.1F, 1.0F);
            lyricsPreviousLines = integer(values, "lyricsPreviousLines", 1, 0, 3);
            lyricsUpcomingLines = integer(values, "lyricsUpcomingLines", 1, 0, 3);
            lyricsOffsetMs = integer(values, "lyricsOffsetMs", 0, -10000, 10000);
            lyricsColor = color(values.getProperty("lyricsColor", "#DDE8F0"), 0xFFDDE8F0);
            lyricsHighlightColor = color(values.getProperty("lyricsHighlightColor", "#38E7F2"), 0xFF38E7F2);
            badgeEnabled = Boolean.parseBoolean(values.getProperty("badgeEnabled", "true"));
            ownNametag = Boolean.parseBoolean(values.getProperty("ownNametag", "true"));
            freelookEnabled = Boolean.parseBoolean(values.getProperty("freelookEnabled", "true"));
            String configuredFreelookKey = values.getProperty("freelookKey", "LMENU").trim().toUpperCase();
            if (configuredFreelookKey.equals("NONE") || IcecoreLegacyKeys.code(configuredFreelookKey) != Keyboard.KEY_NONE) freelookKey = configuredFreelookKey;
            freelookHold = Boolean.parseBoolean(values.getProperty("freelookHold", "true"));
            freelookInvert = Boolean.parseBoolean(values.getProperty("freelookInvert", "false"));
            freelookSensitivity = number(values, "freelookSensitivity", 1.0F, 0.25F, 3.0F);
        } catch (Exception ignored) {
            accentColor = 0xFF38E7F2;
        }
    }

    public static void save() {
        if (configFile == null) return;
        Properties values = new Properties();
        values.setProperty("clientMenuEnabled", Boolean.toString(clientMenuEnabled));
        values.setProperty("menuKey", menuKey);
        values.setProperty("accentColor", String.format("#%06X", accentColor & 0xFFFFFF));
        values.setProperty("menuAnimation", Boolean.toString(menuAnimation));
        values.setProperty("musicHudEnabled", Boolean.toString(musicHudEnabled));
        values.setProperty("musicHudHideWhenInactive", Boolean.toString(musicHudHideWhenInactive));
        values.setProperty("musicHudHideWhenPaused", Boolean.toString(musicHudHideWhenPaused));
        values.setProperty("musicHudPreset", musicHudPreset);
        values.setProperty("musicHudAnchor", musicHudAnchor);
        values.setProperty("musicHudX", Integer.toString(musicHudX));
        values.setProperty("musicHudY", Integer.toString(musicHudY));
        values.setProperty("musicHudScale", Float.toString(musicHudScale));
        values.setProperty("musicHudWidth", Integer.toString(musicHudWidth));
        values.setProperty("musicHudOpacity", Float.toString(musicHudOpacity));
        values.setProperty("musicHudShowArtwork", Boolean.toString(musicHudShowArtwork));
        values.setProperty("musicHudShowAlbum", Boolean.toString(musicHudShowAlbum));
        values.setProperty("musicHudShowProgress", Boolean.toString(musicHudShowProgress));
        values.setProperty("musicHudShowTimes", Boolean.toString(musicHudShowTimes));
        values.setProperty("musicHudShowControls", Boolean.toString(musicHudShowControls));
        values.setProperty("lyricsHudEnabled", Boolean.toString(lyricsHudEnabled));
        values.setProperty("lyricsDisplayMode", lyricsDisplayMode);
        values.setProperty("lyricsHudScale", Float.toString(lyricsHudScale));
        values.setProperty("lyricsHudWidth", Integer.toString(lyricsHudWidth));
        values.setProperty("lyricsHudOpacity", Float.toString(lyricsHudOpacity));
        values.setProperty("lyricsPreviousLines", Integer.toString(lyricsPreviousLines));
        values.setProperty("lyricsUpcomingLines", Integer.toString(lyricsUpcomingLines));
        values.setProperty("lyricsOffsetMs", Integer.toString(lyricsOffsetMs));
        values.setProperty("lyricsColor", String.format("#%06X", lyricsColor & 0xFFFFFF));
        values.setProperty("lyricsHighlightColor", String.format("#%06X", lyricsHighlightColor & 0xFFFFFF));
        values.setProperty("badgeEnabled", Boolean.toString(badgeEnabled));
        values.setProperty("ownNametag", Boolean.toString(ownNametag));
        values.setProperty("freelookEnabled", Boolean.toString(freelookEnabled));
        values.setProperty("freelookKey", freelookKey);
        values.setProperty("freelookHold", Boolean.toString(freelookHold));
        values.setProperty("freelookInvert", Boolean.toString(freelookInvert));
        values.setProperty("freelookSensitivity", Float.toString(freelookSensitivity));
        File file = configFile;
        CONFIG_SAVER.execute(() -> {
            File parent = file.getParentFile();
            if (parent != null && !parent.isDirectory() && !parent.mkdirs()) return;
            try (FileOutputStream output = new FileOutputStream(file)) {
                values.store(output, "ICECORE client settings");
            } catch (Exception ignored) {
            }
        });
    }

    public static int menuKeyCode() {
        int code = IcecoreLegacyKeys.code(menuKey);
        return code == Keyboard.KEY_NONE ? Keyboard.KEY_RSHIFT : code;
    }

    public static int freelookKeyCode() {
        int code = IcecoreLegacyKeys.code(freelookKey);
        return code;
    }

    public static String keyName(String key) {
        if (IcecoreLegacyKeys.mouseLabel(key) != null) return IcecoreLegacyKeys.mouseLabel(key);
        switch (key) {
            case "LMENU": return "Left Alt";
            case "RMENU": case "RALT": return "Right Alt";
            case "LSHIFT": return "Left Shift";
            case "RSHIFT": return "Right Shift";
            case "LCONTROL": return "Left Ctrl";
            case "RCONTROL": return "Right Ctrl";
            case "LMETA": return "Left Win";
            case "RMETA": return "Right Win";
            case "GRAVE": return "`";
            case "CAPITAL": return "Caps Lock";
            case "RETURN": return "Enter";
            case "BACK": return "Backspace";
            case "NEXT": return "Page Down";
            case "PRIOR": return "Page Up";
            default:
                if (key.startsWith("NUMPAD")) return "Num " + key.substring(6);
                return key.length() <= 1 ? key : key.charAt(0) + key.substring(1).toLowerCase();
        }
    }

    private static String choice(String value, String[] choices, String fallback) {
        for (String item : choices) if (item.equals(value)) return value;
        return fallback;
    }

    private static float number(Properties values, String name, float fallback, float minimum, float maximum) {
        try {
            return Math.max(minimum, Math.min(maximum, Float.parseFloat(values.getProperty(name, Float.toString(fallback)))));
        } catch (NumberFormatException ignored) {
            return fallback;
        }
    }

    private static int integer(Properties values, String name, int fallback, int minimum, int maximum) {
        try {
            return Math.max(minimum, Math.min(maximum, Integer.parseInt(values.getProperty(name, Integer.toString(fallback)))));
        } catch (NumberFormatException ignored) {
            return fallback;
        }
    }

    private static int color(String value, int fallback) {
        try {
            return 0xFF000000 | Integer.parseInt(value.replace("#", ""), 16);
        } catch (NumberFormatException ignored) {
            return fallback;
        }
    }
}