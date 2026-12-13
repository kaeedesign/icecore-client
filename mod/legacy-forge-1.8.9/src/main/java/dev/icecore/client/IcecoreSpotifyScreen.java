package dev.icecore.client;

import net.minecraft.client.gui.GuiButton;
import net.minecraft.client.gui.GuiScreen;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;

import java.io.IOException;

public final class IcecoreSpotifyScreen extends GuiScreen {
    private final GuiScreen parent;
    private volatile String message = "Checking Spotify connection...";
    private volatile String track = "";
    private volatile String artist = "";
    private volatile boolean connected;
    private volatile boolean playing;
    private volatile int progressMs;
    private volatile int durationMs;
    private volatile boolean refreshing;
    private volatile long lastRefreshAt;

    public IcecoreSpotifyScreen(GuiScreen parent) {
        this.parent = parent;
    }

    @Override
    public void initGui() {
        buttonList.clear();
        int controlsX = width / 2 - 102;
        int controlsY = height / 2 + 38;
        buttonList.add(new GuiButton(0, controlsX, controlsY, 62, 20, "Previous"));
        buttonList.add(new GuiButton(1, controlsX + 70, controlsY, 62, 20, "Play"));
        buttonList.add(new GuiButton(2, controlsX + 140, controlsY, 62, 20, "Next"));
        buttonList.add(new GuiButton(3, width / 2 - 102, controlsY + 28, 204, 20, "Refresh status"));
        buttonList.add(new GuiButton(4, width / 2 - 102, controlsY + 56, 204, 20, "Back"));
        refresh();
    }

    @Override
    public void drawScreen(int mouseX, int mouseY, float partialTicks) {
        if (System.currentTimeMillis() - lastRefreshAt > 5000L && !refreshing) refresh();
        drawDefaultBackground();
        drawCenteredString(fontRendererObj, "Spotify", width / 2, height / 2 - 94, 0xFF38E7F2);
        drawCenteredString(fontRendererObj, connected ? "SPOTIFY DETECTED" : "WAITING FOR SPOTIFY", width / 2, height / 2 - 70, connected ? 0xFF38E7F2 : 0xFFB8C0CA);
        String title = track.isEmpty() ? message : fontRendererObj.trimStringToWidth(track, Math.max(80, width - 80));
        drawCenteredString(fontRendererObj, title, width / 2, height / 2 - 34, 0xFFFFFFFF);
        if (!artist.isEmpty()) drawCenteredString(fontRendererObj, artist, width / 2, height / 2 - 18, 0xFFB8C0CA);
        int progressWidth = Math.min(280, width - 80);
        int progressLeft = (width - progressWidth) / 2;
        drawRect(progressLeft, height / 2 + 2, progressLeft + progressWidth, height / 2 + 6, 0xFF303338);
        int playedWidth = durationMs <= 0 ? 0 : (int) (progressWidth * Math.min(1.0F, (float) progressMs / durationMs));
        if (playedWidth > 0) drawRect(progressLeft, height / 2 + 2, progressLeft + playedWidth, height / 2 + 6, 0xFF38E7F2);
        for (Object entry : buttonList) {
            GuiButton button = (GuiButton) entry;
            if (button.id <= 2) button.enabled = connected && !track.isEmpty();
            if (button.id == 1) button.displayString = playing ? "Pause" : "Play";
        }
        super.drawScreen(mouseX, mouseY, partialTicks);
    }

    @Override
    protected void actionPerformed(GuiButton button) throws IOException {
        if (button.id == 4) {
            mc.displayGuiScreen(parent);
            return;
        }
        if (refreshing) return;
        if (button.id == 3) {
            refresh();
            return;
        }
        if (!connected) return;
        final String command = button.id == 0 ? "previous" : button.id == 1 ? "toggle" : "next";
        new Thread(() -> {
            try {
                IcecoreBridge.spotifyCommand(command);
            } catch (Exception error) {
                message = error.getMessage() == null ? "Spotify is unavailable." : error.getMessage();
            } finally {
                refresh();
            }
        }, "ICECORE Spotify control").start();
    }

    private void refresh() {
        if (refreshing) return;
        refreshing = true;
        lastRefreshAt = System.currentTimeMillis();
        new Thread(() -> {
            try {
                JsonObject snapshot = new JsonParser().parse(IcecoreBridge.spotifySnapshot()).getAsJsonObject();
                connected = snapshot.get("connected").getAsBoolean();
                playing = snapshot.get("playing").getAsBoolean();
                track = snapshot.get("track").getAsString();
                artist = snapshot.get("artist").getAsString();
                message = snapshot.get("message").getAsString();
                progressMs = snapshot.has("progressMs") ? snapshot.get("progressMs").getAsInt() : 0;
                durationMs = snapshot.has("durationMs") ? snapshot.get("durationMs").getAsInt() : 0;
            } catch (Exception error) {
                connected = false;
                message = error.getMessage() == null ? "Spotify is unavailable." : error.getMessage();
            } finally {
                refreshing = false;
            }
        }, "ICECORE Spotify status").start();
    }
}