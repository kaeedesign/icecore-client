package dev.icecore.client.modern;

import dev.icecore.client.media.IcecoreLyricsRenderer;
import dev.icecore.client.media.IcecoreLyricsStyle;
import dev.icecore.client.media.IcecoreLyricsTrail;
import dev.icecore.client.media.IcecoreMedia;
import dev.icecore.client.media.IcecoreSongFade;

import dev.icecore.client.ui.IcecoreMenuTheme;

/** Decides what the in-game HUD shows (floating lyrics, on-screen lyrics, now-playing widget) and where. */
public final class IcecoreHudLayer {
    private static final float STACK_W = 400.0F;
    private static final float STACK_H = 190.0F;
    private static final long LYRICS_MS = 30L;
    private static final long WIDGET_MS = 200L;

    /** Shows a picture stretched over a rectangle given in GUI pixels. */
    public interface Blitter {
        void blit(IcecoreSurface surface, float x, float y, float width, float height);
    }

    /** The camera and the player's eyes; angles in degrees, vertical field of view in degrees. */
    public static final class View {
        public double eyeX, eyeY, eyeZ;
        public double cameraX, cameraY, cameraZ;
        public float playerYaw, cameraYaw, cameraPitch, fov;
    }

    private static final IcecoreSurface[] NOTES = new IcecoreSurface[IcecoreLyricsTrail.SLOTS];
    private static final float NOTE_H = 110.0F;
    private static IcecoreSurface worldSurface;
    private static IcecoreSurface screenSurface;
    private static IcecoreSurface widgetSurface;

    public static void render(int width, int height, float guiScale, View view, boolean flat, Blitter blitter) {
        if (view != null && IcecoreLyricsRenderer.inWorld()) world(width, height, guiScale, view, blitter);
        // Like on 1.8.9, everything flat hides while a screen or the debug overlay is open.
        if (flat) {
            if (IcecoreLyricsRenderer.onScreen()) screen(width, height, guiScale, blitter);
            if (IcecoreLyricsRenderer.widgetVisible()) {
                float[] position = IcecoreLyricsRenderer.widgetPosition(width, height);
                float scale = IcecoreLyricsStyle.widgetScale;
                float cardW = IcecoreLyricsRenderer.widgetWidth() * scale, cardH = IcecoreLyricsRenderer.widgetHeight() * scale;
                // Under the open player list the music card steps back like the island.
                float[] list = dev.icecore.client.mods.IcecoreHud.underList(position[0], position[1], cardW, cardH, width, height);
                widgetFade = list[1];
                if (list[1] > 0.02F) widget(position[0] + list[0], position[1], guiScale, blitter);
                widgetFade = 1.0F;
                musicBox = list[1] > 0.02F ? new float[] {position[0] + list[0], position[1], cardW, cardH} : null;
            } else musicBox = null;
        } else musicBox = null;
        island(width, height, guiScale, flat, blitter);
    }

    /** The island on the main menu: the same pill as in the game, at the top in the middle. */
    public static void menuIsland(int width, int height, float guiScale, Blitter blitter) {
        musicBox = null;
        dev.icecore.client.mods.IcecoreHud.occupied = new float[0][];
        island(width, height, guiScale, false, blitter);
    }

    /** How visible the music card is drawn now (the player list fades it). */
    private static float widgetFade = 1.0F;
    private static IcecoreSurface islandSurface;
    /** Where the now-playing card was drawn this frame (GUI pixels), or null. */
    private static float[] musicBox;
    /** How far the island has moved down to keep clear of other HUD, eased. */
    private static float islandDrop;
    /** 1 while the player list (Tab) is open, eased in and out. */
    private static float islandTab;
    private static long islandTabAt;

    /** The launcher's island at the top in the middle: nothing at all until it has something to say. */
    private static void island(int width, int height, float guiScale, boolean flat, Blitter blitter) {
        dev.icecore.client.mods.IcecoreMods.Mod mod = dev.icecore.client.mods.IcecoreMods.ISLAND;
        if (!mod.active()) return;
        if (!flat && !mod.find("menus").on()) return;
        dev.icecore.client.media.IcecoreIsland.tick();
        final dev.icecore.client.media.IcecoreIsland.Message message = dev.icecore.client.media.IcecoreIsland.current();
        // Between messages: only the short drop-in when it has just come over from the launcher.
        final long arrival = message == null ? dev.icecore.client.media.IcecoreIsland.arrival() : -1L;
        if (message == null && arrival < 0L) return;
        // One launcher pixel is half a GUI pixel at 100 %.
        final float unit = 0.5F * Math.max(0.3F, mod.find("size").decimal() / 100.0F);
        float areaWidth = IcecoreIslandRenderer.AREA_W * unit, areaHeight = IcecoreIslandRenderer.AREA_H * unit;
        if (islandSurface == null) islandSurface = new IcecoreSurface("island", true);
        final long arrivedAt = System.currentTimeMillis() - arrival;
        islandSurface.updateInBackground(0.0F, 0.0F, areaWidth, areaHeight, guiScale, 15L, (message == null ? "arrival" : String.valueOf(message.id)) + ":" + unit, () -> {
            IcecoreMenuTheme.push();
            IcecoreMenuTheme.scale(unit, unit);
            if (message != null) IcecoreIslandRenderer.paint(message);
            else IcecoreIslandRenderer.paintArrival(System.currentTimeMillis() - arrivedAt, dev.icecore.client.media.IcecoreIsland.light, dev.icecore.client.media.IcecoreIsland.deep);
            IcecoreMenuTheme.pop();
        });
        // The player list sits at the top in the middle too: the island steps back while it is open.
        long now = System.currentTimeMillis();
        float step = Math.min(1.0F, (now - islandTabAt) / 110.0F);
        islandTabAt = now;
        boolean tab = flat && dev.icecore.client.mods.IcecoreHud.keyDown("TAB");
        islandTab += ((tab ? 1.0F : 0.0F) - islandTab) * step;
        float eased = islandTab * islandTab * (3.0F - 2.0F * islandTab);
        int mode = mod.find("tab").index();
        float shift = 0.0F;
        islandSurface.opacity = mode == 0 ? 1.0F - 0.72F * eased : mode == 2 ? 1.0F - eased : 1.0F;
        if (mode == 1) {
            // To the right edge of the screen, out of the way of the list.
            float pill = IcecoreIslandRenderer.shownWidth * unit;
            shift = eased * (width / 2.0F - pill / 2.0F - 6.0F);
        }
        // Other HUD in the same place (the music card, FPS, any ICECORE mod): the island goes below it.
        float pillWidth = IcecoreIslandRenderer.shownWidth * unit, pillHeight = IcecoreIslandRenderer.shownHeight * unit;
        float pillLeft = width / 2.0F + shift - pillWidth / 2.0F, pillTop = mod.find("top").decimal() + 6.0F * unit;
        float wanted = 0.0F;
        java.util.List<float[]> boxes = new java.util.ArrayList<float[]>(java.util.Arrays.asList(dev.icecore.client.mods.IcecoreHud.occupied));
        if (musicBox != null) boxes.add(musicBox);
        for (int pass = 0; pass < 4; pass++) {
            boolean moved = false;
            for (float[] box : boxes) {
                if (box[1] > height / 3.0F) continue;
                boolean across = box[0] < pillLeft + pillWidth + 3.0F && box[0] + box[2] > pillLeft - 3.0F;
                boolean down = box[1] < pillTop + wanted + pillHeight + 3.0F && box[1] + box[3] > pillTop + wanted - 3.0F;
                if (across && down) {
                    wanted = box[1] + box[3] + 4.0F - pillTop;
                    moved = true;
                }
            }
            if (!moved) break;
        }
        islandDrop += (wanted - islandDrop) * Math.min(1.0F, step * 1.6F);
        if (Math.abs(wanted - islandDrop) < 0.05F) islandDrop = wanted;
        float left = Math.round(((width - areaWidth) / 2.0F + shift) * guiScale) / guiScale;
        float top = Math.round((mod.find("top").decimal() + islandDrop) * guiScale) / guiScale;
        blitter.blit(islandSurface, left, top, islandSurface.width / guiScale, islandSurface.height / guiScale);
    }

    private static void world(int width, int height, float guiScale, View view, Blitter blitter) {
        if (IcecoreLyricsRenderer.trail()) {
            long now = System.currentTimeMillis();
            for (IcecoreLyricsTrail.Note note : IcecoreLyricsTrail.update(view.eyeX, view.eyeY, view.eyeZ, view.playerYaw)) {
                float[] spot = project(width, height, view, note.x - view.cameraX, note.y - view.cameraY, note.z - view.cameraZ, NOTE_H);
                if (spot == null) continue;
                IcecoreSurface surface = NOTES[note.slot];
                if (surface == null) surface = NOTES[note.slot] = new IcecoreSurface("lyrics_note_" + note.slot, true);
                boolean live = note.leftAt == 0L;
                String key = "note" + note.id;
                // Old lines hardly change, so they are rarely painted again.
                surface.updateInBackground(-STACK_W / 2.0F, -NOTE_H / 2.0F, STACK_W, NOTE_H, sharpness(surface, spot[2], guiScale, live ? NOTE_MAX[IcecoreLyricsStyle.quality] : NOTE_MAX[IcecoreLyricsStyle.quality] - 1.0F), live ? LYRICS_MS : 2000L, key, () -> IcecoreLyricsRenderer.renderNote(note, 1.0F));
                if (!surface.shows(key)) continue;
                surface.opacity = note.alpha(now) * IcecoreLyricsStyle.opacity;
                blitter.blit(surface, spot[0], spot[1], spot[2], spot[3]);
            }
            return;
        }
        double[] anchor = IcecoreLyricsRenderer.worldAnchor(view.eyeX - view.cameraX, view.eyeY - view.cameraY, view.eyeZ - view.cameraZ, view.playerYaw);
        float[] spot = project(width, height, view, anchor[0], anchor[1], anchor[2], STACK_H);
        if (spot == null) return;
        if (worldSurface == null) worldSurface = new IcecoreSurface("lyrics_world", true);
        worldSurface.updateInBackground(-STACK_W / 2.0F, -STACK_H / 2.0F, STACK_W, STACK_H, sharpness(worldSurface, spot[2], guiScale, WORLD_MAX[IcecoreLyricsStyle.quality]), LYRICS_MS, "", IcecoreLyricsRenderer::drawWorldStack);
        blitter.blit(worldSurface, spot[0], spot[1], spot[2], spot[3]);
    }

    private static final float[] SHARPNESS = {1.5F, 2.0F, 3.0F, 4.0F, 5.0F, 6.0F, 7.0F, 8.0F, 10.0F};
    /** Most pixels per lyric pixel for Normal, High and Ultra: more is sharper up close and costs more to paint. */
    private static final float[] WORLD_MAX = {6.0F, 8.0F, 10.0F};
    private static final float[] NOTE_MAX = {5.0F, 7.0F, 9.0F};

    /** Pixels to paint per lyric pixel: at least as many as the picture covers on the screen, so it is never blown up. */
    private static float sharpness(IcecoreSurface surface, float guiWidth, float guiScale, float maximum) {
        float wanted = guiWidth * guiScale / STACK_W;
        float now = surface.width / STACK_W;
        // Small steps back and forth would repaint all the time.
        if (now >= wanted && now <= Math.max(2.0F, wanted * 1.8F) && now <= maximum) return now;
        for (float step : SHARPNESS) if (step >= wanted || step >= maximum) return Math.min(step, maximum);
        return maximum;
    }

    /** Left, top, width and height on the screen of a picture at this place relative to the camera; null when it is out of sight. */
    private static float[] project(int width, int height, View view, double x, double y, double z, float tall) {
        float[] point = point(width, height, view, x, y, z);
        if (point == null) return null;
        float centerX = point[0];
        float centerY = point[1];
        // One lyric pixel is 0.022 blocks, the same as on 1.8.9.
        float scale = 0.022F * IcecoreLyricsStyle.scale * point[2];
        float w = STACK_W * scale;
        float h = tall * scale;
        if (centerX + w / 2.0F < 0.0F || centerX - w / 2.0F > width || centerY + h / 2.0F < 0.0F || centerY - h / 2.0F > height) return null;
        return new float[] {centerX - w / 2.0F, centerY - h / 2.0F, w, h};
    }

    /** X and y on the screen of a place relative to the camera, and how many pixels one block is there; null behind the camera. */
    public static float[] point(int width, int height, View view, double x, double y, double z) {
        double yaw = Math.toRadians(view.cameraYaw);
        double pitch = Math.toRadians(view.cameraPitch);
        double forwardX = -Math.sin(yaw) * Math.cos(pitch);
        double forwardY = -Math.sin(pitch);
        double forwardZ = Math.cos(yaw) * Math.cos(pitch);
        double depth = x * forwardX + y * forwardY + z * forwardZ;
        if (depth < 0.15) return null;
        double right = -x * Math.cos(yaw) - z * Math.sin(yaw);
        double up = -x * Math.sin(yaw) * Math.sin(pitch) + y * Math.cos(pitch) + z * Math.cos(yaw) * Math.sin(pitch);
        double focal = height / 2.0 / Math.tan(Math.toRadians(view.fov) / 2.0);
        double stretch = dev.icecore.client.mods.IcecoreHud.stretch(width / (float) height);
        return new float[] {(float) (width / 2.0 + right / depth * focal * stretch), (float) (height / 2.0 - up / depth * focal), (float) (focal / depth)};
    }

    private static void screen(int width, int height, float guiScale, Blitter blitter) {
        float scale = 0.72F * IcecoreLyricsStyle.scale;
        float maxWidth = (width - 40) / scale;
        float boxHeight = STACK_H * scale;
        if (screenSurface == null) screenSurface = new IcecoreSurface("lyrics_screen", true);
        screenSurface.updateInBackground(-width / 2.0F, -boxHeight / 2.0F, width, boxHeight, guiScale, LYRICS_MS, "", () -> {
            IcecoreMenuTheme.push();
            IcecoreMenuTheme.scale(scale, scale);
            IcecoreLyricsRenderer.drawScreenStack(maxWidth);
            IcecoreMenuTheme.pop();
        });
        // On a whole screen pixel, so the text stays sharp.
        blitter.blit(screenSurface, 0.0F, Math.round((height - IcecoreLyricsStyle.screenLift - boxHeight / 2.0F) * guiScale) / guiScale, screenSurface.width / guiScale, screenSurface.height / guiScale);
    }

    /** The now-playing card with its top-left corner at (x, y). */
    public static void widget(float x, float y, float guiScale, Blitter blitter) {
        float scale = IcecoreLyricsStyle.widgetScale;
        if (widgetSurface == null) widgetSurface = new IcecoreSurface("widget", true);
        String key = IcecoreMedia.track() + '\u0000' + IcecoreMedia.artist() + IcecoreMedia.playing() + scale + "|" + IcecoreLyricsStyle.changes;
        widgetSurface.updateInBackground(-1.0F, -1.0F, IcecoreLyricsRenderer.widgetWidth() * scale + 2.0F, IcecoreLyricsRenderer.widgetHeight() * scale + 2.0F, guiScale,
            IcecoreSongFade.moving() || IcecoreLyricsStyle.look == dev.icecore.client.media.IcecoreMusicWidget.ICON && IcecoreMedia.playing() ? 16L : WIDGET_MS, key, () -> IcecoreLyricsRenderer.renderWidget(0.0F, 0.0F, scale, 1.0F));
        widgetSurface.opacity = IcecoreSongFade.visible() * widgetFade;
        // Start on a whole screen pixel so the text stays sharp.
        float left = Math.round((x - 1.0F) * guiScale) / guiScale;
        float top = Math.round((y - 1.0F) * guiScale) / guiScale;
        blitter.blit(widgetSurface, left, top, widgetSurface.width / guiScale, widgetSurface.height / guiScale);
    }

    private IcecoreHudLayer() {
    }
}
