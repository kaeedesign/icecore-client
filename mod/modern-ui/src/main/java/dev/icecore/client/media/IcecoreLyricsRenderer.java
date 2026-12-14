package dev.icecore.client.media;

import dev.icecore.client.ui.IcecoreMenuTheme;

import java.util.ArrayList;
import java.util.List;

/** Draws synced lyrics in the world, on the HUD and in previews, plus the now-playing widget. */
public final class IcecoreLyricsRenderer {
    public static final float WIDGET_W = 176.0F;
    public static final float WIDGET_H = 52.0F;

    /** Size of the now-playing card in its chosen look, before its scale. */
    public static float widgetWidth() {
        return IcecoreMusicWidget.width();
    }

    public static float widgetHeight() {
        return IcecoreMusicWidget.height();
    }
    private static final String[] SAMPLE = {"Lyrics float around you", "line by line, in sync", "styled the way you like"};
    private static final float CURRENT_SIZE = 16.0F;
    private static final State WORLD = new State();
    private static final State SCREEN = new State();
    private static final State PREVIEW = new State();
    private static float anchorYaw = Float.NaN;
    private static long lastWorldFrame;

    private static final class State {
        String text = "";
        long changedAt;
        float boxWidth, boxHeight, boxMiddle;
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
        float spacing = IcecoreLyricsStyle.lineSpacing;
        float contextSize = CURRENT_SIZE * IcecoreLyricsStyle.contextSize;
        List<String> current = wrap(cased(view.current), CURRENT_SIZE, weight, maxWidth);
        float lineGap = CURRENT_SIZE * 1.18F * spacing;
        float blockHalf = (current.size() - 1) * lineGap / 2.0F;
        float near = blockHalf + (CURRENT_SIZE * 0.55F + contextSize * 0.6F) * spacing + 2.0F;
        float far = near + contextSize * 1.25F * spacing;
        int context = IcecoreLyricsStyle.contextLines;
        int contextWeight = Math.max(0, weight - 1);
        if (IcecoreLyricsStyle.backdrop > 0) {
            float wide = 0.0F;
            for (String line : current) wide = Math.max(wide, textWidth(line, CURRENT_SIZE, weight));
            float top = -blockHalf - CURRENT_SIZE * 0.62F;
            float bottom = blockHalf + CURRENT_SIZE * 0.38F;
            if (IcecoreLyricsStyle.backdrop >= 2 && context >= 1) {
                float reach = context >= 2 ? far : near;
                top = -reach - contextSize * 0.62F;
                bottom = reach + contextSize * 0.38F;
                String[] around = context >= 2 ? new String[] {view.previous, view.next, view.previousPrevious, view.nextNext} : new String[] {view.previous, view.next};
                for (String line : around) {
                    if (!line.isEmpty()) wide = Math.max(wide, textWidth(trim(cased(line), contextSize, contextWeight, maxWidth), contextSize, contextWeight));
                }
            }
            if (IcecoreLyricsStyle.backdrop == 3) wide = maxWidth;
            backdrop(state, wide, top, bottom, maxWidth, alpha);
        }
        IcecoreMenuTheme.push();
        IcecoreMenuTheme.translate(0.0F, slide);
        float contextAlpha = alpha * IcecoreLyricsStyle.contextOpacity;
        if (context >= 1) {
            drawContext(view.previous, -near, contextAlpha * (0.6F + 0.4F * t), contextSize, contextWeight, maxWidth);
            drawContext(view.next, near, contextAlpha, contextSize, contextWeight, maxWidth);
        }
        if (context >= 2) {
            drawContext(view.previousPrevious, -far, contextAlpha * 0.55F, contextSize, contextWeight, maxWidth);
            drawContext(view.nextNext, far, contextAlpha * 0.55F, contextSize, contextWeight, maxWidth);
        }
        IcecoreMenuTheme.push();
        IcecoreMenuTheme.scale(pop, pop);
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
            drawLine(text, y, CURRENT_SIZE, weight, paint, alpha * fade, IcecoreLyricsStyle.glow, maxWidth);
            characters += text.length() + 1;
        }
        IcecoreMenuTheme.pop();
        IcecoreMenuTheme.pop();
    }

    /** The box behind the lyrics; it grows and shrinks smoothly from one line to the next. */
    private static void backdrop(State state, float wide, float top, float bottom, float maxWidth, float alpha) {
        float padding = IcecoreLyricsStyle.backdropPadding;
        float padX = CURRENT_SIZE * 0.55F * padding;
        float padY = CURRENT_SIZE * 0.32F * padding;
        float width = wide + padX * 2.0F;
        float height = bottom - top + padY * 2.0F;
        float middle = (top + bottom) / 2.0F;
        if (state.boxWidth <= 0.0F) {
            state.boxWidth = width;
            state.boxHeight = height;
            state.boxMiddle = middle;
        } else {
            state.boxWidth += (width - state.boxWidth) * 0.3F;
            state.boxHeight += (height - state.boxHeight) * 0.3F;
            state.boxMiddle += (middle - state.boxMiddle) * 0.3F;
        }
        float left;
        if (IcecoreLyricsStyle.backdrop == 3 || IcecoreLyricsStyle.align == 0) left = -state.boxWidth / 2.0F;
        else if (IcecoreLyricsStyle.align == 1) left = -maxWidth / 2.0F - padX;
        else left = maxWidth / 2.0F + padX - state.boxWidth;
        float upper = state.boxMiddle - state.boxHeight / 2.0F;
        float right = left + state.boxWidth;
        float lower = upper + state.boxHeight;
        float radius = Math.min(state.boxHeight / 2.0F, CURRENT_SIZE * 0.45F * IcecoreLyricsStyle.backdropRound);
        IcecoreMenuTheme.roundedRect(left, upper, right, lower, radius, withAlpha(IcecoreLyricsStyle.backdropColor, alpha * IcecoreLyricsStyle.backdropOpacity));
        if (IcecoreLyricsStyle.backdropBorder) {
            int border = withAlpha(IcecoreLyricsStyle.backdropBorderColor, alpha * Math.min(1.0F, IcecoreLyricsStyle.backdropOpacity + 0.3F));
            IcecoreMenuTheme.outline(left, upper, right, lower, radius, 1.0F, border, border);
        }
    }

    private static void drawContext(String text, float y, float alpha, float size, int weight, float maxWidth) {
        if (text.isEmpty() || alpha <= 0.01F) return;
        String line = trim(cased(text), size, weight, maxWidth);
        int base = IcecoreLyricsStyle.ownContextColor ? IcecoreLyricsStyle.contextColor : IcecoreLyricsStyle.colorMode == 3 ? IcecoreMedia.artworkColor() : IcecoreLyricsStyle.colorA;
        final int color = withAlpha(base, alpha);
        drawLine(line, y, size, weight, (index, fraction) -> color, alpha, false, maxWidth);
    }

    private static void drawLine(String text, float centerY, float size, int weight, IcecoreMenuTheme.GlyphPaint paint, float alpha, boolean glow, float maxWidth) {
        float width = textWidth(text, size, weight);
        float x = IcecoreLyricsStyle.align == 0 ? -width / 2.0F : IcecoreLyricsStyle.align == 1 ? -maxWidth / 2.0F : maxWidth / 2.0F - width;
        float y = centerY - size * 0.70F;
        int shadowMode = IcecoreLyricsStyle.shadow;
        if (shadowMode != 0 && IcecoreLyricsStyle.shadowOpacity > 0.01F) {
            // Soft: two light copies a little apart. Sharp: one solid copy, no soft edge.
            final int shade = withAlpha(IcecoreLyricsStyle.shadowColor, alpha * IcecoreLyricsStyle.shadowOpacity * (shadowMode == 1 ? 0.55F : 1.0F));
            float distance = size * (shadowMode == 1 ? 0.045F : 0.07F);
            paintText(text, x + distance, y + distance, size, weight, (index, fraction) -> shade);
            if (shadowMode == 1) paintText(text, x + distance * 2.0F, y + distance * 2.2F, size, weight, (index, fraction) -> shade);
        }
        if (glow) {
            float strength = IcecoreLyricsStyle.glowStrength;
            float radius = size * 0.06F * (0.6F + strength * 0.4F);
            final float glowAlpha = Math.min(0.45F, 0.16F * strength);
            final boolean own = IcecoreLyricsStyle.glowSource == 1;
            final int fixed = withAlpha(IcecoreLyricsStyle.glowColor, alpha * glowAlpha);
            final IcecoreMenuTheme.GlyphPaint base = paint;
            for (int step = 0; step < 6; step++) {
                double angle = step * Math.PI / 3.0;
                paintText(text, x + (float) Math.cos(angle) * radius, y + (float) Math.sin(angle) * radius, size, weight,
                    (index, fraction) -> own ? fixed : scaleAlpha(base.color(index, fraction), glowAlpha));
            }
        }
        if (IcecoreLyricsStyle.outline) {
            float thickness = IcecoreLyricsStyle.outlineWidth * size / CURRENT_SIZE * 0.9F;
            final int edge = withAlpha(IcecoreLyricsStyle.outlineColor, alpha);
            for (int step = 0; step < 8; step++) {
                double angle = step * Math.PI / 4.0;
                paintText(text, x + (float) Math.cos(angle) * thickness, y + (float) Math.sin(angle) * thickness, size, weight, (index, fraction) -> edge);
            }
        }
        paintText(text, x, y, size, weight, paint);
    }

    /** Draws text with the chosen space between letters. */
    private static void paintText(String text, float x, float y, float size, int weight, IcecoreMenuTheme.GlyphPaint paint) {
        float gap = IcecoreLyricsStyle.letterSpacing;
        if (gap == 0.0F) {
            IcecoreMenuTheme.drawPainted(text, x, y, 1.0F, size, weight, paint);
            return;
        }
        float cursor = x;
        for (int index = 0; index < text.length(); index++) {
            final int at = index;
            String letter = text.substring(index, index + 1);
            IcecoreMenuTheme.drawPainted(letter, cursor, y, 1.0F, size, weight, (ignored, fraction) -> paint.color(at, fraction));
            cursor += IcecoreMenuTheme.measureStyled(letter, 1.0F, size, weight) + gap * size / CURRENT_SIZE;
        }
    }

    private static float textWidth(String text, float size, int weight) {
        if (text.isEmpty()) return 0.0F;
        float gap = IcecoreLyricsStyle.letterSpacing;
        if (gap == 0.0F) return IcecoreMenuTheme.measureStyled(text, 1.0F, size, weight);
        float total = 0.0F;
        for (int index = 0; index < text.length(); index++) total += IcecoreMenuTheme.measureStyled(text.substring(index, index + 1), 1.0F, size, weight);
        return total + (text.length() - 1) * gap * size / CURRENT_SIZE;
    }

    private static String cased(String text) {
        switch (IcecoreLyricsStyle.textCase) {
            case 1: return text.toUpperCase(java.util.Locale.ROOT);
            case 2: return text.toLowerCase(java.util.Locale.ROOT);
            default: return text;
        }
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

    /** Where the floating lyrics are, relative to the camera, given the player's eyes relative to the camera. */
    public static double[] worldAnchor(double eyeX, double eyeY, double eyeZ, float playerYaw) {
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
        return new double[] {x, y, z};
    }

    /** True while the lyrics float in the world ("Around you" or "Above head"). */
    public static boolean inWorld() {
        return hasLyrics() && IcecoreLyricsStyle.placement != 2;
    }

    public static boolean trail() {
        return IcecoreLyricsStyle.placement == 3;
    }

    /** True while the lyrics sit at the bottom of the screen. */
    public static boolean onScreen() {
        return hasLyrics() && IcecoreLyricsStyle.placement == 2;
    }

    public static boolean widgetVisible() {
        return IcecoreMusicWidget.visible();
    }

    public static void drawWorldStack() {
        renderStack(WORLD, IcecoreLyricsStyle.opacity, 360.0F, false);
    }

    public static void drawScreenStack(float maxWidth) {
        renderStack(SCREEN, IcecoreLyricsStyle.opacity, maxWidth, false);
    }

    public static float[] widgetPosition(int screenWidth, int screenHeight) {
        return IcecoreMusicWidget.position(screenWidth, screenHeight);
    }

    public static void renderPreview(float centerX, float centerY, float scale, float maxWidth, float alpha) {
        IcecoreMenuTheme.push();
        IcecoreMenuTheme.translate(centerX, centerY);
        IcecoreMenuTheme.scale(scale, scale);
        renderStack(PREVIEW, alpha, maxWidth / scale, true);
        IcecoreMenuTheme.pop();
    }

    /** Glassy now-playing card drawn at (x, y) in GUI pixels, scaled by {@code scale}. */
    public static void renderWidget(float x, float y, float scale, float opacity) {
        IcecoreMusicWidget.render(x, y, scale, opacity);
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
        if (textWidth(text, size, weight) <= maxWidth) {
            result.add(text);
            return result;
        }
        String[] words = text.split(" ");
        StringBuilder line = new StringBuilder();
        for (String word : words) {
            String candidate = line.length() == 0 ? word : line + " " + word;
            if (line.length() > 0 && textWidth(candidate, size, weight) > maxWidth) {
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
        if (textWidth(text, size, weight) <= maxWidth) return text;
        String result = text;
        while (result.length() > 1 && textWidth(result + "...", size, weight) > maxWidth) result = result.substring(0, result.length() - 1);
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
