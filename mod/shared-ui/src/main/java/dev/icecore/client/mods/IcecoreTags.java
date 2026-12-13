package dev.icecore.client.mods;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;

/** Group tags, and who else plays with ICECORE. The launcher asks the Community server; the game only talks to the launcher. */
public final class IcecoreTags {
    private static final String BASE_URL = System.getProperty("icecore.bridge", "");
    private static final String TOKEN = System.getProperty("icecore.bridgeToken", "");
    private static final long REFRESH_MS = 60000L;
    private static final long NEW_PLAYER_MS = 3000L;

    private static volatile Map<UUID, String> tags = new HashMap<UUID, String>();
    /** Players with ICECORE in the game right now; true with IceCore+. */
    private static volatile Map<UUID, Boolean> badges = new HashMap<UUID, Boolean>();
    /** Whole years of IceCore + without a break, 0 to 6; the plus has another colour for each. */
    private static volatile Map<UUID, Integer> years = new HashMap<UUID, Integer>();
    /** Minecraft colour codes of the plus: green in the first year, then blue, red, yellow, orange, pink and purple. */
    private static final String PLUS_CODES = "a9ce6d5";
    private static final int[] PLUS_RGB = {0x55FF55, 0x5555FF, 0xFF5555, 0xFFFF55, 0xFFAA00, 0xFF55FF, 0xAA00AA};
    private static final Set<UUID> SEEN = new LinkedHashSet<UUID>();
    private static boolean newPlayers;
    private static long lastRequest;
    private static volatile boolean busy;

    /** "[ESSA] " or null; null too when Group Tags is turned off. Cheap: called for every name while the tab list is open. */
    public static String of(UUID id) {
        seen(id);
        return id == null || !IcecoreMods.GROUP_TAGS.enabled ? null : tags.get(id);
    }

    /** Asks about a player. Bots of servers (no version 4 id) are left out. */
    public static void seen(UUID id) {
        if (id == null || TOKEN.isEmpty() || id.version() != 4) return;
        synchronized (SEEN) {
            if (SEEN.size() < 300 && SEEN.add(id)) newPlayers = true;
        }
        request();
    }

    /** True when the player is in the game with ICECORE too. */
    public static boolean icecore(UUID id) {
        return id != null && badges.containsKey(id);
    }

    public static boolean plus(UUID id) {
        return id != null && Boolean.TRUE.equals(badges.get(id));
    }

    private static int level(UUID id) {
        Integer value = id == null ? null : years.get(id);
        return value == null ? 0 : Math.max(0, Math.min(6, value));
    }

    /** Whole years of IceCore + without a break, 0 to 6. */
    public static int years(UUID id) {
        return level(id);
    }

    /** The colour code of the player's plus, for "§" text. */
    public static char plusCode(UUID id) {
        return PLUS_CODES.charAt(level(id));
    }

    /** The same colour as 0xRRGGBB. */
    public static int plusRgb(UUID id) {
        return PLUS_RGB[level(id)];
    }

    /** Who wrote a chat line: the last known player named before ":", ">" or an arrow. Null for other lines. */
    public static UUID sender(String line, Function<String, UUID> players) {
        if (line == null) return null;
        line = line.replaceAll("\u00a7.", "");
        int separators = 0;
        for (int end = 1; end < line.length() && end < 80 && separators < 4; end++) {
            if (":>\u00bb\u203a\u27a4\u279c\u2192".indexOf(line.charAt(end)) < 0) continue;
            separators++;
            String[] words = line.substring(0, end).split("[^A-Za-z0-9_]+");
            for (int i = words.length - 1; i >= 0; i--) {
                UUID id = words[i].length() < 2 ? null : players.apply(words[i]);
                if (id != null) return id;
            }
        }
        return null;
    }

    private static void request() {
        if (busy) return;
        long now = System.currentTimeMillis();
        StringBuilder body = new StringBuilder();
        synchronized (SEEN) {
            if (now - lastRequest < (newPlayers ? NEW_PLAYER_MS : REFRESH_MS)) return;
            for (UUID id : SEEN) body.append(id.toString().replace("-", "")).append('\n');
            // Players who left are forgotten; those still listed come back on the next frame.
            if (!newPlayers) SEEN.clear();
            newPlayers = false;
            lastRequest = now;
        }
        busy = true;
        final String players = body.toString();
        Thread thread = new Thread(() -> {
            try {
                fetch(players);
            } catch (Exception ignored) {
                // Without the launcher or the server there are simply no tags.
            } finally {
                busy = false;
            }
        }, "ICECORE group tags");
        thread.setDaemon(true);
        thread.start();
    }

    private static void fetch(String players) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(BASE_URL + "/api/community/tags").openConnection();
        try {
            connection.setRequestMethod("POST");
            connection.setConnectTimeout(2000);
            connection.setReadTimeout(20000);
            connection.setRequestProperty("Authorization", "Bearer " + TOKEN);
            connection.setRequestProperty("Content-Type", "text/plain");
            connection.setDoOutput(true);
            try (OutputStream output = connection.getOutputStream()) {
                output.write(players.getBytes("UTF-8"));
            }
            if (connection.getResponseCode() != 200) throw new java.io.IOException("HTTP " + connection.getResponseCode());
            Map<UUID, String> result = new HashMap<UUID, String>();
            Map<UUID, Boolean> playing = new HashMap<UUID, Boolean>();
            Map<UUID, Integer> levels = new HashMap<UUID, Integer>();
            try (BufferedReader reader = new BufferedReader(new InputStreamReader(connection.getInputStream(), "UTF-8"))) {
                for (String line = reader.readLine(); line != null; line = reader.readLine()) {
                    String[] parts = line.trim().toLowerCase(Locale.ROOT).split("=");
                    if (parts.length != 2 || !parts[0].matches("[0-9a-f]{32}") || !parts[1].matches("[a-z0-9]{2,4}|[*+]|[+][0-6]")) continue;
                    UUID id = new UUID(Long.parseUnsignedLong(parts[0].substring(0, 16), 16), Long.parseUnsignedLong(parts[0].substring(16), 16));
                    if (parts[1].startsWith("+") && parts[1].length() == 2) levels.put(id, parts[1].charAt(1) - '0');
                    else if (parts[1].length() == 1) playing.put(id, parts[1].equals("+"));
                    else result.put(id, "[" + parts[1].toUpperCase(Locale.ROOT) + "] ");
                }
            }
            tags = result;
            badges = playing;
            years = levels;
        } finally {
            connection.disconnect();
        }
    }

    private IcecoreTags() {
    }
}
