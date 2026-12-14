package dev.icecore.client.media;

import dev.icecore.client.ui.IcecoreMenuTheme;

/** The now-playing card in each of its looks, the same on every version. Sizes are in GUI pixels before the card's own scale. */
public final class IcecoreMusicWidget {
    public static final int CARD = 0, COMPACT = 1, TEXT = 2, COVER = 3, ICON = 4;
    private static final float MARGIN = 8.0F;

    public static float width() {
        switch (IcecoreLyricsStyle.look) {
            case COVER: return 52.0F;
            case ICON: return 26.0F;
            case COMPACT: return Math.max(110.0F, IcecoreLyricsStyle.widgetWidth * 0.85F);
            default: return IcecoreLyricsStyle.widgetWidth;
        }
    }

    public static float height() {
        switch (IcecoreLyricsStyle.look) {
            case COVER: return 52.0F;
            case ICON: return 26.0F;
            case COMPACT: return 30.0F;
            case TEXT: return IcecoreLyricsStyle.bar || IcecoreLyricsStyle.times ? 44.0F : 30.0F;
            default: return 52.0F;
        }
    }

    public static boolean visible() {
        IcecoreSongFade.update();
        if (IcecoreLyricsStyle.widget == 0 || IcecoreSongFade.visible() <= 0.0F) return false;
        return !IcecoreLyricsStyle.hidePaused || IcecoreMedia.playing();
    }

    /** Top-left corner of the card on a screen of this size. */
    public static float[] position(float screenWidth, float screenHeight) {
        float scale = IcecoreLyricsStyle.widgetScale;
        float w = width() * scale;
        float h = height() * scale;
        if (IcecoreLyricsStyle.widget == IcecoreLyricsStyle.OWN_PLACE) {
            return new float[] {IcecoreLyricsStyle.widgetX * Math.max(0.0F, screenWidth - w), IcecoreLyricsStyle.widgetY * Math.max(0.0F, screenHeight - h)};
        }
        int corner = Math.max(1, IcecoreLyricsStyle.widget);
        float x = corner == 2 || corner == 4 ? screenWidth - w - MARGIN : MARGIN;
        float y = corner >= 3 ? screenHeight - h - MARGIN : MARGIN;
        return new float[] {x, y};
    }

    public static void render(float x, float y, float scale, float opacity) {
        opacity *= IcecoreLyricsStyle.widgetOpacity;
        if (opacity <= 0.01F) return;
        float w = width() * scale;
        float h = height() * scale;
        int look = IcecoreLyricsStyle.look;
        float radius = Math.min(h / 2.0F, (look == ICON ? 13.0F : 10.0F) * IcecoreLyricsStyle.roundness * scale);
        float ground = opacity * IcecoreLyricsStyle.backgroundOpacity;
        if (ground > 0.01F) {
            if (IcecoreLyricsStyle.border) IcecoreMenuTheme.roundedRect(x - 0.5F, y - 0.5F, x + w + 0.5F, y + h + 0.5F, radius + 0.5F, withAlpha(0x4031566A, ground));
            int base = IcecoreLyricsStyle.background & 0xFFFFFF;
            IcecoreMenuTheme.gradientRect(x, y, x + w, y + h, radius, withAlpha(0xE6000000 | base, ground), withAlpha(0xEB000000 | mix(0xFF000000 | base, 0xFF000000, 0.25F) & 0xFFFFFF, ground), true);
        }
        IcecoreSongFade.update();
        if (look == ICON) {
            icon(x + w / 2.0F, y + h / 2.0F, scale, opacity);
            return;
        }
        if (look == COVER) {
            float art = 40.0F * scale;
            covers(x + 6.0F * scale, y + 6.0F * scale, art, scale, opacity);
            if (IcecoreLyricsStyle.bar) bar(x + 6.0F * scale, y + h - 4.0F * scale, art, 2.0F * scale, scale, opacity);
            return;
        }
        boolean compact = look == COMPACT;
        float textX;
        if (look == TEXT) {
            textX = x + 8.0F * scale;
        } else {
            float art = (compact ? 22.0F : 40.0F) * scale;
            float pad = (compact ? 4.0F : 6.0F) * scale;
            covers(x + pad, y + pad, art, scale, opacity);
            textX = x + pad + art + (compact ? 6.0F : 7.0F) * scale;
        }
        float textWidth = x + w - 8.0F * scale - textX;
        float titleY = compact ? (IcecoreLyricsStyle.artist ? 4.5F : 9.5F) : IcecoreLyricsStyle.artist ? 7.5F : 12.0F;
        float artistY = compact ? 15.0F : 18.5F;
        float part = IcecoreSongFade.part();
        if (part < 1.0F) names(IcecoreSongFade.oldTitle(), IcecoreSongFade.oldArtist(), textX - part * 8.0F * scale, y, titleY, artistY, textWidth, scale, compact, opacity * Math.max(0.0F, 1.0F - part * 2.0F));
        names(IcecoreSongFade.title(), IcecoreSongFade.artist(), textX + (1.0F - part) * 8.0F * scale, y, titleY, artistY, textWidth, scale, compact, opacity * Math.max(0.0F, part * 2.0F - 1.0F));
        if (compact) {
            if (IcecoreLyricsStyle.bar) bar(textX, y + h - 5.0F * scale, textWidth, 2.0F * scale, scale, opacity);
            return;
        }
        float barY = y + (look == TEXT ? 30.0F : 37.0F) * scale;
        if (IcecoreLyricsStyle.bar) bar(textX, barY, textWidth, 3.0F * scale, scale, opacity);
        if (IcecoreLyricsStyle.times) {
            String left = IcecoreMedia.playing() ? format(IcecoreSongFade.positionMs()) : "Paused";
            String right = format(IcecoreSongFade.durationMs());
            int color = withAlpha(IcecoreLyricsStyle.artistColor, opacity);
            float timeY = IcecoreLyricsStyle.bar ? barY + 4.5F * scale : barY - 1.0F * scale;
            IcecoreMenuTheme.drawStyled(left, textX, timeY, color, scale, 5.5F, IcecoreMenuTheme.FONT_MEDIUM);
            float rightWidth = IcecoreMenuTheme.measureStyled(right, scale, 5.5F, IcecoreMenuTheme.FONT_MEDIUM);
            IcecoreMenuTheme.drawStyled(right, textX + textWidth - rightWidth, timeY, color, scale, 5.5F, IcecoreMenuTheme.FONT_MEDIUM);
        }
    }

    /** The old cover fading out under the new one. */
    private static void covers(float artX, float artY, float art, float scale, float opacity) {
        int a = (int) (255 * opacity);
        float artPart = IcecoreMedia.artworkPart();
        if (artPart < 1.0F) cover(IcecoreMedia.oldArtworkTexture(), artX, artY, art, scale, opacity, a);
        cover(IcecoreMedia.artworkTexture(), artX, artY, art, scale, opacity * artPart, (int) (a * artPart));
    }

    private static void cover(int texture, float artX, float artY, float art, float scale, float opacity, int a) {
        if (a <= 2) return;
        if (texture != 0) {
            IcecoreMenuTheme.drawImage(texture, artX, artY, artX + art, artY + art, a);
        } else {
            IcecoreMenuTheme.gradientRect(artX, artY, artX + art, artY + art, Math.min(art / 2.0F, 7.0F * scale * IcecoreLyricsStyle.roundness), withAlpha(0xFF2A5F86, opacity), withAlpha(0xFF123049, opacity), true);
            IcecoreMenuTheme.drawLogo(artX + art * 0.2F, artY + art * 0.2F, art * 0.6F, a);
        }
    }

    private static void bar(float left, float top, float width, float tall, float scale, float opacity) {
        IcecoreMenuTheme.roundedRect(left, top, left + width, top + tall, tall / 2.0F, withAlpha(0x2EFFFFFF, opacity));
        if (IcecoreSongFade.durationMs() <= 0) return;
        float played = width * IcecoreSongFade.played();
        int[] colors = accent();
        if (played > 1.0F) IcecoreMenuTheme.gradientRect(left, top, left + played, top + tall, tall / 2.0F, withAlpha(colors[0], opacity), withAlpha(colors[1], opacity), false);
    }

    /** Start and end colour of the progress bar and the music icon. */
    private static int[] accent() {
        int mode = IcecoreLyricsStyle.accent;
        if (mode == 0) mode = IcecoreLyricsStyle.colorMode == 3 ? 2 : 1;
        if (mode == 2) return new int[] {mix(0xFFFFFFFF, IcecoreMedia.artworkColor(), 0.4F), IcecoreMedia.artworkColor()};
        if (mode == 3) return new int[] {mix(0xFFFFFFFF, IcecoreLyricsStyle.accentColor, 0.45F), IcecoreLyricsStyle.accentColor};
        return new int[] {0xFFA5EAFF, 0xFF55B8F5};
    }

    /** Resting heights of the equalizer bars, used while paused. */
    private static final float[] REST = {0.45F, 0.75F, 0.55F, 0.35F};
    private static final double[] SPEED = {1.0 / 170.0, 1.0 / 130.0, 1.0 / 210.0, 1.0 / 150.0};
    private static final double[] PHASE = {0.0, 1.9, 3.7, 5.1};

    /** Four rounded equalizer bars in the accent gradient: they dance while music plays and rest when it pauses. */
    private static void icon(float cx, float cy, float scale, float opacity) {
        int[] colors = accent();
        boolean playing = IcecoreMedia.playing();
        float fade = playing ? 1.0F : 0.7F;
        int top = withAlpha(colors[0], opacity * fade);
        int bottom = withAlpha(colors[1], opacity * fade);
        float barW = 2.6F * scale, gap = 1.8F * scale;
        float left = cx - (4 * barW + 3 * gap) / 2.0F;
        float lowest = 3.2F * scale, tallest = 13.0F * scale;
        long now = System.currentTimeMillis();
        for (int i = 0; i < 4; i++) {
            float part = REST[i];
            if (playing) {
                double wave = 0.6 * Math.sin(now * SPEED[i] + PHASE[i]) + 0.4 * Math.sin(now * SPEED[(i + 2) % 4] * 1.7 + PHASE[3 - i]);
                part = (float) (0.55 + 0.45 * wave);
            }
            float h = lowest + (tallest - lowest) * Math.max(0.0F, Math.min(1.0F, part));
            float x = left + i * (barW + gap);
            IcecoreMenuTheme.gradientRect(x, cy - h / 2.0F, x + barW, cy + h / 2.0F, barW / 2.0F, top, bottom, true);
        }
    }

    private static void names(String title, String artist, float textX, float y, float titleY, float artistY, float textWidth, float scale, boolean compact, float opacity) {
        if (opacity <= 0.02F) return;
        float titleSize = compact ? 7.0F : 7.5F;
        float artistSize = compact ? 6.0F : 6.5F;
        title = trim(title, titleSize, IcecoreMenuTheme.FONT_SEMIBOLD, textWidth / scale);
        IcecoreMenuTheme.drawStyled(title, textX, y + titleY * scale, withAlpha(IcecoreLyricsStyle.titleColor, opacity), scale, titleSize, IcecoreMenuTheme.FONT_SEMIBOLD);
        if (!IcecoreLyricsStyle.artist) return;
        artist = trim(artist, artistSize, IcecoreMenuTheme.FONT_REGULAR, textWidth / scale);
        IcecoreMenuTheme.drawStyled(artist, textX, y + artistY * scale, withAlpha(IcecoreLyricsStyle.artistColor, opacity), scale, artistSize, IcecoreMenuTheme.FONT_REGULAR);
    }

    private static String trim(String text, float size, int weight, float maxWidth) {
        if (text == null) return "";
        if (IcecoreMenuTheme.measureStyled(text, 1.0F, size, weight) <= maxWidth) return text;
        String cut = text;
        while (cut.length() > 1 && IcecoreMenuTheme.measureStyled(cut + "...", 1.0F, size, weight) > maxWidth) cut = cut.substring(0, cut.length() - 1);
        return cut + "...";
    }

    private static String format(long milliseconds) {
        long seconds = Math.max(0L, milliseconds / 1000L);
        return seconds / 60L + ":" + (seconds % 60L < 10L ? "0" : "") + seconds % 60L;
    }

    private static int withAlpha(int color, float alpha) {
        int a = (int) ((color >>> 24) * Math.max(0.0F, Math.min(1.0F, alpha)));
        return a << 24 | color & 0xFFFFFF;
    }

    private static int mix(int from, int to, float amount) {
        int result = 0;
        for (int shift = 0; shift <= 24; shift += 8) {
            int a = from >>> shift & 255, b = to >>> shift & 255;
            result |= Math.round(a + (b - a) * amount) << shift;
        }
        return result;
    }

    private IcecoreMusicWidget() {
    }
}
