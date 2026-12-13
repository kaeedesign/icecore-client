package dev.icecore.client.media;

import dev.icecore.client.ui.IcecoreMenuTheme;
import org.lwjgl.opengl.GL11;
import org.lwjgl.opengl.GL13;

import java.util.ArrayList;
import java.util.List;

/** Draws synced lyrics in the world, on the HUD and in previews, plus the now-playing widget. */
public final class IcecoreLyricsRenderer {
    public static final float WIDGET_W = 176.0F;
    public static final float WIDGET_H = 52.0F;
    private static final String[] SAMPLE = {"Lyrics float around you", "line by line, in sync", "styled the way you like"};
    private static final float CURRENT_SIZE = 16.0F;
    private static final float CONTEXT_SIZE = 10.5F;
    private static final State WORLD = new State();
    private static final State SCREEN = new State();
    private static final State PREVIEW = new State();
    private static float anchorYaw = Float.NaN;
    private static long lastWorldFrame;

    private static final class State {
        String text = "";
        long changedAt;
    }

    private static final class View {
        String current = "";
        String previous = "";
        String next = "";
        String nextNext = "";
        String previousPrevious = "";
        float progress = 1.0F;
    }

    public static boolean hasLyrics() {
        return IcecoreLyricsStyle.enabled && IcecoreMedia.connected() && IcecoreMedia.synced() && !IcecoreMedia.lines().isEmpty();
    }

    private static View view(boolean preview) {
        View view = new View();
        List<IcecoreMedia.Line> lines = IcecoreMedia.lines();
        if (IcecoreMedia.synced() && !lines.isEmpty()) {
            long time = IcecoreMedia.positionMs() + IcecoreLyricsStyle.offsetMs;
            int index = IcecoreMedia.lineIndex(time);
            view.current = index >= 0 ? lines.get(index).text : "";
            view.progress = IcecoreMedia.lineProgress(index, time);
            view.previous = index >= 1 ? lines.get(index - 1).text : "";
            view.previousPrevious = index >= 2 ? lines.get(index - 2).text : "";
            view.next = index + 1 < lines.size() ? lines.get(index + 1).text : "";
            view.nextNext = index + 2 < lines.size() ? lines.get(index + 2).text : "";
            return view;
        }
        if (!preview) return view;
        long step = System.currentTimeMillis() / 2400L;
        int index = (int) (step % SAMPLE.length);
        view.current = SAMPLE[index];
        view.previous = SAMPLE[(index + SAMPLE.length - 1) % SAMPLE.length];
        view.next = SAMPLE[(index + 1) % SAMPLE.length];
        view.progress = (System.currentTimeMillis() % 2400L) / 2400.0F;
        return view;
    }

    /** Draws the lyric stack centred on the origin of the current matrix, one unit per GUI pixel. */
    private static void renderStack(State state, float alpha, float maxWidth, boolean preview) {
        renderStack(state, view(preview), alpha, maxWidth);
    }

    /** One line of the trail, without the lines around it. */
    public static void renderNote(IcecoreLyricsTrail.Note note, float alpha) {
        View view = new View();
        view.current = note.text;
        if (note.leftAt == 0L) {
            long time = IcecoreMedia.positionMs() + IcecoreLyricsStyle.offsetMs;
            view.progress = IcecoreMedia.lineProgress(IcecoreMedia.lineIndex(time), time);
        }
        State state = new State();
        state.text = note.text;
        state.changedAt = note.bornAt;
        renderStack(state, view, alpha, 360.0F);
    }

    private static void renderStack(State state, View view, float alpha, float maxWidth) {
        long now = System.currentTimeMillis();
        if (!view.current.equals(state.text)) {
            state.text = view.current;
            state.changedAt = now;
        }
        if (view.current.isEmpty() && view.next.isEmpty()) return;
        float t = ease(Math.min(1.0F, (now - state.changedAt) / 340.0F));
        int weight = IcecoreLyricsStyle.font;
        float slide = IcecoreLyricsStyle.animation == 1 ? (1.0F - t) * 14.0F : 0.0F;
        float pop = IcecoreLyricsStyle.animation == 2 ? 0.8F + 0.2F * backOut(t) : 1.0F;
        float fade = IcecoreLyricsStyle.animation == 0 ? t : Math.min(1.0F, 0.35F + t);
        List<String> current = wrap(view.current, CURRENT_SIZE, weight, maxWidth);
        float lineGap = CURRENT_SIZE * 1.18F;
        float blockHalf = (current.size() - 1) * lineGap / 2.0F;
        GL11.glPushMatrix();
        GL11.glTranslatef(0.0F, slide, 0.0F);
        int context = IcecoreLyricsStyle.contextLines;
        float contextAlpha = alpha * 0.42F;
        if (context >= 1) {
            drawContext(view.previous, -blockHalf - CURRENT_SIZE * 1.15F, contextAlpha * (0.6F + 0.4F * t), weight, maxWidth);
            drawContext(view.next, blockHalf + CURRENT_SIZE * 1.15F, contextAlpha, weight, maxWidth);
        }
        if (context >= 2) {
            drawContext(view.previousPrevious, -blockHalf - CURRENT_SIZE * 2.05F, contextAlpha * 0.55F, weight, maxWidth);
            drawContext(view.nextNext, blockHalf + CURRENT_SIZE * 2.05F, contextAlpha * 0.55F, weight, maxWidth);
        }
        GL11.glPushMatrix();
        GL11.glScalef(pop, pop, 1.0F);
        int characters = 0;
        int totalCharacters = Math.max(1, view.current.length());
        for (int line = 0; line < current.size(); line++) {
            String text = current.get(line);
            float y = -blockHalf + line * lineGap;
            final int offset = characters;
            final float lineFade = fade;
            final float progress = view.progress;
            final float reveal = t * 1.15F;
            final int total = totalCharacters;
            final long time = now;
            IcecoreMenuTheme.GlyphPaint paint = (index, fraction) -> {
                float global = (offset + index + 0.5F) / total;
                int color = colorFor(global, progress, time);
                float glyphAlpha = lineFade;
                if (IcecoreLyricsStyle.animation == 3) glyphAlpha *= clamp((reveal - global) * 8.0F + 1.0F);
                return withAlpha(color, alpha * glyphAlpha);
            };
            drawLine(text, y, CURRENT_SIZE, weight, paint, alpha * fade, IcecoreLyricsStyle.glow);
            characters += text.length() + 1;
        }
        GL11.glPopMatrix();
        GL11.glPopMatrix();
    }

    private static void drawContext(String text, float y, float alpha, int weight, float maxWidth) {
        if (text.isEmpty() || alpha <= 0.01F) return;
        String line = trim(text, CONTEXT_SIZE, weight, maxWidth);
        final int color = withAlpha(IcecoreLyricsStyle.colorMode == 3 ? IcecoreMedia.artworkColor() : IcecoreLyricsStyle.colorA, alpha);
        drawLine(line, y, CONTEXT_SIZE, Math.max(0, weight - 1), (index, fraction) -> color, alpha, false);
    }

    private static void drawLine(String text, float centerY, float size, int weight, IcecoreMenuTheme.GlyphPaint paint, float alpha, boolean glow) {
        float width = IcecoreMenuTheme.measureStyled(text, 1.0F, size, weight);
        float x = -width / 2.0F;
        float y = centerY - size * 0.70F;
        final int shadow = withAlpha(0xFF020812, alpha * 0.55F);
        IcecoreMenuTheme.drawPainted(text, x + size * 0.06F, y + size * 0.07F, 1.0F, size, weight, (index, fraction) -> shadow);
        if (glow) {
            float radius = size * 0.09F;
            for (int step = 0; step < 6; step++) {
                double angle = step * Math.PI / 3.0;
                final IcecoreMenuTheme.GlyphPaint base = paint;
                IcecoreMenuTheme.drawPainted(text, x + (float) Math.cos(angle) * radius, y + (float) Math.sin(angle) * radius, 1.0F, size, weight,
                    (index, fraction) -> scaleAlpha(base.color(index, fraction), 0.16F));
            }
        }
        IcecoreMenuTheme.drawPainted(text, x, y, 1.0F, size, weight, paint);
    }

    private static int colorFor(float fraction, float progress, long now) {
        switch (IcecoreLyricsStyle.colorMode) {
            case 1:
                return mix(IcecoreLyricsStyle.colorA, IcecoreLyricsStyle.colorB, fraction);
            case 2: {
                float hue = (now % 6000L) / 6000.0F + fraction * 0.55F;
                return 0xFF000000 | (java.awt.Color.HSBtoRGB(hue - (float) Math.floor(hue), 0.5F, 1.0F) & 0xFFFFFF);
            }
            case 3:
                return mix(0xFFFFFFFF, IcecoreMedia.artworkColor(), 0.35F + 0.65F * fraction);
            case 4: {
                float sung = clamp((progress - fraction) * 25.0F + 0.5F);
                return mix(withAlpha(IcecoreLyricsStyle.colorA, 0.55F), IcecoreLyricsStyle.colorB, sung);
            }
            default:
                return IcecoreLyricsStyle.colorA;
        }
    }

    /**
     * Renders floating lyrics in the world. Positions are relative to the camera; yaw/pitch are the
     * entity render dispatcher's view angles.
     */
    public static void renderWorld(double eyeX, double eyeY, double eyeZ, float playerYaw, float viewYaw, float viewPitch, boolean frontView, double cameraX, double cameraY, double cameraZ) {
        if (!hasLyrics() || IcecoreLyricsStyle.placement == 2) return;
        if (IcecoreLyricsStyle.placement == 3) {
            for (IcecoreLyricsTrail.Note note : IcecoreLyricsTrail.update(eyeX + cameraX, eyeY + cameraY, eyeZ + cameraZ, playerYaw)) {
                draw(note, note.x - cameraX, note.y - cameraY, note.z - cameraZ, viewYaw, viewPitch, frontView);
            }
            return;
        }
        long now = System.currentTimeMillis();
        float frame = lastWorldFrame == 0L ? 1.0F : Math.min(1.0F, (now - lastWorldFrame) / 1000.0F * 3.2F);
        lastWorldFrame = now;
        double x = eyeX;
        double y = eyeY;
        double z = eyeZ;
        if (IcecoreLyricsStyle.placement == 0) {
            if (Float.isNaN(anchorYaw)) anchorYaw = playerYaw;
            float delta = wrapDegrees(playerYaw - anchorYaw);
            if (Math.abs(delta) > 24.0F) anchorYaw += delta * frame;
            double radians = Math.toRadians(anchorYaw);
            x += -Math.sin(radians) * IcecoreLyricsStyle.distance;
            z += Math.cos(radians) * IcecoreLyricsStyle.distance;
            y += IcecoreLyricsStyle.height;
        } else {
            y += 0.75 + IcecoreLyricsStyle.height;
        }
        draw(null, x, y, z, viewYaw, viewPitch, frontView);
    }

    private static void draw(IcecoreLyricsTrail.Note note, double x, double y, double z, float viewYaw, float viewPitch, boolean frontView) {
        float scale = 0.022F * IcecoreLyricsStyle.scale;
        GL11.glPushAttrib(GL11.GL_ENABLE_BIT | GL11.GL_COLOR_BUFFER_BIT | GL11.GL_DEPTH_BUFFER_BIT | GL11.GL_CURRENT_BIT | GL11.GL_TEXTURE_BIT | GL11.GL_LIGHTING_BIT | GL11.GL_FOG_BIT);
        GL11.glPushMatrix();
        try {
            GL11.glTranslated(x, y, z);
            GL11.glRotatef(-viewYaw, 0.0F, 1.0F, 0.0F);
            GL11.glRotatef(frontView ? -viewPitch : viewPitch, 1.0F, 0.0F, 0.0F);
            GL11.glScalef(-scale, -scale, scale);
            GL11.glDisable(GL11.GL_LIGHTING);
            GL11.glDisable(GL11.GL_FOG);
            GL11.glDisable(GL11.GL_CULL_FACE);
            GL11.glDisable(GL11.GL_DEPTH_TEST);
            GL11.glDepthMask(false);
            GL13.glActiveTexture(GL13.GL_TEXTURE1);
            boolean lightmap = GL11.glIsEnabled(GL11.GL_TEXTURE_2D);
            GL11.glDisable(GL11.GL_TEXTURE_2D);
            GL13.glActiveTexture(GL13.GL_TEXTURE0);
            if (note == null) renderStack(WORLD, 1.0F, 360.0F, false);
            else renderNote(note, note.alpha(System.currentTimeMillis()));
            GL13.glActiveTexture(GL13.GL_TEXTURE1);
            if (lightmap) GL11.glEnable(GL11.GL_TEXTURE_2D);
            GL13.glActiveTexture(GL13.GL_TEXTURE0);
        } finally {
            GL11.glPopMatrix();
            GL11.glPopAttrib();
        }
    }

    /** HUD pass: on-screen lyrics and the now-playing widget. */
    public static void renderHud(int screenWidth, int screenHeight) {
        if (hasLyrics() && IcecoreLyricsStyle.placement == 2) {
            GL11.glPushMatrix();
            GL11.glTranslatef(screenWidth / 2.0F, screenHeight - 72.0F, 0.0F);
            float scale = 0.72F * IcecoreLyricsStyle.scale;
            GL11.glScalef(scale, scale, 1.0F);
            renderStack(SCREEN, 1.0F, (screenWidth - 40) / scale, false);
            GL11.glPopMatrix();
        }
        IcecoreSongFade.update();
        if (IcecoreLyricsStyle.widget != 0 && IcecoreSongFade.visible() > 0.02F) {
            float[] position = widgetPosition(screenWidth, screenHeight);
            renderWidget(position[0], position[1], IcecoreLyricsStyle.widgetScale, IcecoreSongFade.visible());
        }
    }

    public static float[] widgetPosition(int screenWidth, int screenHeight) {
        int corner = Math.max(1, IcecoreLyricsStyle.widget);
        float scale = IcecoreLyricsStyle.widgetScale;
        float x = corner == 2 || corner == 4 ? screenWidth - WIDGET_W * scale - 8.0F : 8.0F;
        float y = corner >= 3 ? screenHeight - WIDGET_H * scale - 8.0F : 8.0F;
        return new float[] {x, y};
    }

    public static void renderPreview(float centerX, float centerY, float scale, float maxWidth, float alpha) {
        GL11.glPushMatrix();
        GL11.glTranslatef(centerX, centerY, 0.0F);
        GL11.glScalef(scale, scale, 1.0F);
        renderStack(PREVIEW, alpha, maxWidth / scale, true);
        GL11.glPopMatrix();
    }

    /** Glassy now-playing card drawn at (x, y) in GUI pixels, scaled by {@code scale}. */
    public static void renderWidget(float x, float y, float scale, float opacity) {
        float w = WIDGET_W * scale;
        float h = WIDGET_H * scale;
        int a = (int) (255 * opacity);
        IcecoreMenuTheme.roundedRect(x - 0.5F, y - 0.5F, x + w + 0.5F, y + h + 0.5F, 10.5F * scale, withAlpha(0x4031566A, opacity));
        IcecoreMenuTheme.gradientRect(x, y, x + w, y + h, 10.0F * scale, withAlpha(0xE60A1624, opacity), withAlpha(0xEB07111D, opacity), true);
        float art = 40.0F * scale;
        float artX = x + 6.0F * scale;
        float artY = y + 6.0F * scale;
        IcecoreSongFade.update();
        int texture = IcecoreMedia.artworkTexture();
        float artPart = IcecoreMedia.artworkPart();
        if (artPart < 1.0F) cover(IcecoreMedia.oldArtworkTexture(), artX, artY, art, scale, opacity, a);
        cover(texture, artX, artY, art, scale, opacity * artPart, (int) (a * artPart));
        float textX = artX + art + 7.0F * scale;
        float textWidth = x + w - 8.0F * scale - textX;
        float part = IcecoreSongFade.part();
        if (part < 1.0F) names(IcecoreSongFade.oldTitle(), IcecoreSongFade.oldArtist(), textX - part * 8.0F * scale, y, textWidth, scale, opacity * Math.max(0.0F, 1.0F - part * 2.0F));
        names(IcecoreSongFade.title(), IcecoreSongFade.artist(), textX + (1.0F - part) * 8.0F * scale, y, textWidth, scale, opacity * Math.max(0.0F, part * 2.0F - 1.0F));
        long duration = IcecoreSongFade.durationMs();
        long position = IcecoreSongFade.positionMs();
        float barY = y + 37.0F * scale;
        IcecoreMenuTheme.roundedRect(textX, barY, textX + textWidth, barY + 3.0F * scale, 1.5F * scale, withAlpha(0x2EFFFFFF, opacity));
        if (duration > 0) {
            float played = textWidth * IcecoreSongFade.played();
            int from = IcecoreLyricsStyle.colorMode == 3 ? mix(0xFFFFFFFF, IcecoreMedia.artworkColor(), 0.4F) : 0xFFA5EAFF;
            int to = IcecoreLyricsStyle.colorMode == 3 ? IcecoreMedia.artworkColor() : 0xFF55B8F5;
            if (played > 1.0F) IcecoreMenuTheme.gradientRect(textX, barY, textX + played, barY + 3.0F * scale, 1.5F * scale, withAlpha(from, opacity), withAlpha(to, opacity), false);
        }
        String left = IcecoreMedia.playing() ? format(position) : "Paused";
        String right = format(duration);
        IcecoreMenuTheme.drawStyled(left, textX, barY + 4.5F * scale, withAlpha(0xFF92A7B9, opacity), scale, 5.5F, IcecoreMenuTheme.FONT_MEDIUM);
        float rightWidth = IcecoreMenuTheme.measureStyled(right, scale, 5.5F, IcecoreMenuTheme.FONT_MEDIUM);
        IcecoreMenuTheme.drawStyled(right, textX + textWidth - rightWidth, barY + 4.5F * scale, withAlpha(0xFF92A7B9, opacity), scale, 5.5F, IcecoreMenuTheme.FONT_MEDIUM);
    }

    private static void cover(int texture, float artX, float artY, float art, float scale, float opacity, int a) {
        if (a <= 2) return;
        if (texture != 0) {
            IcecoreMenuTheme.drawImage(texture, artX, artY, artX + art, artY + art, a);
        } else {
            IcecoreMenuTheme.gradientRect(artX, artY, artX + art, artY + art, 7.0F * scale, withAlpha(0xFF2A5F86, opacity), withAlpha(0xFF123049, opacity), true);
            IcecoreMenuTheme.drawLogo(artX + art * 0.2F, artY + art * 0.2F, art * 0.6F, a);
        }
    }

    private static void names(String title, String artist, float textX, float y, float textWidth, float scale, float opacity) {
        if (opacity <= 0.02F) return;
        title = trim(title, 7.5F, IcecoreMenuTheme.FONT_SEMIBOLD, textWidth / scale);
        artist = trim(artist, 6.5F, IcecoreMenuTheme.FONT_REGULAR, textWidth / scale);
        IcecoreMenuTheme.drawStyled(title, textX, y + 7.5F * scale, withAlpha(0xFFF3F8FF, opacity), scale, 7.5F, IcecoreMenuTheme.FONT_SEMIBOLD);
        IcecoreMenuTheme.drawStyled(artist, textX, y + 18.5F * scale, withAlpha(0xFF92A7B9, opacity), scale, 6.5F, IcecoreMenuTheme.FONT_REGULAR);
    }

    private static List<String> wrap(String text, float size, int weight, float maxWidth) {
        List<String> result = new ArrayList<String>();
        if (text.isEmpty()) {
            result.add("");
            return result;
        }
        if (IcecoreMenuTheme.measureStyled(text, 1.0F, size, weight) <= maxWidth) {
            result.add(text);
            return result;
        }
        String[] words = text.split(" ");
        StringBuilder line = new StringBuilder();
        for (String word : words) {
            String candidate = line.length() == 0 ? word : line + " " + word;
            if (line.length() > 0 && IcecoreMenuTheme.measureStyled(candidate, 1.0F, size, weight) > maxWidth) {
                result.add(line.toString());
                line = new StringBuilder(word);
            } else {
                line = new StringBuilder(candidate);
            }
        }
        if (line.length() > 0) result.add(line.toString());
        return result;
    }

    private static String trim(String text, float size, int weight, float maxWidth) {
        if (IcecoreMenuTheme.measureStyled(text, 1.0F, size, weight) <= maxWidth) return text;
        String result = text;
        while (result.length() > 1 && IcecoreMenuTheme.measureStyled(result + "...", 1.0F, size, weight) > maxWidth) result = result.substring(0, result.length() - 1);
        return result + "...";
    }

    private static String format(long milliseconds) {
        long seconds = Math.max(0L, milliseconds / 1000L);
        return String.format("%d:%02d", seconds / 60L, seconds % 60L);
    }

    private static float wrapDegrees(float value) {
        float result = value % 360.0F;
        if (result >= 180.0F) result -= 360.0F;
        if (result < -180.0F) result += 360.0F;
        return result;
    }

    private static float ease(float value) {
        return 1.0F - (float) Math.pow(1.0F - value, 3.0F);
    }

    private static float backOut(float value) {
        float c = 1.70158F;
        float shifted = value - 1.0F;
        return 1.0F + (c + 1.0F) * shifted * shifted * shifted + c * shifted * shifted;
    }

    private static float clamp(float value) {
        return Math.max(0.0F, Math.min(1.0F, value));
    }

    private static int withAlpha(int color, float alpha) {
        int a = Math.max(0, Math.min(255, Math.round(((color >>> 24) & 255) * alpha)));
        return (color & 0x00FFFFFF) | (a << 24);
    }

    private static int scaleAlpha(int color, float factor) {
        return withAlpha(color, factor);
    }

    private static int mix(int from, int to, float amount) {
        float t = clamp(amount);
        int a = (int) (((from >>> 24) & 255) + ((((to >>> 24) & 255) - ((from >>> 24) & 255)) * t));
        int r = (int) (((from >>> 16) & 255) + ((((to >>> 16) & 255) - ((from >>> 16) & 255)) * t));
        int g = (int) (((from >>> 8) & 255) + ((((to >>> 8) & 255) - ((from >>> 8) & 255)) * t));
        int b = (int) ((from & 255) + (((to & 255) - (from & 255)) * t));
        return (a << 24) | (r << 16) | (g << 8) | b;
    }

    private IcecoreLyricsRenderer() {
    }
}
