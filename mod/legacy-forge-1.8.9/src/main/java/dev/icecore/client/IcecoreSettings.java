package dev.icecore.client;

import net.minecraft.client.Minecraft;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.util.Properties;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class IcecoreSettings {
    private static final ExecutorService CONFIG_SAVER = Executors.newSingleThreadExecutor(task -> {
        Thread thread = new Thread(task, "ICECORE config saver");
        thread.setDaemon(true);
        return thread;
    });
    public static boolean clientMenuEnabled = true;
    public static String menuKey = "RSHIFT";
    public static int accentColor = 0xFF385CFF;
    public static boolean menuAnimation = true;
    public static boolean handPositionsEnabled = true;
    public static float rightX;
    public static float rightY;
    public static float rightZ;
    public static float leftX;
    public static float leftY;
    public static float leftZ;
    public static boolean lyricsEnabled = true;
    public static String lyricsPath = "";
    public static float lyricsHeightOffset = 0.65F;
    public static float lyricsScale = 1.0F;

    private static File configFile() {
        String configuredPath = System.getProperty("icecore.config");
        if (configuredPath != null && !configuredPath.trim().isEmpty()) return new File(configuredPath);
        return new File(Minecraft.getMinecraft().mcDataDir, "config/icecore-client.properties");
    }

    public static void load() {
        Properties values = new Properties();
        File file = configFile();
        if (file.isFile()) {
            try (FileInputStream input = new FileInputStream(file)) {
                values.load(input);
            } catch (Exception ignored) {
                return;
            }
        }
        clientMenuEnabled = Boolean.parseBoolean(values.getProperty("clientMenuEnabled", "true"));
        String configuredKey = values.getProperty("menuKey", "RSHIFT").trim().toUpperCase();
        menuKey = dev.icecore.client.mods.IcecoreLegacyKeys.code(configuredKey) == 0 ? "RSHIFT" : configuredKey;
        accentColor = color(values.getProperty("accentColor", "#385CFF"), 0xFF385CFF);
        menuAnimation = Boolean.parseBoolean(values.getProperty("menuAnimation", "true"));
        handPositionsEnabled = Boolean.parseBoolean(values.getProperty("handPositionsEnabled", "true"));
        rightX = number(values, "rightX", 0.0F);
        rightY = number(values, "rightY", 0.0F);
        rightZ = number(values, "rightZ", 0.0F);
        leftX = number(values, "leftX", 0.0F);
        leftY = number(values, "leftY", 0.0F);
        leftZ = number(values, "leftZ", 0.0F);
        lyricsEnabled = Boolean.parseBoolean(values.getProperty("lyricsEnabled", "true"));
        lyricsPath = values.getProperty("lyricsPath", "");
        lyricsHeightOffset = boundedNumber(values, "lyricsHeightOffset", 0.65F, 0.0F, 3.0F);
        lyricsScale = boundedNumber(values, "lyricsScale", 1.0F, 0.5F, 2.0F);
    }

    public static void save() {
        Properties values = new Properties();
        values.setProperty("clientMenuEnabled", Boolean.toString(clientMenuEnabled));
        values.setProperty("menuKey", menuKey);
        values.setProperty("accentColor", String.format("#%06X", accentColor & 0xFFFFFF));
        values.setProperty("menuAnimation", Boolean.toString(menuAnimation));
        values.setProperty("handPositionsEnabled", Boolean.toString(handPositionsEnabled));
        values.setProperty("rightX", Float.toString(rightX));
        values.setProperty("rightY", Float.toString(rightY));
        values.setProperty("rightZ", Float.toString(rightZ));
        values.setProperty("leftX", Float.toString(leftX));
        values.setProperty("leftY", Float.toString(leftY));
        values.setProperty("leftZ", Float.toString(leftZ));
        values.setProperty("lyricsEnabled", Boolean.toString(lyricsEnabled));
        values.setProperty("lyricsPath", lyricsPath);
        values.setProperty("lyricsHeightOffset", Float.toString(lyricsHeightOffset));
        values.setProperty("lyricsScale", Float.toString(lyricsScale));
        File file = configFile();
        CONFIG_SAVER.execute(() -> {
            File parent = file.getParentFile();
            if (!parent.isDirectory() && !parent.mkdirs()) return;
            try (FileOutputStream output = new FileOutputStream(file)) {
                values.store(output, "ICECORE client settings");
            } catch (Exception ignored) {
            }
        });
    }

    private static float number(Properties values, String name, float fallback) {
        try {
            float value = Float.parseFloat(values.getProperty(name, Float.toString(fallback)));
            return Math.max(-1.0F, Math.min(1.0F, value));
        } catch (NumberFormatException ignored) {
            return fallback;
        }
    }

    private static float boundedNumber(Properties values, String name, float fallback, float minimum, float maximum) {
        try {
            float value = Float.parseFloat(values.getProperty(name, Float.toString(fallback)));
            return Math.max(minimum, Math.min(maximum, value));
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

    private IcecoreSettings() {
    }
}