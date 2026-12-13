package dev.icecore.client.mods;

import javax.imageio.ImageIO;
import java.awt.Font;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.font.TextAttribute;
import java.awt.image.BufferedImage;
import java.io.InputStream;
import java.util.ArrayDeque;
import java.util.Collections;

/** The ICECORE logo while the game loads. Uses no game fonts or textures, as they are not there yet. */
public final class IcecoreLoading {
    public static final int BACKGROUND = 0xFF07111D;
    private static final int LOGO = 320;
    private static final IcecoreMap.Picture[] BARS = new IcecoreMap.Picture[3];
    private static IcecoreMap.Picture name, glow;
    private static boolean ready, broken;
    private static long startedAt, lastAt;

    private static void prepare() {
        ready = true;
        try (InputStream input = IcecoreLoading.class.getResourceAsStream("/assets/icecore/textures/gui/icemedia-logo.png")) {
            BufferedImage source = ImageIO.read(input);
            BufferedImage logo = new BufferedImage(LOGO, LOGO, BufferedImage.TYPE_INT_ARGB);
            Graphics2D graphics = logo.createGraphics();
            graphics.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
            graphics.drawImage(source, 0, 0, LOGO, LOGO, null);
            graphics.dispose();
            int[] pixels = logo.getRGB(0, 0, LOGO, LOGO, null, 0, LOGO);
            // The logo is three separate bars; each of them moves on its own.
            int found = 0;
            for (int x = 0; x < LOGO && found < 3; x++) {
                for (int y = 0; y < LOGO && found < 3; y++) {
                    if (pixels[y * LOGO + x] >>> 24 < 60) continue;
                    BARS[found] = picture("loading_bar" + found, LOGO, LOGO);
                    take(pixels, x, y, BARS[found].argb);
                    found++;
                }
            }
            glow = picture("loading_glow", 128, 128);
            for (int index = 0; index < glow.argb.length; index++) {
                double away = Math.hypot((index & 127) - 63.5, (index >> 7) - 63.5) / 63.5;
                glow.argb[index] = (int) (Math.pow(Math.max(0.0, 1.0 - away), 2.2) * 150.0) << 24 | 0x4FB9F5;
            }
            name = picture("loading_name", 640, 96);
            BufferedImage text = new BufferedImage(640, 96, BufferedImage.TYPE_INT_ARGB);
            graphics = text.createGraphics();
            graphics.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
            Font font;
            try (InputStream file = IcecoreLoading.class.getResourceAsStream("/assets/icecore/fonts/Poppins-SemiBold.ttf")) {
                font = Font.createFont(Font.TRUETYPE_FONT, file).deriveFont(64.0F).deriveFont(Collections.singletonMap(TextAttribute.TRACKING, 0.28F));
            }
            graphics.setFont(font);
            graphics.setColor(java.awt.Color.WHITE);
            // The last letter has empty space after it too.
            graphics.drawString("ICECORE", (640 - graphics.getFontMetrics().stringWidth("ICECORE") + 18) / 2, 71);
            graphics.dispose();
            text.getRGB(0, 0, 640, 96, name.argb, 0, 640);
        } catch (Throwable error) {
            System.out.println("[ICECORE] Loading screen failed: " + error);
            broken = true;
        }
    }

    private static IcecoreMap.Picture picture(String name, int width, int height) {
        IcecoreMap.Picture picture = new IcecoreMap.Picture(name);
        picture.argb = new int[width * height];
        picture.width = width;
        picture.height = height;
        picture.dirty = true;
        picture.smooth = true;
        return picture;
    }

    /** Moves everything that hangs together from one picture to another. */
    private static void take(int[] from, int x, int y, int[] to) {
        ArrayDeque<Integer> open = new ArrayDeque<Integer>();
        open.add(y * LOGO + x);
        while (!open.isEmpty()) {
            int at = open.poll();
            if (from[at] >>> 24 == 0) continue;
            to[at] = from[at];
            from[at] = 0;
            int column = at % LOGO;
            if (column > 0) open.add(at - 1);
            if (column < LOGO - 1) open.add(at + 1);
            if (at >= LOGO) open.add(at - LOGO);
            if (at < from.length - LOGO) open.add(at + LOGO);
        }
    }

    private static float soft(double part) {
        part = Math.max(0.0, Math.min(1.0, part));
        return (float) (1.0 - Math.pow(1.0 - part, 3.0));
    }

    /** Everything but the background. A still picture has no time to move, so it starts at its end. */
    public static void draw(IcecoreHud.Canvas canvas, int width, int height, float progress, float alpha, boolean still) {
        if (!ready) prepare();
        long now = System.currentTimeMillis();
        if (now - lastAt > 2000L) startedAt = now;
        lastAt = now;
        double time = still ? 10.0 : (now - startedAt) / 1000.0;
        if (alpha <= 0.01F) return;
        float size = Math.min(width, height) * 0.34F;
        float left = (width - size) / 2.0F, top = height * 0.44F - size * 0.58F;
        if (!broken) {
            // Snow, always the same flakes on their way down.
            for (int flake = 0; flake < 46; flake++) {
                double speed = 0.03 + flake % 7 * 0.011, place = (flake * 0.618034 + time * speed) % 1.0;
                double x = (flake * 0.7548777) % 1.0 + Math.sin(time * 0.6 + flake) * 0.012;
                int strong = (int) (alpha * soft(time) * (26 + flake % 5 * 14) * Math.sin(place * Math.PI));
                if (strong <= 2) continue;
                canvas.begin((float) (x * width), (float) (place * height), 0.5F + flake % 3 * 0.35F);
                canvas.rect(-1, -1, 1, 1, strong << 24 | 0xCDEFFF);
                canvas.end();
            }
            float breath = 1.0F + 0.07F * (float) Math.sin(time * 2.1), wide = size * 2.1F * breath;
            canvas.picture(glow, (width - wide) / 2.0F, top + size / 2.0F - wide / 2.0F, wide, wide, alpha * soft(time) * 0.85F);
            for (int bar = 0; bar < 3; bar++) {
                if (BARS[bar] == null) continue;
                float in = soft((time - bar * 0.13) / 0.8);
                // Up and down one after another, along the slant of the bars.
                float wave = still ? 0.0F : (float) Math.sin(time * 3.0 - bar * 0.85) * 0.035F * in;
                float move = (1.0F - in) * 0.35F + wave;
                canvas.picture(BARS[bar], left - move * size * 0.34F, top + move * size, size, size, alpha * in);
            }
            float tall = size * 0.23F, long_ = tall * 640.0F / 96.0F;
            canvas.picture(name, (width - long_) / 2.0F, top + size * 1.08F + (1.0F - soft((time - 0.45) / 0.8)) * size * 0.08F, long_, tall, alpha * soft((time - 0.45) / 0.8));
        }
        if (progress < 0.0F) return;
        float bar = Math.max(80.0F, width * 0.26F), y = top + size * 1.46F, scale = 0.5F;
        int half = Math.round(bar / 2.0F / scale), end = Math.round(half * 2.0F * Math.max(0.0F, Math.min(1.0F, progress)));
        canvas.begin(width / 2.0F, y, scale);
        line(canvas, -half, half, alpha(0xFF16283A, alpha));
        if (end > 2) line(canvas, -half, -half + end, alpha(0xFF6CC8FF, alpha));
        // A light that runs along what is done.
        int shine = -half + (int) ((time * 0.55 % 1.0) * (half * 2 + 40)) - 20;
        for (int part = 0; part < 20; part++) {
            int x = shine + part * 2;
            if (x > -half && x + 2 < -half + end - 1) canvas.rect(x, -2, x + 2, 2, alpha((int) (150 * Math.sin(part / 19.0 * Math.PI)) << 24 | 0xFFFFFF, alpha));
        }
        canvas.end();
    }

    private static void line(IcecoreHud.Canvas canvas, int left, int right, int color) {
        canvas.rect(left + 1, -3, right - 1, -2, color);
        canvas.rect(left, -2, right, 2, color);
        canvas.rect(left + 1, 2, right - 1, 3, color);
    }

    private static int alpha(int color, float alpha) {
        return Math.round((color >>> 24) * alpha) << 24 | color & 0xFFFFFF;
    }

    private IcecoreLoading() {
    }
}
