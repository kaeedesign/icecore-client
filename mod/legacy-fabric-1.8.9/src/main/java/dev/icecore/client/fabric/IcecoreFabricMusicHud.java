package dev.icecore.client.fabric;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.util.Identifier;
import net.minecraft.client.util.Window;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.lang.reflect.Constructor;
import java.lang.reflect.Method;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.lwjgl.opengl.GL11;

public final class IcecoreFabricMusicHud extends Screen {
    private static final Pattern TIMESTAMP = Pattern.compile("\\[(\\d{1,2}):(\\d{2})(?:\\.(\\d{1,3}))?\\]");
    private static final IcecoreFabricMusicHud DRAWER = new IcecoreFabricMusicHud();
    private static volatile boolean connected;
    private static volatile boolean playing;
    private static volatile boolean refreshing;
    private static volatile String track = "";
    private static volatile String artist = "";
    private static volatile String album = "";
    private static volatile String artworkDataUrl = "";
    private static volatile String statusMessage = "Open Spotify to auto-detect playback.";
    private static volatile String lyricsMessage = "Lyrics are off.";
    private static volatile List<LyricLine> lyricLines = new ArrayList<LyricLine>();
    private static volatile long progressMs;
    private static volatile long durationMs;
    private static volatile long lastRefreshAt;
    private static volatile String lyricsTrackKey = "";
    private static int controlLeft;
    private static int controlTop;
    private static int controlWidth;

    public static void pollStatus() {
        long now = System.currentTimeMillis();
        if (refreshing || now - lastRefreshAt < 2000L) return;
        refreshing = true;
        lastRefreshAt = now;
        new Thread(() -> {
            try {
                JsonObject snapshot = new JsonParser().parse(IcecoreFabricSpotify.status()).getAsJsonObject();
                String previousKey = track.toLowerCase() + "\u0000" + artist.toLowerCase();
                boolean wasConnected = connected;
                connected = snapshot.has("connected") && snapshot.get("connected").getAsBoolean();
                playing = connected && snapshot.has("playing") && snapshot.get("playing").getAsBoolean();
                track = stringValue(snapshot, "track");
                artist = stringValue(snapshot, "artist");
                album = stringValue(snapshot, "album");
                artworkDataUrl = stringValue(snapshot, "artworkDataUrl");
                statusMessage = stringValue(snapshot, "message");
                progressMs = longValue(snapshot, "progressMs");
                durationMs = longValue(snapshot, "durationMs");
                if (!connected) {
                    lyricsTrackKey = "";
                    lyricLines = new ArrayList<LyricLine>();
                    lyricsMessage = "No current Spotify track.";
                } else {
                    String currentKey = track.toLowerCase() + "\u0000" + artist.toLowerCase();
                    if (!wasConnected || !currentKey.equals(previousKey) || !currentKey.equals(lyricsTrackKey)) fetchLyrics(currentKey);
                }
            } catch (Exception error) {
                connected = false;
                statusMessage = error.getMessage() == null ? "Spotify media session is unavailable." : error.getMessage();
                lyricLines = new ArrayList<LyricLine>();
                lyricsMessage = "Lyrics are unavailable.";
            } finally {
                refreshing = false;
            }
        }, "ICECORE music status").start();
    }

    private static void fetchLyrics(String trackKey) {
        if (!IcecoreFabricClient.lyricsHudEnabled || track.isEmpty() || artist.isEmpty()) {
            lyricsTrackKey = trackKey;
            lyricLines = new ArrayList<LyricLine>();
            lyricsMessage = "Lyrics are off.";
            return;
        }
        lyricsTrackKey = trackKey;
        final String requestedTrack = track;
        final String requestedArtist = artist;
        final String requestedAlbum = album;
        final long requestedDuration = durationMs;
        new Thread(() -> {
            try {
                JsonObject response = new JsonParser().parse(IcecoreFabricSpotify.lyrics(requestedTrack, requestedArtist, requestedAlbum, requestedDuration)).getAsJsonObject();
                if (!response.has("found") || !response.get("found").getAsBoolean()) {
                    lyricLines = new ArrayList<LyricLine>();
                    lyricsMessage = response.has("message") ? response.get("message").getAsString() : "No lyrics are available for this track.";
                    return;
                }
                boolean synchronizedLyrics = response.has("synchronized") && response.get("synchronized").getAsBoolean();
                lyricLines = parseLyrics(response.has("lyrics") ? response.get("lyrics").getAsString() : "", synchronizedLyrics);
                lyricsMessage = synchronizedLyrics ? "Synchronized lyrics · LRCLIB" : "Unsynchronized lyrics · LRCLIB";
            } catch (Exception error) {
                lyricLines = new ArrayList<LyricLine>();
                lyricsMessage = error.getMessage() == null ? "Lyrics lookup failed." : error.getMessage();
            }
        }, "ICECORE track lyrics").start();
    }

    private static List<LyricLine> parseLyrics(String text, boolean synchronizedLyrics) {
        List<LyricLine> parsed = new ArrayList<LyricLine>();
        for (String line : text.split("\\r?\\n")) {
            Matcher matcher = TIMESTAMP.matcher(line);
            List<Long> timestamps = new ArrayList<Long>();
            int lastEnd = 0;
            while (matcher.find()) {
                int minutes = Integer.parseInt(matcher.group(1));
                int seconds = Integer.parseInt(matcher.group(2));
                String fraction = matcher.group(3);
                int millis = fraction == null ? 0 : Integer.parseInt((fraction + "00").substring(0, 3));
                timestamps.add((minutes * 60L + seconds) * 1000L + millis);
                lastEnd = matcher.end();
            }
            String content = line.substring(lastEnd).trim();
            if (content.isEmpty()) continue;
            if (synchronizedLyrics) {
                for (Long timestamp : timestamps) parsed.add(new LyricLine(timestamp, content));
            } else {
                parsed.add(new LyricLine(-1L, content));
            }
        }
        return parsed;
    }

    public static void renderHud() {
        MinecraftClient client = MinecraftClient.getInstance();
        if (!IcecoreFabricClient.musicHudEnabled || client.player == null || client.currentScreen != null) return;
        pollStatus();
        if (!connected && IcecoreFabricClient.musicHudHideWhenInactive) return;
        if (connected && !playing && IcecoreFabricClient.musicHudHideWhenPaused) return;
        Window resolution = new Window(client);
        DRAWER.width = (int) resolution.getScaledWidth();
        DRAWER.height = (int) resolution.getScaledHeight();
        DRAWER.textRenderer = client.textRenderer;
        DRAWER.client = client;
        DRAWER.drawMusicHud(false);
    }

    public static void refreshLyrics() {
        if (!connected) return;
        String key = track.toLowerCase() + "\u0000" + artist.toLowerCase();
        lyricsTrackKey = "";
        fetchLyrics(key);
    }

    public static int[] editorBounds(int screenWidth, int screenHeight) {
        DRAWER.width = screenWidth;
        DRAWER.height = screenHeight;
        int scale = Math.max(50, Math.min(200, Math.round(IcecoreFabricClient.musicHudScale * 100.0F)));
        String preset = IcecoreFabricClient.musicHudPreset;
        boolean minimal = "MINIMAL".equals(preset);
        boolean compact = "COMPACT".equals(preset);
        int baseWidth = minimal ? Math.min(240, IcecoreFabricClient.musicHudWidth) : compact ? Math.min(250, IcecoreFabricClient.musicHudWidth) : IcecoreFabricClient.musicHudWidth;
        int artwork = !minimal && !compact && IcecoreFabricClient.musicHudShowArtwork ? 42 * scale / 100 : 0;
        int baseHeight = Math.max(48, artwork + 16)
            + (!minimal && !compact && IcecoreFabricClient.musicHudShowAlbum ? 10 : 0)
            + (!minimal && IcecoreFabricClient.musicHudShowProgress ? 10 : 0)
            + (!minimal && !compact && IcecoreFabricClient.musicHudShowControls ? 14 : 0);
        boolean attachedLyrics = IcecoreFabricClient.lyricsHudEnabled && ("LYRICS".equals(preset)
            || "ATTACHED".equals(IcecoreFabricClient.lyricsDisplayMode) || "CUSTOM".equals(IcecoreFabricClient.lyricsDisplayMode));
        if (attachedLyrics) baseHeight += Math.max(1, IcecoreFabricClient.lyricsPreviousLines + IcecoreFabricClient.lyricsUpcomingLines + 1)
            * Math.max(10, Math.round(12 * IcecoreFabricClient.lyricsHudScale));
        int scaledWidth = baseWidth * scale / 100;
        int scaledHeight = baseHeight * scale / 100;
        return new int[] {DRAWER.anchorX(scaledWidth), DRAWER.anchorY(scaledHeight), scaledWidth, scaledHeight};
    }

    public static void renderEditorPreview(int screenWidth, int screenHeight) {
        MinecraftClient client = MinecraftClient.getInstance();
        DRAWER.width = screenWidth;
        DRAWER.height = screenHeight;
        DRAWER.textRenderer = client.textRenderer;
        DRAWER.client = client;
        DRAWER.drawMusicHud(true);
    }

    private void drawMusicHud(boolean preview) {
        String preset = IcecoreFabricClient.musicHudPreset;
        boolean minimal = "MINIMAL".equals(preset);
        boolean compact = "COMPACT".equals(preset);
        boolean lyricsFocus = "LYRICS".equals(preset);
        boolean custom = "CUSTOM".equals(preset);
        int scale = Math.max(50, Math.min(200, Math.round(IcecoreFabricClient.musicHudScale * 100.0F)));
        int hudWidth = minimal ? Math.min(240, IcecoreFabricClient.musicHudWidth) : compact ? Math.min(250, IcecoreFabricClient.musicHudWidth) : IcecoreFabricClient.musicHudWidth;
        boolean showArtwork = !minimal && !compact && IcecoreFabricClient.musicHudShowArtwork;
        int artworkSize = showArtwork ? 42 * scale / 100 : 0;
        boolean showAlbum = !minimal && !compact && IcecoreFabricClient.musicHudShowAlbum;
        boolean showProgress = !minimal && IcecoreFabricClient.musicHudShowProgress;
        boolean showTimes = !minimal && !compact && IcecoreFabricClient.musicHudShowTimes;
        boolean showControls = !minimal && !compact && IcecoreFabricClient.musicHudShowControls;
        boolean showAttachedLyrics = IcecoreFabricClient.lyricsHudEnabled && (lyricsFocus || "ATTACHED".equals(IcecoreFabricClient.lyricsDisplayMode) || "CUSTOM".equals(IcecoreFabricClient.lyricsDisplayMode));
        int height = Math.max(48, artworkSize + 16) + (showAlbum ? 10 : 0) + (showProgress ? 10 : 0) + (showControls ? 14 : 0);
        if (showAttachedLyrics) height += Math.max(1, IcecoreFabricClient.lyricsPreviousLines + IcecoreFabricClient.lyricsUpcomingLines + 1) * Math.max(10, Math.round(12 * IcecoreFabricClient.lyricsHudScale));
        int scaledWidth = hudWidth * scale / 100;
        int scaledHeight = height * scale / 100;
        int left = anchorX(scaledWidth);
        int top = anchorY(scaledHeight);
        int opacity = (int) (IcecoreFabricClient.musicHudOpacity * 220.0F);
        fill(left, top, left + scaledWidth, top + scaledHeight, (opacity << 24) | 0x0011171D);
        fill(left, top, left + scaledWidth, top + 2, (Math.min(255, opacity + 25) << 24) | (IcecoreFabricClient.accentColor & 0x00FFFFFF));
        int contentX = left + 10;
        if (artworkSize > 0) drawArtwork(contentX, top + 8, artworkSize);
        int textX = contentX + (artworkSize > 0 ? artworkSize + 8 : 0);
        int contentWidth = scaledWidth - (textX - left) - 10;
        drawWithShadow(textRenderer, trim(connected ? track : preview ? "Spotify HUD preview" : statusMessage, contentWidth), textX, top + 10, 0xFFFFFFFF);
        drawWithShadow(textRenderer, trim(connected ? artist : preview ? "Drag to reposition" : "Spotify not detected", contentWidth), textX, top + 24, 0xFFB7C4CE);
        int rowY = top + scaledHeight - (showControls ? 20 : 7);
        if (showAlbum && !album.isEmpty()) drawWithShadow(textRenderer, trim(album, contentWidth), textX, top + 38, 0xFF83939E);
        if (showProgress && connected && durationMs > 0) {
            int barY = rowY - (showControls ? 7 : 0);
            fill(textX, barY, left + scaledWidth - 10, barY + 3, 0xFF3B4650);
            int barWidth = scaledWidth - 20;
            int played = (int) (barWidth * Math.max(0L, Math.min(durationMs, progressMs)) / durationMs);
            if (played > 0) fill(textX, barY, textX + played, barY + 3, IcecoreFabricClient.accentColor);
            if (showTimes) {
                drawWithShadow(textRenderer, formatTime(progressMs), textX, barY + 4, 0xFFA8B5BE);
                String total = formatTime(durationMs);
                drawWithShadow(textRenderer, total, left + scaledWidth - 10 - textRenderer.getStringWidth(total), barY + 4, 0xFFA8B5BE);
            }
        }
        if (showControls && connected) {
            controlLeft = textX;
            controlTop = rowY - 2;
            controlWidth = 28;
            drawControl("<", 0);
            drawControl(playing ? "||" : ">", 1);
            drawControl(">", 2);
        } else {
            controlWidth = 0;
        }
        if (showAttachedLyrics) {
            drawAttachedLyrics(textX, top + scaledHeight - (IcecoreFabricClient.lyricsPreviousLines + IcecoreFabricClient.lyricsUpcomingLines + 1) * Math.max(10, Math.round(12 * IcecoreFabricClient.lyricsHudScale)), Math.min(contentWidth, IcecoreFabricClient.lyricsHudWidth), lyricsFocus || custom);
        } else if (IcecoreFabricClient.lyricsHudEnabled && ("SUBTITLE".equals(IcecoreFabricClient.lyricsDisplayMode) || "MINIMAL".equals(IcecoreFabricClient.lyricsDisplayMode))) {
            drawSubtitleLyrics();
        }
    }

    private void drawAttachedLyrics(int x, int y, int availableWidth, boolean focused) {
        int current = currentLyricIndex();
        if (current < 0) {
            drawWithShadow(textRenderer, lyricsMessage, x, y, 0xFF9BAAB5);
            return;
        }
        int previous = focused ? IcecoreFabricClient.lyricsPreviousLines : 0;
        int upcoming = focused ? IcecoreFabricClient.lyricsUpcomingLines : 0;
        float scale = Math.max(0.5F, Math.min(2.0F, IcecoreFabricClient.lyricsHudScale));
        GL11.glPushMatrix();
        GL11.glTranslatef(x, y, 0.0F);
        GL11.glScalef(scale, scale, 1.0F);
        int drawY = 0;
        for (int index = Math.max(0, current - previous); index <= Math.min(lyricLines.size() - 1, current + upcoming); index++) {
            int color = withOpacity(index == current ? IcecoreFabricClient.lyricsHighlightColor : IcecoreFabricClient.lyricsColor, IcecoreFabricClient.lyricsHudOpacity);
            drawWithShadow(textRenderer, trim(lyricLines.get(index).text, (int) (availableWidth / scale)), 0, drawY, color);
            drawY += 12;
        }
        GL11.glPopMatrix();
    }

    private void drawSubtitleLyrics() {
        int current = currentLyricIndex();
        if (current < 0) return;
        String line = trim(lyricLines.get(current).text, Math.min(IcecoreFabricClient.lyricsHudWidth, width - 32));
        int x = (width - textRenderer.getStringWidth(line)) / 2;
        int y = height - 58;
        int opacity = (int) (IcecoreFabricClient.lyricsHudOpacity * 200.0F);
        float scale = Math.max(0.5F, Math.min(2.0F, IcecoreFabricClient.lyricsHudScale));
        GL11.glPushMatrix();
        GL11.glTranslatef(width / 2.0F, y, 0.0F);
        GL11.glScalef(scale, scale, 1.0F);
        int scaledWidth = textRenderer.getStringWidth(line);
        fill(-scaledWidth / 2 - 10, -5, scaledWidth / 2 + 10, 15, (opacity << 24) | 0x0011171D);
        drawWithShadow(textRenderer, line, -scaledWidth / 2, 0, withOpacity(IcecoreFabricClient.lyricsHighlightColor, IcecoreFabricClient.lyricsHudOpacity));
        GL11.glPopMatrix();
    }

    private int withOpacity(int color, float opacity) {
        int alpha = Math.max(0, Math.min(255, Math.round((color >>> 24) * opacity)));
        return (color & 0x00FFFFFF) | (alpha << 24);
    }

    private int currentLyricIndex() {
        if (lyricLines.isEmpty()) return -1;
        if (lyricLines.get(0).timeMs < 0) return 0;
        long time = Math.max(0L, progressMs + IcecoreFabricClient.lyricsOffsetMs);
        int current = -1;
        for (int index = 0; index < lyricLines.size(); index++) {
            if (lyricLines.get(index).timeMs > time) break;
            current = index;
        }
        return current;
    }

    private void drawArtwork(int x, int y, int size) {
        fill(x, y, x + size, y + size, 0xFF25323D);
        if (artworkDataUrl.isEmpty()) {
            drawCenteredString(textRenderer, "SP", x + size / 2, y + size / 2 - 4, IcecoreFabricClient.accentColor);
            return;
        }
        if (!artworkDataUrl.equals(loadedArtworkDataUrl)) loadArtworkTexture();
        if (artworkTexture == null) {
            drawCenteredString(textRenderer, "SP", x + size / 2, y + size / 2 - 4, IcecoreFabricClient.accentColor);
            return;
        }
        client.getTextureManager().bindTexture(artworkTexture);
        drawTexture(x, y, 0.0F, 0.0F, size, size, (float) size, (float) size);
    }

    private void drawControl(String label, int index) {
        int x = controlLeft + index * (controlWidth + 4);
        fill(x, controlTop, x + controlWidth, controlTop + 12, 0xCC303A43);
        drawCenteredString(textRenderer, label, x + controlWidth / 2, controlTop + 2, 0xFFDCE7ED);
    }

    public static boolean handleMouseClick(int mouseX, int mouseY) {
        if (controlWidth == 0 || mouseY < controlTop || mouseY > controlTop + 12 || mouseX < controlLeft) return false;
        int stride = controlWidth + 4;
        int index = (mouseX - controlLeft) / stride;
        if (index < 0 || index > 2 || (mouseX - controlLeft) % stride >= controlWidth) return false;
        final String command = index == 0 ? "previous" : index == 1 ? "toggle" : "next";
        new Thread(() -> {
            try {
                IcecoreFabricSpotify.command(command);
                lastRefreshAt = 0L;
                pollStatus();
            } catch (Exception error) {
                statusMessage = error.getMessage() == null ? "Spotify playback control failed." : error.getMessage();
            }
        }, "ICECORE HUD playback control").start();
        return true;
    }

    private static String loadedArtworkDataUrl = "";
    private static Identifier artworkTexture;

    private void loadArtworkTexture() {
        loadedArtworkDataUrl = artworkDataUrl;
        artworkTexture = null;
        try {
            int comma = artworkDataUrl.indexOf(',');
            if (comma < 0 || !artworkDataUrl.startsWith("data:image/")) return;
            byte[] bytes = Base64.getDecoder().decode(artworkDataUrl.substring(comma + 1));
            BufferedImage image = ImageIO.read(new ByteArrayInputStream(bytes));
            if (image == null || image.getWidth() > 1024 || image.getHeight() > 1024) return;
            Object manager = client.getTextureManager();
            String[] classNames = {"net.minecraft.client.texture.DynamicTexture", "net.minecraft.client.renderer.texture.DynamicTexture"};
            for (String className : classNames) {
                try {
                    Class<?> textureClass = Class.forName(className);
                    Constructor<?> constructor = textureClass.getConstructor(BufferedImage.class);
                    Object texture = constructor.newInstance(image);
                    for (Method method : manager.getClass().getMethods()) {
                        Class<?>[] parameters = method.getParameterTypes();
                        if (parameters.length == 2 && parameters[0] == String.class && parameters[1].isInstance(texture)
                                && (method.getName().contains("DynamicTexture") || method.getName().contains("dynamicTexture"))) {
                            Object location = method.invoke(manager, "icecore_spotify_art", texture);
                            if (location instanceof Identifier) artworkTexture = (Identifier) location;
                            if (artworkTexture != null) return;
                        }
                    }
                } catch (ClassNotFoundException ignored) {
                }
            }
        } catch (Exception ignored) {
            artworkTexture = null;
        }
    }

    private int anchorX(int hudWidth) {
        String anchor = IcecoreFabricClient.musicHudAnchor;
        if (anchor.endsWith("RIGHT")) return width - hudWidth - IcecoreFabricClient.musicHudX;
        if (anchor.endsWith("CENTER")) return (width - hudWidth) / 2 + IcecoreFabricClient.musicHudX;
        return IcecoreFabricClient.musicHudX;
    }

    private int anchorY(int hudHeight) {
        String anchor = IcecoreFabricClient.musicHudAnchor;
        if (anchor.startsWith("BOTTOM")) return height - hudHeight - IcecoreFabricClient.musicHudY;
        if (anchor.startsWith("CENTER")) return (height - hudHeight) / 2 + IcecoreFabricClient.musicHudY;
        return IcecoreFabricClient.musicHudY;
    }

    private String trim(String value, int maxWidth) {
        return textRenderer.trimToWidth(value == null ? "" : value, Math.max(20, maxWidth));
    }

    private static String stringValue(JsonObject object, String key) {
        return object.has(key) && !object.get(key).isJsonNull() ? object.get(key).getAsString() : "";
    }

    private static long longValue(JsonObject object, String key) {
        try { return object.has(key) ? object.get(key).getAsLong() : 0L; }
        catch (Exception ignored) { return 0L; }
    }

    private static String formatTime(long milliseconds) {
        long totalSeconds = Math.max(0L, milliseconds / 1000L);
        return String.format("%d:%02d", totalSeconds / 60L, totalSeconds % 60L);
    }

    private static final class LyricLine {
        private final long timeMs;
        private final String text;

        private LyricLine(long timeMs, String text) {
            this.timeMs = timeMs;
            this.text = text;
        }
    }

    private IcecoreFabricMusicHud() {
    }
}
