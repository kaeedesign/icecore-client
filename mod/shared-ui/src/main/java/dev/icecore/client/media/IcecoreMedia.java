package dev.icecore.client.media;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import dev.icecore.client.ui.IcecoreMenuTheme;

import javax.imageio.ImageIO;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Collections;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Now-playing state and synced lyrics shared by every loader, fed by the ICEMEDIA launcher bridge. */
public final class IcecoreMedia {
    private static final String BASE_URL = System.getProperty("icecore.bridge", "");
    private static final String TOKEN = System.getProperty("icecore.bridgeToken", "");
    private static final Pattern TIMESTAMP = Pattern.compile("\\[(\\d{1,2}):(\\d{2})(?:[.:](\\d{1,3}))?\\]");
    private static final long POLL_INTERVAL_MS = 1000L;

    private static volatile boolean connected;
    private static volatile boolean playing;
    private static volatile String track = "";
    private static volatile String artist = "";
    private static volatile String album = "";
    private static volatile String message = "Play a song on your PC.";
    private static volatile String lyricsMessage = "";
    private static volatile long durationMs;
    private static volatile List<Line> lines = Collections.emptyList();
    private static volatile boolean synced;
    private static volatile boolean polling;
    private static volatile long lastPollAt;
    private static volatile String lyricsKey = "";
    private static volatile String artworkSource = "";
    private static volatile String artworkKey = "";
    private static volatile BufferedImage pendingArtwork;
    private static volatile boolean artworkChanged;
    private static volatile int artworkColor = 0xFF8BE4FF;
    private static int artworkTexture;
    private static int oldArtwork;
    private static volatile long artworkAt;
    private static long basePositionMs;
    private static long baseClockMs;

    public static boolean available() {
        return !BASE_URL.isEmpty() && !TOKEN.isEmpty();
    }

    public static void tick() {
        // The island tells the launcher it lives in the game from the start, also in the menus.
        IcecoreIsland.tick();
        long now = System.currentTimeMillis();
        if (!available()) {
            log("no connection details from the launcher");
            return;
        }
        if (polling || now - lastPollAt < POLL_INTERVAL_MS) return;
        polling = true;
        lastPollAt = now;
        Thread thread = new Thread(IcecoreMedia::poll, "ICEMEDIA now playing");
        thread.setDaemon(true);
        thread.start();
    }

    private static int failures;
    private static String lastLog = "";

    /** Writes to the game log, skipping repeats so it isn't flooded every second. */
    private static void log(String text) {
        if (text.equals(lastLog)) return;
        lastLog = text;
        System.out.println("[ICEMEDIA] " + text);
    }

    private static void poll() {
        try {
            String path = artworkKey.isEmpty() ? "/api/spotify/status" : "/api/spotify/status?artworkKey=" + encode(artworkKey);
            JsonObject snapshot = new JsonParser().parse(request(path, "GET")).getAsJsonObject();
            boolean nowConnected = bool(snapshot, "connected");
            String nextTrack = string(snapshot, "track");
            String nextArtist = string(snapshot, "artist");
            log(nowConnected && !nextTrack.isEmpty() ? "playing: " + nextTrack + " - " + nextArtist : "nothing is playing on this PC");
            String nextKey = (nextTrack + "\u0000" + nextArtist).toLowerCase();
            long reported = number(snapshot, "progressMs");
            boolean nowPlaying = nowConnected && bool(snapshot, "playing");
            synchronized (IcecoreMedia.class) {
                long predicted = positionUnsynced();
                boolean sameTrack = nextKey.equals((track + "\u0000" + artist).toLowerCase());
                if (!sameTrack || nowPlaying != playing || Math.abs(predicted - reported) > 450L) {
                    basePositionMs = reported;
                    baseClockMs = System.currentTimeMillis();
                }
                connected = nowConnected;
                playing = nowPlaying;
                track = nextTrack;
                artist = nextArtist;
                album = string(snapshot, "album");
                durationMs = number(snapshot, "durationMs");
                message = string(snapshot, "message");
            }
            if (!bool(snapshot, "artworkUnchanged")) {
                String art = string(snapshot, "artworkDataUrl");
                if (!art.equals(artworkSource)) decodeArtwork(art);
                artworkKey = nowConnected && !art.isEmpty() ? nextTrack + "\u0000" + nextArtist : "";
            }
            if (!nowConnected || nextTrack.isEmpty()) {
                lines = Collections.emptyList();
                lyricsKey = "";
                lyricsMessage = "";
            } else if (!nextKey.equals(lyricsKey)) {
                lyricsKey = nextKey;
                fetchLyrics();
            }
            failures = 0;
        } catch (Throwable error) {
            log("now playing failed: " + error);
            // One slow or failed answer must not make the widget and lyrics flicker away.
            if (++failures >= 4) {
                connected = false;
                playing = false;
            }
            message = error.getMessage() == null ? "Media session unavailable." : error.getMessage();
        } finally {
            polling = false;
        }
    }

    public static void refreshLyrics() {
        lyricsKey = "";
        lastPollAt = 0L;
    }

    private static void fetchLyrics() {
        lines = Collections.emptyList();
        lyricsMessage = "Searching lyrics...";
        try {
            String query = "?track=" + encode(track) + "&artist=" + encode(artist) + "&album=" + encode(album) + "&durationMs=" + durationMs;
            JsonObject response = new JsonParser().parse(request("/api/lyrics" + query, "GET")).getAsJsonObject();
            if (!bool(response, "found")) {
                log("lyrics: " + string(response, "message"));
                lyricsMessage = response.has("message") ? string(response, "message") : "No lyrics for this song.";
                return;
            }
            boolean timed = bool(response, "synchronized");
            List<Line> parsed = parse(string(response, "lyrics"), timed);
            synced = timed;
            lines = parsed;
            log("lyrics: " + parsed.size() + " lines, " + (timed ? "timed" : "without timing, so they can't be shown"));
            lyricsMessage = parsed.isEmpty() ? "No lyrics for this song." : "";
        } catch (Exception error) {
            lyricsMessage = error.getMessage() == null ? "Lyrics lookup failed." : error.getMessage();
        }
    }

    private static List<Line> parse(String text, boolean timed) {
        List<Line> parsed = new ArrayList<Line>();
        for (String raw : text.split("\\r?\\n")) {
            Matcher matcher = TIMESTAMP.matcher(raw);
            List<Long> times = new ArrayList<Long>();
            int end = 0;
            while (matcher.find()) {
                String fraction = matcher.group(3);
                long millis = fraction == null ? 0L : Long.parseLong((fraction + "00").substring(0, 3));
                times.add((Long.parseLong(matcher.group(1)) * 60L + Long.parseLong(matcher.group(2))) * 1000L + millis);
                end = matcher.end();
            }
            String content = raw.substring(end).trim();
            if (content.isEmpty()) continue;
            if (!timed) parsed.add(new Line(-1L, content));
            else for (Long time : times) parsed.add(new Line(time, content));
        }
        if (timed) Collections.sort(parsed, (first, second) -> Long.compare(first.timeMs, second.timeMs));
        return Collections.unmodifiableList(parsed);
    }

    private static void decodeArtwork(String dataUrl) {
        artworkSource = dataUrl;
        BufferedImage scaled = null;
        int color = 0xFF8BE4FF;
        try {
            int comma = dataUrl.indexOf(',');
            if (comma > 0 && dataUrl.startsWith("data:image/")) {
                BufferedImage image = ImageIO.read(new ByteArrayInputStream(Base64.getDecoder().decode(dataUrl.substring(comma + 1))));
                if (image != null && image.getWidth() <= 2048 && image.getHeight() <= 2048) {
                    scaled = new BufferedImage(128, 128, BufferedImage.TYPE_INT_ARGB);
                    Graphics2D graphics = scaled.createGraphics();
                    graphics.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
                    graphics.drawImage(image, 0, 0, 128, 128, null);
                    graphics.dispose();
                    color = vibrantColor(scaled);
                    scaled = rounded(scaled, 14.0F);
                }
            }
        } catch (Exception ignored) {
            scaled = null;
        }
        artworkColor = color;
        pendingArtwork = scaled;
        artworkChanged = true;
    }

    /** The cover with softly rounded, smooth corners. */
    private static BufferedImage rounded(BufferedImage image, float radius) {
        int size = image.getWidth();
        BufferedImage out = new BufferedImage(size, image.getHeight(), BufferedImage.TYPE_INT_ARGB);
        Graphics2D graphics = out.createGraphics();
        graphics.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
        graphics.setColor(java.awt.Color.WHITE);
        graphics.fill(new java.awt.geom.RoundRectangle2D.Float(0, 0, size, image.getHeight(), radius * 2.0F, radius * 2.0F));
        graphics.setComposite(java.awt.AlphaComposite.SrcIn);
        graphics.drawImage(image, 0, 0, null);
        graphics.dispose();
        return out;
    }

    private static int vibrantColor(BufferedImage image) {
        double red = 0, green = 0, blue = 0, weight = 0;
        for (int y = 0; y < image.getHeight(); y += 4) {
            for (int x = 0; x < image.getWidth(); x += 4) {
                int pixel = image.getRGB(x, y);
                float[] hsb = java.awt.Color.RGBtoHSB((pixel >> 16) & 255, (pixel >> 8) & 255, pixel & 255, null);
                double w = 0.05 + hsb[1] * hsb[1] * hsb[2];
                red += ((pixel >> 16) & 255) * w;
                green += ((pixel >> 8) & 255) * w;
                blue += (pixel & 255) * w;
                weight += w;
            }
        }
        float[] hsb = java.awt.Color.RGBtoHSB((int) (red / weight), (int) (green / weight), (int) (blue / weight), null);
        return 0xFF000000 | java.awt.Color.HSBtoRGB(hsb[0], Math.min(0.75F, hsb[1] * 1.2F), Math.max(0.85F, hsb[2])) & 0xFFFFFF;
    }

    /** Must be called on the render thread; uploads freshly decoded artwork lazily. */
    public static int artworkTexture() {
        if (artworkChanged) {
            artworkChanged = false;
            // The old cover stays until the new one has faded in.
            IcecoreMenuTheme.deleteTexture(oldArtwork);
            oldArtwork = artworkTexture;
            artworkAt = System.currentTimeMillis();
            BufferedImage image = pendingArtwork;
            artworkTexture = image == null ? 0 : IcecoreMenuTheme.uploadImage(image);
        }
        return artworkTexture;
    }

    /** The cover of the song before; 0 when there was none. */
    public static int oldArtworkTexture() {
        return oldArtwork;
    }

    /** From 0, the old cover, to 1, the new one. */
    public static float artworkPart() {
        return artworkChanged ? 0.0F : IcecoreSongFade.soft((System.currentTimeMillis() - artworkAt) / 700.0F);
    }

    public static void command(final String action) {
        if (!"toggle".equals(action) && !"previous".equals(action) && !"next".equals(action)) return;
        Thread thread = new Thread(() -> {
            try {
                request("/api/spotify/" + action, "POST");
                lastPollAt = 0L;
            } catch (Exception error) {
                message = error.getMessage() == null ? "Playback control failed." : error.getMessage();
            }
        }, "ICEMEDIA playback control");
        thread.setDaemon(true);
        thread.start();
    }

    private static long positionUnsynced() {
        long position = basePositionMs + (playing ? System.currentTimeMillis() - baseClockMs : 0L);
        return durationMs > 0 ? Math.min(durationMs, Math.max(0L, position)) : Math.max(0L, position);
    }

    public static synchronized long positionMs() {
        return positionUnsynced();
    }

    public static int lineIndex(long timeMs) {
        List<Line> current = lines;
        if (current.isEmpty()) return -1;
        if (!synced) return 0;
        int low = 0;
        int high = current.size() - 1;
        int found = -1;
        while (low <= high) {
            int middle = (low + high) >>> 1;
            if (current.get(middle).timeMs <= timeMs) {
                found = middle;
                low = middle + 1;
            } else {
                high = middle - 1;
            }
        }
        return found;
    }

    public static float lineProgress(int index, long timeMs) {
        List<Line> current = lines;
        if (!synced || index < 0 || index >= current.size()) return 1.0F;
        long start = current.get(index).timeMs;
        long end = index + 1 < current.size() ? current.get(index + 1).timeMs : Math.max(start + 4000L, durationMs);
        return Math.max(0.0F, Math.min(1.0F, (timeMs - start) / (float) Math.max(1L, end - start)));
    }

    public static List<Line> lines() { return lines; }
    public static boolean synced() { return synced; }
    public static boolean connected() { return connected; }
    public static boolean playing() { return playing; }
    public static String track() { return track; }
    public static String artist() { return artist; }
    public static String album() { return album; }
    public static String message() { return message; }
    public static String lyricsMessage() { return lyricsMessage; }
    public static long durationMs() { return durationMs; }
    public static int artworkColor() { return artworkColor; }

    private static String request(String path, String method) throws IOException {
        if (!available()) throw new IOException("Launch the game from ICEMEDIA Launcher.");
        HttpURLConnection connection = (HttpURLConnection) new URL(BASE_URL + path).openConnection();
        connection.setRequestMethod(method);
        connection.setConnectTimeout(2000);
        connection.setReadTimeout(15000);
        connection.setRequestProperty("Authorization", "Bearer " + TOKEN);
        if ("POST".equals(method)) {
            connection.setDoOutput(true);
            try (OutputStream output = connection.getOutputStream()) {
                output.write(new byte[0]);
            }
        }
        int status = connection.getResponseCode();
        InputStream stream = status >= 400 ? connection.getErrorStream() : connection.getInputStream();
        String body = "";
        if (stream != null) {
            try (InputStream input = stream; ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[8192];
                int count;
                while ((count = input.read(buffer)) != -1) {
                    if (output.size() + count > 4 * 1024 * 1024) throw new IOException("Bridge response too large.");
                    output.write(buffer, 0, count);
                }
                body = new String(output.toByteArray(), "UTF-8");
            }
        }
        connection.disconnect();
        if (status != 200 && status != 202) {
            try {
                JsonObject error = new JsonParser().parse(body).getAsJsonObject();
                if (error.has("error")) throw new IOException(error.get("error").getAsString());
            } catch (IllegalStateException | com.google.gson.JsonParseException ignored) {
            }
            throw new IOException("Launcher bridge request failed (HTTP " + status + ").");
        }
        return body;
    }

    private static String encode(String value) throws IOException {
        return URLEncoder.encode(value == null ? "" : value, "UTF-8");
    }

    private static String string(JsonObject object, String key) {
        return object.has(key) && !object.get(key).isJsonNull() ? object.get(key).getAsString() : "";
    }

    private static boolean bool(JsonObject object, String key) {
        return object.has(key) && !object.get(key).isJsonNull() && object.get(key).getAsBoolean();
    }

    private static long number(JsonObject object, String key) {
        try {
            return object.has(key) && !object.get(key).isJsonNull() ? object.get(key).getAsLong() : 0L;
        } catch (RuntimeException ignored) {
            return 0L;
        }
    }

    public static final class Line {
        public final long timeMs;
        public final String text;

        Line(long timeMs, String text) {
            this.timeMs = timeMs;
            this.text = text;
        }
    }

    private IcecoreMedia() {
    }
}
