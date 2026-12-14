package dev.icecore.client.media;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * The launcher's island, mirrored in the game: the launcher says when a message starts and ends, and the game plays the
 * same animation at the same moment (the sounds come from the launcher itself). Between messages nothing is shown.
 */
public final class IcecoreIsland {
    private static final long POLL_MS = 120L;
    /** A message the launcher never ended (it was closed) goes away by itself. */
    private static final long LONGEST = 60_000L;

    /** One message, with the launcher's timing. */
    public static final class Message {
        public final int id;
        public final long at;
        public final String kind, title, text, name, mood, icon;
        public final boolean thinking, calm;
        public final int light, deep;
        /** When the launcher ended it; 0 while it shows. */
        public volatile long endAt;

        Message(JsonObject json) {
            id = json.get("id").getAsInt();
            at = json.get("at").getAsLong();
            kind = string(json, "kind");
            title = string(json, "title");
            text = string(json, "text");
            name = string(json, "name");
            mood = string(json, "mood");
            icon = string(json, "icon");
            thinking = json.has("thinking") && json.get("thinking").getAsBoolean();
            calm = json.has("calm") && json.get("calm").getAsBoolean();
            light = color(string(json, "light"), 0xFF8BE4FF);
            deep = color(string(json, "deep"), 0xFF55B8F5);
        }

        /** When the words start to show: after the "thinking" dots, or a moment after it opens. */
        public long wordsAt() {
            if (thinking) return at + 60 + (calm ? 100 : 800) + 200 + (calm ? 0 : 240);
            if ("achievement".equals(kind)) return at + 80 + 900 + 160 + 240;
            return at + (calm ? 0 : 240);
        }

        /** When the words are replaced in (the pill grows to their size then). */
        public long rowAt() {
            if (thinking) return at + 60 + (calm ? 100 : 800) + 200;
            if ("achievement".equals(kind)) return at + 80 + 900 + 160;
            return at;
        }

        /** When the pill folds away and goes back up. */
        public long goneAt() {
            long end = endAt != 0L ? endAt : at + LONGEST;
            return end + (calm ? 0 : 260);
        }
    }

    /** Only versions that can draw the island take it over from the launcher (not 1.8.9 and older yet). */
    private static final boolean DRAWN = drawn();

    private static boolean drawn() {
        try {
            Class.forName("dev.icecore.client.modern.IcecoreIslandRenderer", false, IcecoreIsland.class.getClassLoader());
            return true;
        } catch (Throwable missing) {
            return false;
        }
    }

    private static volatile Message current;
    /** The launcher's colours and the island's name, also between messages. */
    public static volatile int light = 0xFF8BE4FF, deep = 0xFF55B8F5;
    public static volatile String name = "";
    /** When the island came over from the launcher (the game started asking); it drops in to say it is here. */
    private static volatile long arrivedAt;
    private static volatile long lastAnswer;
    private static volatile boolean polling;
    private static volatile long lastPoll;

    private IcecoreIsland() {
    }

    /** The message to draw now, or null when the island is hidden. */
    public static Message current() {
        Message message = current;
        if (message == null) return null;
        // Folded and gone up out of sight.
        if (System.currentTimeMillis() > message.goneAt() + 900L) return null;
        return message;
    }

    /** How long ago the island arrived from the launcher, while its arrival still shows; -1 otherwise. */
    public static long arrival() {
        long age = System.currentTimeMillis() - arrivedAt;
        return arrivedAt != 0L && age >= 0L && age < ARRIVAL_MS ? age : -1L;
    }

    /** Length of the arrival: a moment after the launcher lets go, it drops in, stays a little and goes up. */
    public static final long ARRIVAL_MS = 2900L;

    /** Asks the launcher what the island shows; called every frame while the island is on. */
    public static void tick() {
        if (!IcecoreGameLink.known() || !DRAWN || !dev.icecore.client.mods.IcecoreMods.ISLAND.active()) return;
        long now = System.currentTimeMillis();
        if (polling || now - lastPoll < POLL_MS) return;
        polling = true;
        lastPoll = now;
        Thread thread = new Thread(IcecoreIsland::poll, "ICECORE island");
        thread.setDaemon(true);
        thread.start();
    }

    private static void poll() {
        try {
            String[] link = IcecoreGameLink.endpoint();
            if (link[0].isEmpty()) return;
            HttpURLConnection connection = (HttpURLConnection) new URL(link[0] + "/api/island").openConnection();
            connection.setConnectTimeout(1000);
            connection.setReadTimeout(2000);
            connection.setRequestProperty("Authorization", "Bearer " + link[1]);
            if (connection.getResponseCode() != 200) {
                connection.disconnect();
                IcecoreGameLink.failed();
                return;
            }
            String body;
            try (InputStream input = connection.getInputStream(); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[4096];
                int count;
                while ((count = input.read(buffer)) != -1) {
                    if (output.size() + count > 64 * 1024) return;
                    output.write(buffer, 0, count);
                }
                body = new String(output.toByteArray(), "UTF-8");
            }
            connection.disconnect();
            long now = System.currentTimeMillis();
            if (now - lastAnswer > 6000L) arrivedAt = now;
            lastAnswer = now;
            JsonObject state = new JsonParser().parse(body).getAsJsonObject();
            JsonElement look = state.get("look");
            if (look != null && look.isJsonObject()) {
                light = color(string(look.getAsJsonObject(), "light"), light);
                deep = color(string(look.getAsJsonObject(), "deep"), deep);
                name = string(look.getAsJsonObject(), "name");
            }
            take(state);
        } catch (Throwable ignored) {
            // The launcher is closed or busy: the island just stays as it is, and looks for a launcher opened again.
            IcecoreGameLink.failed();
        } finally {
            polling = false;
        }
    }

    private static void take(JsonObject state) {
        JsonElement start = state.get("start");
        if (start == null || !start.isJsonObject()) return;
        JsonObject json = start.getAsJsonObject();
        int id = json.get("id").getAsInt();
        long at = json.get("at").getAsLong();
        Message message = current;
        if (message == null || message.id != id || message.at != at) {
            // Something from before the game was opened is not shown again.
            if (System.currentTimeMillis() - at > LONGEST) return;
            message = new Message(json);
        }
        JsonElement end = state.get("end");
        if (end != null && end.isJsonObject() && end.getAsJsonObject().get("id").getAsInt() == id) {
            long endAt = end.getAsJsonObject().get("at").getAsLong();
            // Ended long ago, before the game asked: nothing to show.
            if (message != current && System.currentTimeMillis() - endAt > 1000L) return;
            message.endAt = endAt;
        }
        current = message;
    }

    private static String string(JsonObject json, String key) {
        JsonElement value = json.get(key);
        return value == null || value.isJsonNull() ? "" : value.getAsString();
    }

    private static int color(String hex, int fallback) {
        if (hex.length() != 7 || hex.charAt(0) != '#') return fallback;
        try {
            return 0xFF000000 | Integer.parseInt(hex.substring(1), 16);
        } catch (NumberFormatException ignored) {
            return fallback;
        }
    }
}
