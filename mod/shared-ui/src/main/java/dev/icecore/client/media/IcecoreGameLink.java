package dev.icecore.client.media;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;

/**
 * Where the launcher is now. The launcher keeps one small server for the whole time it runs and writes its address
 * into a file; a launcher opened again while the game runs writes a new one, and the game finds it there. Games started
 * by an older launcher only know the address they were started with.
 */
public final class IcecoreGameLink {
    private static final String FILE = System.getProperty("icecore.link", "");
    private static final String BRIDGE_URL = System.getProperty("icecore.bridge", "");
    private static final String BRIDGE_TOKEN = System.getProperty("icecore.bridgeToken", "");
    private static volatile String url = "";
    private static volatile String token = "";
    private static volatile long modified = -1L;
    private static volatile long readAt;

    private IcecoreGameLink() {
    }

    /** True when there is any way to reach a launcher. */
    public static boolean known() {
        return !FILE.isEmpty() || !BRIDGE_URL.isEmpty() && !BRIDGE_TOKEN.isEmpty();
    }

    /** The launcher's address and token: {url, token}; empty strings when there is none. Reads a file: not on the render thread. */
    public static String[] endpoint() {
        refresh();
        if (!url.isEmpty() && !token.isEmpty()) return new String[] {url, token};
        return new String[] {BRIDGE_URL, BRIDGE_TOKEN};
    }

    /** The launcher did not answer: look at the file again next time. */
    public static void failed() {
        readAt = 0L;
    }

    private static void refresh() {
        if (FILE.isEmpty()) return;
        long now = System.currentTimeMillis();
        if (now - readAt < 1000L) return;
        readAt = now;
        try {
            File file = new File(FILE);
            long changed = file.lastModified();
            if (changed == 0L) {
                url = token = "";
                return;
            }
            if (changed == modified) return;
            JsonObject json = new JsonParser().parse(new String(Files.readAllBytes(file.toPath()), StandardCharsets.UTF_8)).getAsJsonObject();
            url = json.has("url") ? json.get("url").getAsString() : "";
            token = json.has("token") ? json.get("token").getAsString() : "";
            modified = changed;
        } catch (Throwable ignored) {
            // Half written or gone: tried again in a second.
        }
    }
}
