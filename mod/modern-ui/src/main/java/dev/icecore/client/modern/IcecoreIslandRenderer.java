package dev.icecore.client.modern;

import dev.icecore.client.media.IcecoreIsland;
import dev.icecore.client.ui.IcecoreMenuTheme;

import java.awt.AlphaComposite;
import java.awt.BasicStroke;
import java.awt.Color;
import java.awt.Composite;
import java.awt.Graphics2D;
import java.awt.LinearGradientPaint;
import java.awt.RenderingHints;
import java.awt.Shape;
import java.awt.geom.AffineTransform;
import java.awt.geom.Ellipse2D;
import java.awt.geom.Line2D;
import java.awt.geom.Path2D;
import java.awt.geom.PathIterator;
import java.awt.geom.Point2D;
import java.awt.geom.Rectangle2D;
import java.awt.geom.RoundRectangle2D;
import java.awt.image.BufferedImage;
import java.awt.image.DataBufferInt;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * The launcher's island drawn in the game, the same as in the launcher (index.html and island.ts): a black pill that
 * springs open with "thinking" dots, then grows to the words, which come up letter by letter out of a soft blur. It is
 * painted in launcher pixels; the HUD layer scales that to the game.
 */
public final class IcecoreIslandRenderer {
    /** Room for the biggest pill and its shadow, in launcher pixels. */
    public static final float AREA_W = 600.0F;
    public static final float AREA_H = 230.0F;
    /** Where the pill hangs from the top of that room. */
    private static final float TOP = 6.0F;
    private static final float IDLE_W = 92.0F, IDLE_H = 26.0F;
    private static final float MAX_W = 520.0F;
    private static final float WORDS_W = 340.0F;
    /** The launcher's spring: linear(0, .045 2.5%, .17 6%, ...). */
    private static final float[] SPRING_T = {0.0F, 0.025F, 0.06F, 0.11F, 0.17F, 0.23F, 0.29F, 0.35F, 0.42F, 0.49F, 0.57F, 0.68F, 0.80F, 1.0F};
    private static final float[] SPRING_V = {0.0F, 0.045F, 0.17F, 0.38F, 0.62F, 0.8F, 0.91F, 0.975F, 1.012F, 1.024F, 1.02F, 1.008F, 1.001F, 1.0F};

    private IcecoreIslandRenderer() {
    }

    // ---- Timing curves

    private static float clamp(float value) {
        return value < 0.0F ? 0.0F : value > 1.0F ? 1.0F : value;
    }

    private static float spring(float t) {
        t = clamp(t);
        for (int index = 1; index < SPRING_T.length; index++) {
            if (t <= SPRING_T[index]) {
                float part = (t - SPRING_T[index - 1]) / (SPRING_T[index] - SPRING_T[index - 1]);
                return SPRING_V[index - 1] + (SPRING_V[index] - SPRING_V[index - 1]) * part;
            }
        }
        return 1.0F;
    }

    /** CSS cubic-bezier(x1, y1, x2, y2) at time t. */
    private static float bezier(float x1, float y1, float x2, float y2, float t) {
        t = clamp(t);
        if (t == 0.0F || t == 1.0F) return t;
        float u = t;
        for (int step = 0; step < 8; step++) {
            float x = curve(x1, x2, u) - t;
            float slope = slope(x1, x2, u);
            if (Math.abs(x) < 1e-4F) break;
            if (Math.abs(slope) < 1e-6F) break;
            u = clamp(u - x / slope);
        }
        return curve(y1, y2, u);
    }

    private static float curve(float p1, float p2, float u) {
        float v = 1.0F - u;
        return 3.0F * v * v * u * p1 + 3.0F * v * u * u * p2 + u * u * u;
    }

    private static float slope(float p1, float p2, float u) {
        float v = 1.0F - u;
        return 3.0F * v * v * p1 + 6.0F * v * u * (p2 - p1) + 3.0F * u * u * (1.0F - p2);
    }

    private static float easeInOut(float t) {
        return bezier(0.42F, 0.0F, 0.58F, 1.0F, t);
    }

    /** A looping CSS animation with keyframes at 0, 50 % and 100 % going a → b → a, ease-in-out on each half. */
    private static float pulse(long age, float period, float a, float b) {
        float t = (float) ((age % (long) period + (long) period) % (long) period) / period;
        return t < 0.5F ? a + (b - a) * easeInOut(t * 2.0F) : b + (a - b) * easeInOut((t - 0.5F) * 2.0F);
    }

    // ---- Words, laid out like the launcher's .island-row

    private static final class Line {
        final String text;
        final float size;
        final int weight;
        final int color;
        final float spacing;
        float x, y, height;
        /** When its first letter starts to show, after the start of typing; -1 for lines that are not typed. */
        float delay = -1.0F;
        float gap;

        Line(String text, float size, int weight, int color, float spacing) {
            this.text = text;
            this.size = size;
            this.weight = weight;
            this.color = color;
            this.spacing = spacing;
        }
    }

    private static final class Layout {
        int id;
        long at;
        final List<Line> lines = new ArrayList<Line>();
        float leadSize, rowWidth, rowHeight, width, height;
    }

    private static Layout layout;

    private static float measure(String text, float size, int weight, float spacing) {
        return spacing == 0.0F ? IcecoreMenuTheme.measureStyled(text, 1.0F, size, weight) : IcecoreMenuTheme.widthStyled(text, 1.0F, size, spacing, weight);
    }

    private static List<String> wrap(String text, float size, int weight, float most) {
        List<String> result = new ArrayList<String>();
        StringBuilder line = new StringBuilder();
        for (String word : text.split(" ")) {
            String tried = line.length() == 0 ? word : line + " " + word;
            if (line.length() > 0 && measure(tried, size, weight, 0.0F) > most) {
                result.add(line.toString());
                line.setLength(0);
                line.append(word);
            } else {
                line.setLength(0);
                line.append(tried);
            }
        }
        if (line.length() > 0) result.add(line.toString());
        return result;
    }

    private static String ellipsis(String text, float size, int weight, float most) {
        if (measure(text, size, weight, 0.0F) <= most) return text;
        String cut = text;
        while (cut.length() > 1 && measure(cut + "…", size, weight, 0.0F) > most) cut = cut.substring(0, cut.length() - 1);
        return cut.trim() + "…";
    }

    private static Layout layout(IcecoreIsland.Message message) {
        Layout kept = layout;
        if (kept != null && kept.id == message.id && kept.at == message.at) return kept;
        Layout made = new Layout();
        made.id = message.id;
        made.at = message.at;
        boolean info = "info".equals(message.kind);
        made.leadSize = info ? 26.0F : 34.0F;
        List<Line> words = made.lines;
        // Small heading: the island's name, or what kind of thing it is.
        if ("achievement".equals(message.kind)) words.add(new Line("ACHIEVEMENT UNLOCKED", 9.5F, IcecoreMenuTheme.FONT_SEMIBOLD, 0xFFFFD166, 0.95F));
        else if ("quest".equals(message.kind)) words.add(new Line("QUEST COMPLETE", 9.5F, IcecoreMenuTheme.FONT_SEMIBOLD, 0xFF8FF5B5, 0.95F));
        else if (!message.name.isEmpty()) words.add(new Line(message.name.toUpperCase(Locale.ROOT), 9.5F, IcecoreMenuTheme.FONT_SEMIBOLD, mix(message.light, 0xFFFFFFFF, 0.8F), 0.57F));
        for (Line small : words) small.height = 9.5F * 1.2F;
        // The title: one line that ends in "…", or for "info" as many lines as it needs.
        List<Line> typed = new ArrayList<Line>();
        if (info) {
            for (String part : wrap(message.title, 12.5F, IcecoreMenuTheme.FONT_SEMIBOLD, WORDS_W)) {
                Line line = new Line(part, 12.5F, IcecoreMenuTheme.FONT_SEMIBOLD, 0xFFFFFFFF, 0.0F);
                line.height = 12.5F * 1.35F;
                typed.add(line);
            }
        } else {
            Line line = new Line(ellipsis(message.title, 13.5F, IcecoreMenuTheme.FONT_SEMIBOLD, WORDS_W), 13.5F, IcecoreMenuTheme.FONT_SEMIBOLD, 0xFFFFFFFF, 0.0F);
            line.height = 13.5F * 1.25F;
            typed.add(line);
        }
        int firstText = typed.size();
        if (!message.text.isEmpty()) {
            for (String part : wrap(message.text, 12.0F, IcecoreMenuTheme.FONT_MEDIUM, WORDS_W)) {
                Line line = new Line(part, 12.0F, IcecoreMenuTheme.FONT_MEDIUM, 0xFFB6C2CF, 0.0F);
                line.height = 12.0F * 1.35F;
                typed.add(line);
            }
        }
        words.addAll(typed);
        // The letters come one after another: about a second for the whole message, a short pause between title and text.
        int total = message.title.length() + message.text.length();
        float gap = Math.max(8.0F, Math.min(24.0F, 1100.0F / Math.max(1, total)));
        float delay = 0.0F;
        for (int index = 0; index < typed.size(); index++) {
            Line line = typed.get(index);
            line.delay = delay;
            line.gap = gap;
            delay += line.text.length() * gap;
            // A wrapped line goes on with the same sentence; the space between them was a letter too.
            boolean endsPart = index == firstText - 1 || index == typed.size() - 1;
            delay += endsPart ? 90.0F : gap;
        }
        float wordsWidth = 0.0F, wordsHeight = 0.0F;
        for (int index = 0; index < words.size(); index++) {
            Line line = words.get(index);
            wordsWidth = Math.max(wordsWidth, measure(line.text, line.size, line.weight, line.spacing));
            // The grid has 1px between the small heading, the title and the text.
            boolean newItem = index == 0 || line.size != words.get(index - 1).size;
            wordsHeight += (index > 0 && newItem ? 1.0F : 0.0F) + line.height;
        }
        wordsWidth = Math.min(WORDS_W, wordsWidth);
        made.rowWidth = made.leadSize + 11.0F + wordsWidth;
        made.rowHeight = Math.max(made.leadSize, wordsHeight);
        made.width = Math.min((float) Math.ceil(made.rowWidth) + 38.0F, MAX_W);
        made.height = Math.max(52.0F, (float) Math.ceil(made.rowHeight) + 18.0F);
        // Where each line sits, from the left of the words and the top of the row.
        float y = (made.rowHeight - wordsHeight) / 2.0F;
        for (int index = 0; index < words.size(); index++) {
            Line line = words.get(index);
            boolean newItem = index == 0 || line.size != words.get(index - 1).size;
            if (index > 0 && newItem) y += 1.0F;
            line.x = made.leadSize + 11.0F;
            line.y = y;
            y += line.height;
        }
        layout = made;
        return made;
    }

    // ---- The pill's size over time

    /** The size a change had reached when the next one started is what the next one grows from. */
    private static float[] sizeAt(IcecoreIsland.Message message, Layout row, long now) {
        // Each change starts from where the previous one was at that moment, as CSS transitions do.
        boolean achievement = "achievement".equals(message.kind);
        long[] starts = {message.at, message.thinking || achievement ? message.rowAt() : Long.MAX_VALUE, message.endAt != 0L ? message.goneAt() : Long.MAX_VALUE};
        float[][] targets = {
            {message.thinking ? 96.0F : achievement ? 58.0F : row.width, message.thinking ? 40.0F : achievement ? 58.0F : row.height},
            {row.width, row.height},
            {IDLE_W, IDLE_H},
        };
        float w = IDLE_W, h = IDLE_H;
        for (int index = 0; index < starts.length; index++) {
            if (starts[index] == Long.MAX_VALUE || now < starts[index]) continue;
            long next = Long.MAX_VALUE;
            for (int later = index + 1; later < starts.length; later++) if (starts[later] != Long.MAX_VALUE) { next = Math.min(next, starts[later]); break; }
            long until = Math.min(now, next);
            float t = message.calm ? 1.0F : spring((until - starts[index]) / 720.0F);
            w = w + (targets[index][0] - w) * t;
            h = h + (targets[index][1] - h) * t;
        }
        return new float[] {w, h};
    }

    // ---- How the content (.island-content) shows and hides

    /** Opacity, blur, scale and lift of content shown at showAt and hidden at hideAt (0: still shown). Null when gone. */
    private static float[] content(long now, long showAt, long hideAt, boolean calm) {
        if (now < showAt) return null;
        float in = (now - showAt);
        float opacity = calm ? 1.0F : bezier(0.3F, 0.7F, 0.3F, 1.0F, in / 380.0F);
        float sharp = calm ? 1.0F : bezier(0.3F, 0.7F, 0.3F, 1.0F, in / 450.0F);
        float grow = calm ? 1.0F : spring(in / 550.0F);
        if (hideAt != 0L && now >= hideAt) {
            float out = now - hideAt;
            if (calm || out >= 300.0F) return null;
            float leave = bezier(0.3F, 0.7F, 0.3F, 1.0F, out / 220.0F);
            opacity *= 1.0F - leave;
            sharp *= 1.0F - leave;
            grow *= 1.0F - bezier(0.3F, 0.7F, 0.3F, 1.0F, out / 300.0F);
            if (opacity <= 0.003F) return null;
        }
        float scale = 0.96F + 0.04F * grow;
        float lift = 2.0F * (1.0F - grow);
        return new float[] {clamp(opacity), 6.0F * (1.0F - clamp(sharp)), scale, lift};
    }

    // ---- Painting

    /** Pictures kept between frames, so painting does not make new ones all the time. */
    private static final java.util.Map<String, BufferedImage> POOL = new java.util.HashMap<String, BufferedImage>();

    private static BufferedImage pooled(String slot, int width, int height) {
        BufferedImage image = POOL.get(slot);
        if (image == null || image.getWidth() != width || image.getHeight() != height) {
            image = new BufferedImage(width, height, BufferedImage.TYPE_INT_ARGB_PRE);
            POOL.put(slot, image);
        } else {
            java.util.Arrays.fill(((DataBufferInt) image.getRaster().getDataBuffer()).getData(), 0);
        }
        return image;
    }

    /**
     * Pictures of the content, one for each amount of blur, blurred and put together at the end. A blurred one is
     * painted smaller (it is soft anyway), which keeps the blur cheap enough for every frame.
     */
    private static final class Layers {
        static final float[] SIGMAS = {0.0F, 0.75F, 1.5F, 2.25F, 3.0F, 4.0F, 5.0F, 6.0F, 7.5F, 9.0F, 13.0F, 17.0F};
        final String name;
        final BufferedImage[] images = new BufferedImage[SIGMAS.length];
        final Graphics2D[] graphics = new Graphics2D[SIGMAS.length];
        final float[] shrink = new float[SIGMAS.length];
        final int[] lefts = new int[SIGMAS.length], tops = new int[SIGMAS.length];
        final AffineTransform base;
        final Rectangle2D box;
        final float device;
        final RenderingHints hints;

        Layers(String name, AffineTransform base, Rectangle2D area, RenderingHints hints) {
            this.name = name;
            this.base = base;
            this.hints = hints;
            device = (float) Math.sqrt(Math.abs(base.getDeterminant()));
            box = base.createTransformedShape(area).getBounds2D();
        }

        /** The picture for this much blur (in launcher pixels), already placed like the island. */
        Graphics2D at(float sigma) {
            int best = 0;
            for (int index = 1; index < SIGMAS.length; index++) if (Math.abs(SIGMAS[index] - sigma) < Math.abs(SIGMAS[best] - sigma)) best = index;
            if (graphics[best] == null) {
                float blur = SIGMAS[best] * device;
                // About two pixels of blur in the small picture; never smaller than an eighth.
                float factor = blur <= 1.5F ? 1.0F : Math.max(0.125F, 1.5F / blur);
                int pad = (int) Math.ceil(blur * 3.0F);
                int left = (int) Math.floor(box.getX()) - pad, top = (int) Math.floor(box.getY()) - pad;
                int width = Math.max(1, Math.min(4096, (int) Math.ceil((box.getWidth() + pad * 2 + 2) * factor)));
                int height = Math.max(1, Math.min(4096, (int) Math.ceil((box.getHeight() + pad * 2 + 2) * factor)));
                images[best] = pooled(name + best, width, height);
                shrink[best] = factor;
                lefts[best] = left;
                tops[best] = top;
                Graphics2D made = images[best].createGraphics();
                made.setRenderingHints(hints);
                made.scale(factor, factor);
                made.translate(-left, -top);
                made.transform(base);
                graphics[best] = made;
            }
            return graphics[best];
        }

        void finish(Graphics2D target, Shape clip) {
            AffineTransform place = target.getTransform();
            Shape before = target.getClip();
            if (clip != null) target.clip(clip);
            target.setTransform(new AffineTransform());
            Object smoothing = target.getRenderingHint(RenderingHints.KEY_INTERPOLATION);
            target.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
            // The most blurred first, the sharp one last on top.
            for (int index = images.length - 1; index >= 0; index--) {
                if (images[index] == null) continue;
                graphics[index].dispose();
                BufferedImage image = images[index];
                int radius = Math.round(SIGMAS[index] * device * shrink[index]);
                if (radius > 0) blur(((DataBufferInt) image.getRaster().getDataBuffer()).getData(), image.getWidth(), image.getHeight(), radius);
                if (shrink[index] == 1.0F) target.drawImage(image, lefts[index], tops[index], null);
                else target.drawImage(image, lefts[index], tops[index], Math.round(image.getWidth() / shrink[index]), Math.round(image.getHeight() / shrink[index]), null);
            }
            if (smoothing != null) target.setRenderingHint(RenderingHints.KEY_INTERPOLATION, smoothing);
            target.setTransform(place);
            target.setClip(before);
        }
    }

    private static int[] scratch = new int[0];

    /** Close to a Gaussian blur with this standard deviation: three box blurs each way, only where something is drawn. */
    private static void blur(int[] pixels, int width, int height, int radius) {
        // The part that has anything in it, grown by how far the blur reaches.
        int minX = width, minY = height, maxX = -1, maxY = -1;
        for (int y = 0; y < height; y++) {
            int row = y * width;
            for (int x = 0; x < width; x++) {
                if (pixels[row + x] == 0) continue;
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                maxY = y;
            }
        }
        if (maxX < 0) return;
        int reach = radius * 3 + 1;
        minX = Math.max(0, minX - reach);
        minY = Math.max(0, minY - reach);
        maxX = Math.min(width - 1, maxX + reach);
        maxY = Math.min(height - 1, maxY + reach);
        if (scratch.length < pixels.length) scratch = new int[pixels.length];
        int[] other = scratch;
        for (int pass = 0; pass < 3; pass++) {
            box(pixels, other, width, minX, minY, maxX, maxY, radius, true);
            box(other, pixels, width, minX, minY, maxX, maxY, radius, false);
        }
    }

    private static void box(int[] from, int[] to, int width, int minX, int minY, int maxX, int maxY, int radius, boolean across) {
        int firstLine = across ? minY : minX, lastLine = across ? maxY : maxX;
        int start0 = across ? minX : minY, length = (across ? maxX - minX : maxY - minY) + 1;
        int step = across ? 1 : width;
        // Dividing by the window is multiplying by its inverse, in 16.16 fixed point.
        int inverse = (1 << 16) / (radius * 2 + 1);
        for (int line = firstLine; line <= lastLine; line++) {
            int start = across ? line * width + start0 : start0 * width + line;
            int a = 0, r = 0, g = 0, b = 0;
            for (int index = 0; index <= radius && index < length; index++) {
                int pixel = from[start + index * step];
                a += pixel >>> 24; r += pixel >> 16 & 255; g += pixel >> 8 & 255; b += pixel & 255;
            }
            for (int index = 0; index < length; index++) {
                to[start + index * step] = (a * inverse >>> 16) << 24 | (r * inverse >>> 16) << 16 | (g * inverse >>> 16) << 8 | (b * inverse >>> 16);
                int out = index - radius, in = index + radius + 1;
                if (out >= 0) {
                    int pixel = from[start + out * step];
                    a -= pixel >>> 24; r -= pixel >> 16 & 255; g -= pixel >> 8 & 255; b -= pixel & 255;
                }
                if (in < length) {
                    int pixel = from[start + in * step];
                    a += pixel >>> 24; r += pixel >> 16 & 255; g += pixel >> 8 & 255; b += pixel & 255;
                }
            }
        }
    }

    private static int mix(int a, int b, float amountOfA) {
        float k = clamp(amountOfA);
        int ar = a >> 16 & 255, ag = a >> 8 & 255, ab = a & 255, aa = a >>> 24;
        int br = b >> 16 & 255, bg = b >> 8 & 255, bb = b & 255, ba = b >>> 24;
        return Math.round(aa * k + ba * (1 - k)) << 24 | Math.round(ar * k + br * (1 - k)) << 16 | Math.round(ag * k + bg * (1 - k)) << 8 | Math.round(ab * k + bb * (1 - k));
    }

    private static Color color(int argb, float alpha) {
        int a = Math.round((argb >>> 24) * clamp(alpha));
        return new Color(argb >> 16 & 255, argb >> 8 & 255, argb & 255, a);
    }

    /** How far the island has come down (0 is in place, 1 is out of sight above) and how much it shows. */
    private static float[] slide(IcecoreIsland.Message message, long now, float height) {
        float down = message.calm ? 1.0F : spring((now - message.at) / 720.0F);
        float shown = message.calm ? 1.0F : clamp((now - message.at) / 350.0F);
        if (message.endAt != 0L) {
            long gone = message.goneAt();
            float up = message.calm ? (now >= gone ? 1.0F : 0.0F) : bezier(0.55F, 0.0F, 0.8F, 0.2F, (now - gone - 180L) / 480.0F);
            down *= 1.0F - up;
            shown *= 1.0F - clamp((now - gone - 300L) / 350.0F);
        }
        return new float[] {-(height + TOP + 40.0F) * (1.0F - down), clamp(shown)};
    }

    /** How wide the pill was when it was last painted, in launcher pixels. */
    public static volatile float shownWidth = IDLE_W;
    /** How tall, in launcher pixels. */
    public static volatile float shownHeight = 40.0F;

    /** Paints the island as it is at this moment; the HUD layer has scaled launcher pixels to the game already. */
    public static void paint(IcecoreIsland.Message message) {
        Graphics2D target = IcecoreMenuTheme.graphics();
        if (target == null || message == null) return;
        long now = System.currentTimeMillis();
        Layout row = layout(message);
        float[] size = sizeAt(message, row, now);
        float w = size[0], h = size[1];
        shownWidth = w;
        shownHeight = h;
        float[] slide = slide(message, now, h);
        float alpha = slide[1];
        if (alpha <= 0.003F) return;
        float left = AREA_W / 2.0F - w / 2.0F, top = TOP + slide[0];
        RoundRectangle2D.Float pill = new RoundRectangle2D.Float(left, top, w, h, h, h);
        boolean ai = "ai".equals(message.kind);
        Composite before = target.getComposite();
        target.setComposite(AlphaComposite.getInstance(AlphaComposite.SRC_OVER, alpha));
        RenderingHints hints = target.getRenderingHints();

        // Shadow under it (0 10px 34px #000a) and the glow of an answer around it.
        Layers outside = new Layers("out", target.getTransform(), new Rectangle2D.Float(left, top, w, h + 10.0F), hints);
        Graphics2D shadow = outside.at(17.0F);
        shadow.setColor(new Color(0, 0, 0, 170));
        shadow.fill(new RoundRectangle2D.Float(left, top + 10.0F, w, h, h, h));
        int glow = "achievement".equals(message.kind) ? 0xFFFFD166 : message.deep;
        float glowAlpha = ai ? 0.24F : "achievement".equals(message.kind) ? 0.19F : "message".equals(message.kind) || "friend".equals(message.kind) ? 0.22F : 0.0F;
        if (glowAlpha > 0.0F) {
            Graphics2D halo = outside.at(13.0F);
            halo.setColor(color(glow, glowAlpha));
            halo.fill(pill);
        }
        outside.finish(target, null);

        // The pill.
        target.setColor(Color.BLACK);
        target.fill(pill);

        // What is inside, cut to the pill.
        Layers inside = new Layers("in", target.getTransform(), new Rectangle2D.Float(left, top, w, h), hints);
        float middleX = AREA_W / 2.0F, middleY = top + h / 2.0F;
        if (message.thinking) {
            long showAt = message.at + 60L, hideAt = message.at + 60L + (message.calm ? 100L : 800L);
            float[] state = content(now, showAt, hideAt, message.calm);
            if (state != null) thinking(inside, message, state, middleX, middleY, now);
        }
        float[] words = content(now, message.wordsAt(), message.endAt, message.calm);
        if (words != null) row(inside, message, row, words, middleX, middleY, now);
        inside.finish(target, pill);

        // Edge: a faint line all round, a lighter one at the top, and for answers the ring with its turning light.
        target.setStroke(new BasicStroke(1.0F));
        target.setColor(new Color(255, 255, 255, 0x10));
        target.draw(new Line2D.Float(left + h / 2.0F, top + 1.5F, left + w - h / 2.0F, top + 1.5F));
        target.setColor(new Color(255, 255, 255, 0x14));
        target.draw(new RoundRectangle2D.Float(left + 0.5F, top + 0.5F, w - 1.0F, h - 1.0F, h - 1.0F, h - 1.0F));
        if (ai) {
            target.setColor(color(message.deep, 0.22F));
            target.draw(new RoundRectangle2D.Float(left + 1.5F, top + 1.5F, w - 3.0F, h - 3.0F, h - 3.0F, h - 3.0F));
            float ring = message.calm ? 1.0F : clamp((now - message.at) / 300.0F);
            if (message.endAt != 0L) ring *= 1.0F - clamp((now - message.goneAt()) / 300.0F);
            turningLight(target, new RoundRectangle2D.Float(left + 0.5F, top + 0.5F, w - 1.0F, h - 1.0F, h - 1.0F, h - 1.0F), message.light, (now % 2400L) / 2400.0F * 360.0F, ring);
        }
        target.setComposite(before);
    }

    /**
     * The island coming over from the launcher: its resting pill (the small sparkle and the gliding line) drops in from
     * the top a moment after it left the launcher, stays a little, then goes up out of sight until it has something to say.
     */
    public static void paintArrival(long age, int light, int deep) {
        Graphics2D target = IcecoreMenuTheme.graphics();
        if (target == null) return;
        long since = age - 250L;
        if (since < 0L) return;
        float w = IDLE_W, h = IDLE_H;
        shownWidth = w;
        float down = spring(since / 720.0F);
        float up = bezier(0.55F, 0.0F, 0.8F, 0.2F, (since - 1900L) / 480.0F);
        float alpha = clamp(since / 350.0F) * (1.0F - clamp((since - 2000L) / 350.0F));
        if (alpha <= 0.003F) return;
        float top = TOP - (h + TOP + 40.0F) * (1.0F - down * (1.0F - up));
        float left = AREA_W / 2.0F - w / 2.0F;
        RoundRectangle2D.Float pill = new RoundRectangle2D.Float(left, top, w, h, h, h);
        Composite before = target.getComposite();
        target.setComposite(AlphaComposite.getInstance(AlphaComposite.SRC_OVER, alpha));
        RenderingHints hints = target.getRenderingHints();
        Layers outside = new Layers("out", target.getTransform(), new Rectangle2D.Float(left, top, w, h + 10.0F), hints);
        Graphics2D shadow = outside.at(17.0F);
        shadow.setColor(new Color(0, 0, 0, 170));
        shadow.fill(new RoundRectangle2D.Float(left, top + 10.0F, w, h, h, h));
        outside.finish(target, null);
        target.setColor(Color.BLACK);
        target.fill(pill);
        // Inside: the small sparkle, 8px, then the line that slowly stretches and fades (island-idle-glide).
        Layers inside = new Layers("in", target.getTransform(), new Rectangle2D.Float(left, top, w, h), hints);
        float[] still = {1.0F, 0.0F, 1.0F, 0.0F};
        float middleX = AREA_W / 2.0F, middleY = top + h / 2.0F;
        float startX = middleX - (16.0F + 8.0F + 34.0F) / 2.0F;
        spark(inside, still, middleX, middleY, startX + 8.0F, middleY, 16.0F, since, "breathe", light, deep, 1.0F);
        float t = (float) (since % 4200L) / 4200.0F;
        float glide = t < 0.5F ? bezier(0.45F, 0.0F, 0.55F, 1.0F, t * 2.0F) : 1.0F - bezier(0.45F, 0.0F, 0.55F, 1.0F, (t - 0.5F) * 2.0F);
        float lineW = 34.0F * (1.0F - 0.4F * glide);
        float lineAlpha = 0.75F - 0.4F * glide;
        Graphics2D line = inside.at(0.0F);
        float lineX = startX + 16.0F + 8.0F;
        line.setPaint(new LinearGradientPaint(lineX, 0, lineX + lineW + 0.01F, 0, new float[] {0.0F, 1.0F},
            new Color[] {color(deep, 0.6F * lineAlpha), color(deep, 0.0F)}));
        line.fill(new RoundRectangle2D.Float(lineX, middleY - 1.5F, lineW, 3.0F, 3.0F, 3.0F));
        inside.finish(target, pill);
        target.setStroke(new BasicStroke(1.0F));
        target.setColor(new Color(255, 255, 255, 0x10));
        target.draw(new Line2D.Float(left + h / 2.0F, top + 1.5F, left + w - h / 2.0F, top + 1.5F));
        target.setColor(new Color(255, 255, 255, 0x14));
        target.draw(new RoundRectangle2D.Float(left + 0.5F, top + 0.5F, w - 1.0F, h - 1.0F, h - 1.0F, h - 1.0F));
        target.setComposite(before);
    }

    /** The light that runs round the edge while it answers (a conic gradient: 70 % clear, then a bright tail). */
    private static void turningLight(Graphics2D target, Shape edge, int light, float spin, float strength) {
        if (strength <= 0.0F) return;
        Rectangle2D box = edge.getBounds2D();
        double cx = box.getCenterX(), cy = box.getCenterY();
        PathIterator path = edge.getPathIterator(null, 0.25);
        double[] point = new double[6];
        double lastX = 0, lastY = 0, firstX = 0, firstY = 0;
        target.setStroke(new BasicStroke(1.2F, BasicStroke.CAP_ROUND, BasicStroke.JOIN_ROUND));
        while (!path.isDone()) {
            int kind = path.currentSegment(point);
            if (kind == PathIterator.SEG_MOVETO) {
                lastX = firstX = point[0];
                lastY = firstY = point[1];
            } else {
                double x = kind == PathIterator.SEG_CLOSE ? firstX : point[0], y = kind == PathIterator.SEG_CLOSE ? firstY : point[1];
                // Long straight sides in small pieces, so the light fades smoothly along them.
                int pieces = Math.max(1, (int) Math.ceil(Math.hypot(x - lastX, y - lastY) / 3.0));
                for (int piece = 0; piece < pieces; piece++) {
                    double fromX = lastX + (x - lastX) * piece / pieces, fromY = lastY + (y - lastY) * piece / pieces;
                    double toX = lastX + (x - lastX) * (piece + 1) / pieces, toY = lastY + (y - lastY) * (piece + 1) / pieces;
                    double angle = Math.toDegrees(Math.atan2((fromX + toX) / 2.0 - cx, -((fromY + toY) / 2.0 - cy)));
                    double part = (((angle - spin) % 360.0) + 360.0) % 360.0 / 360.0;
                    float shine = part < 0.7 ? 0.0F : part < 0.85 ? (float) ((part - 0.7) / 0.15) : (float) ((1.0 - part) / 0.15);
                    if (shine > 0.01F) {
                        target.setColor(color(light, 0.8F * shine * strength));
                        target.draw(new Line2D.Double(fromX, fromY, toX, toY));
                    }
                }
                lastX = x;
                lastY = y;
            }
            path.next();
        }
    }

    /** Placed and grown like .island-content: scaled from the middle of the pill and lifted a little. */
    private static void place(Graphics2D graphics, float[] state, float middleX, float middleY) {
        graphics.translate(middleX, middleY + state[3]);
        graphics.scale(state[2], state[2]);
        graphics.translate(-middleX, -middleY);
    }

    private static void thinking(Layers layers, IcecoreIsland.Message message, float[] state, float middleX, float middleY, long now) {
        // A sparkle that turns, and three dots that hop one after another; together 57px wide.
        float x = middleX - 57.0F / 2.0F;
        long age = now - message.at;
        spark(layers, state, middleX, middleY, x + 11.0F, middleY, 22.0F, age, "think", message.light, message.deep, state[0]);
        for (int dot = 0; dot < 3; dot++) {
            float t = (float) (((age - dot * 150L) % 1000L + 1000L) % 1000L) / 1000.0F;
            float hop = t < 0.3F ? easeInOut(t / 0.3F) : t < 0.6F ? 1.0F - easeInOut((t - 0.3F) / 0.3F) : 0.0F;
            Graphics2D layer = layers.at(state[1]);
            AffineTransform before = layer.getTransform();
            place(layer, state, middleX, middleY);
            layer.setColor(color(0xFFDFE8F2, state[0] * (0.4F + 0.6F * hop)));
            float dx = x + 22.0F + 9.0F + dot * 10.0F;
            layer.fill(new Ellipse2D.Float(dx, middleY - 3.0F - 4.0F * hop, 6.0F, 6.0F));
            layer.setTransform(before);
        }
    }

    private static void row(Layers layers, IcecoreIsland.Message message, Layout row, float[] state, float middleX, float middleY, long now) {
        float left = middleX - row.rowWidth / 2.0F, top = middleY - row.rowHeight / 2.0F;
        float leadX = left + row.leadSize / 2.0F, leadY = middleY;
        long built = message.rowAt();
        // The lead: a round place for the sparkle or the icon.
        boolean ai = "ai".equals(message.kind);
        boolean achievement = "achievement".equals(message.kind);
        Graphics2D back = layers.at(state[1]);
        AffineTransform keep = back.getTransform();
        place(back, state, middleX, middleY);
        if (achievement) {
            back.setColor(color(0xFFFFD166, 0.2F * state[0]));
            back.fill(new Ellipse2D.Float(leadX - row.leadSize / 2.0F, leadY - row.leadSize / 2.0F, row.leadSize, row.leadSize));
        } else if (!ai) {
            back.setColor(new Color(255, 255, 255, Math.round(0x10 * state[0])));
            back.fill(new Ellipse2D.Float(leadX - row.leadSize / 2.0F, leadY - row.leadSize / 2.0F, row.leadSize, row.leadSize));
        }
        back.setTransform(keep);
        if ("film".equals(message.icon)) film(layers, state, middleX, middleY, leadX, leadY, message.light);
        else if (achievement) trophy(layers, state, middleX, middleY, leadX, leadY);
        else {
            String mood = "hearing".equals(message.mood) ? "hear" : "thinking".equals(message.mood) ? "think-mood" : "breathe";
            spark(layers, state, middleX, middleY, leadX, leadY, 28.0F, now - built, mood, message.light, message.deep, state[0]);
        }
        // The words, each typed letter coming up out of a soft blur.
        long typingAt = message.wordsAt();
        for (Line line : row.lines) {
            float x = left + line.x;
            float y = top + line.y + (line.height - 1.302F * line.size) / 2.0F;
            if (line.delay < 0.0F || message.calm) {
                text(layers, state, middleX, middleY, line, line.text, x, y, 1.0F, 0.0F);
                continue;
            }
            // Letters that have finished coming up are drawn together, which is much cheaper than one by one.
            int done = 0;
            while (done < line.text.length() && now - typingAt - line.delay - done * line.gap >= 420.0F) done++;
            if (done > 0) text(layers, state, middleX, middleY, line, line.text.substring(0, done), x, y, 1.0F, 0.0F);
            float cursor = done == 0 ? x : x + measure(line.text.substring(0, done), line.size, line.weight, 0.0F);
            for (int index = done; index < line.text.length(); index++) {
                String letter = line.text.substring(index, index + 1);
                float t = (now - typingAt - line.delay - index * line.gap) / 420.0F;
                if (t <= 0.0F) break;
                if (t > 0.0F) {
                    float opacity = t < 0.4F ? 0.7F * bezier(0.25F, 0.7F, 0.25F, 1.0F, t / 0.4F) : 0.7F + 0.3F * bezier(0.25F, 0.7F, 0.25F, 1.0F, (t - 0.4F) / 0.6F);
                    float blur = 5.0F * (1.0F - bezier(0.25F, 0.7F, 0.25F, 1.0F, t));
                    text(layers, state, middleX, middleY, line, letter, cursor, y, opacity, blur);
                }
                cursor = x + measure(line.text.substring(0, index + 1), line.size, line.weight, 0.0F);
            }
        }
    }

    private static void text(Layers layers, float[] state, float middleX, float middleY, Line line, String text, float x, float y, float opacity, float blur) {
        float sigma = (float) Math.sqrt(state[1] * state[1] + blur * blur);
        Graphics2D layer = layers.at(sigma);
        AffineTransform keep = layer.getTransform();
        place(layer, state, middleX, middleY);
        int alpha = Math.round((line.color >>> 24) * clamp(opacity * state[0]));
        if (alpha > 0) IcecoreMenuTheme.into(layer, () -> IcecoreMenuTheme.drawStyled(text, x, y, alpha << 24 | line.color & 0xFFFFFF, 1.0F, line.size, line.weight, line.spacing));
        layer.setTransform(keep);
    }

    // ---- The sparkle (island.ts SPARK), with its drop shadows

    private static Path2D.Float big() {
        Path2D.Float path = new Path2D.Float();
        path.moveTo(10, 3.5);
        path.quadTo(11.1, 11.9, 19, 13);
        path.quadTo(11.1, 14.1, 10, 22.5);
        path.quadTo(8.9, 14.1, 1, 13);
        path.quadTo(8.9, 11.9, 10, 3.5);
        path.closePath();
        return path;
    }

    private static Path2D.Float small() {
        Path2D.Float path = new Path2D.Float();
        path.moveTo(19, 1);
        path.quadTo(19.5, 4.5, 23, 5);
        path.quadTo(19.5, 5.5, 19, 9);
        path.quadTo(18.5, 5.5, 15, 5);
        path.quadTo(18.5, 4.5, 19, 1);
        path.closePath();
        return path;
    }

    /** A shape turned and scaled about its own middle, as transform-box: fill-box does. */
    private static Shape about(Shape shape, double turn, double scale) {
        Rectangle2D box = shape.getBounds2D();
        AffineTransform move = new AffineTransform();
        move.translate(box.getCenterX(), box.getCenterY());
        move.rotate(Math.toRadians(turn));
        move.scale(scale, scale);
        move.translate(-box.getCenterX(), -box.getCenterY());
        return move.createTransformedShape(shape);
    }

    private static void spark(Layers layers, float[] state, float middleX, float middleY, float centerX, float centerY, float size, long age, String mode, int light, int deep, float opacity) {
        double bigTurn = 0, bigScale = 1, wholeScale = 1, wholeAlpha = 1;
        float twinkle = 2800.0F;
        if ("think".equals(mode) || "think-mood".equals(mode)) {
            float t = (float) (age % 1200L) / 1200.0F;
            if (t < 0.5F) {
                float e = bezier(0.45F, 0.0F, 0.55F, 1.0F, t * 2.0F);
                bigTurn = 45.0 * e;
                bigScale = 1.0 - 0.22 * e;
            } else {
                float e = bezier(0.45F, 0.0F, 0.55F, 1.0F, (t - 0.5F) * 2.0F);
                bigTurn = 45.0 + 45.0 * e;
                bigScale = 0.78 + 0.22 * e;
            }
            if ("think-mood".equals(mode)) twinkle = 900.0F;
        } else {
            bigScale = pulse(age, 3600.0F, 1.0F, 0.86F);
        }
        if ("hear".equals(mode)) {
            wholeScale = pulse(age, 2200.0F, 0.88F, 1.14F);
            wholeAlpha = pulse(age, 2200.0F, 0.85F, 1.0F);
        }
        double smallScale = pulse(age, twinkle, 1.0F, 0.4F), smallAlpha = pulse(age, twinkle, 1.0F, 0.35F);
        double dotScale = pulse(age + (long) (twinkle / 2.0F), twinkle, 1.0F, 0.4F), dotAlpha = pulse(age + (long) (twinkle / 2.0F), twinkle, 1.0F, 0.35F);
        Shape bigShape = about(big(), bigTurn, bigScale);
        Shape smallShape = about(small(), 0, smallScale);
        Shape dotShape = about(new Ellipse2D.Float(21 - 1.3F, 12 - 1.3F, 2.6F, 2.6F), 0, dotScale);
        AffineTransform toPlace = new AffineTransform();
        toPlace.translate(centerX, centerY);
        toPlace.scale(wholeScale, wholeScale);
        toPlace.scale(size / 24.0, size / 24.0);
        toPlace.translate(-12, -12);
        int middleColor = mix(light, 0xFFE6DCFF, 0.55F);
        int deepColor = mix(deep, 0xFFB9A6FF, 0.7F);
        float alpha = (float) (opacity * wholeAlpha);
        Shape[] parts = {bigShape, smallShape, dotShape};
        float[] partAlpha = {1.0F, (float) smallAlpha, (float) dotAlpha};
        // drop-shadow(0 0 5px light 75%) and drop-shadow(0 0 12px accent 45%): the second one blurs the first too.
        float[][] glows = {{6.0F * 0.5F + 2.5F, 0.45F, 1.0F}, {2.5F, 0.75F, 0.0F}};
        for (float[] glow : glows) {
            float sigma = (float) Math.sqrt(state[1] * state[1] + glow[0] * glow[0]);
            Graphics2D layer = layers.at(sigma);
            AffineTransform keep = layer.getTransform();
            place(layer, state, middleX, middleY);
            layer.transform(toPlace);
            for (int index = 0; index < parts.length; index++) {
                layer.setColor(color(glow[2] > 0.5F ? deep : light, glow[1] * alpha * partAlpha[index]));
                layer.fill(parts[index]);
            }
            layer.setTransform(keep);
        }
        Graphics2D layer = layers.at(state[1]);
        AffineTransform keep = layer.getTransform();
        place(layer, state, middleX, middleY);
        layer.transform(toPlace);
        for (int index = 0; index < parts.length; index++) {
            Rectangle2D box = parts[index].getBounds2D();
            if (box.getWidth() <= 0 || box.getHeight() <= 0) continue;
            float a = alpha * partAlpha[index];
            layer.setPaint(new LinearGradientPaint(new Point2D.Double(box.getMinX(), box.getMinY()), new Point2D.Double(box.getMaxX(), box.getMaxY() + 0.001),
                new float[] {0.0F, 0.55F, 1.0F}, new Color[] {color(0xFFFFFFFF, a), color(middleColor, a), color(deepColor, a)}));
            layer.fill(parts[index]);
        }
        layer.setTransform(keep);
    }

    /** Lucide's film icon, 18px, in the island's light colour. */
    private static void film(Layers layers, float[] state, float middleX, float middleY, float centerX, float centerY, int light) {
        Graphics2D layer = layers.at(state[1]);
        AffineTransform keep = layer.getTransform();
        place(layer, state, middleX, middleY);
        layer.translate(centerX - 9.0F, centerY - 9.0F);
        layer.scale(18.0 / 24.0, 18.0 / 24.0);
        layer.setStroke(new BasicStroke(2.2F, BasicStroke.CAP_ROUND, BasicStroke.JOIN_ROUND));
        layer.setColor(color(light, state[0]));
        layer.draw(new RoundRectangle2D.Float(3, 3, 18, 18, 4, 4));
        float[][] lines = {{7, 3, 7, 21}, {3, 7.5F, 7, 7.5F}, {3, 12, 21, 12}, {3, 16.5F, 7, 16.5F}, {17, 3, 17, 21}, {17, 7.5F, 21, 7.5F}, {17, 16.5F, 21, 16.5F}};
        for (float[] line : lines) layer.draw(new Line2D.Float(line[0], line[1], line[2], line[3]));
        layer.setTransform(keep);
    }

    /** Lucide's trophy, 22px and gold, with its glow. */
    private static void trophy(Layers layers, float[] state, float middleX, float middleY, float centerX, float centerY) {
        for (int pass = 0; pass < 2; pass++) {
            Graphics2D layer = layers.at(pass == 0 ? (float) Math.sqrt(state[1] * state[1] + 16.0F) : state[1]);
            AffineTransform keep = layer.getTransform();
            place(layer, state, middleX, middleY);
            layer.translate(centerX - 11.0F, centerY - 11.0F);
            layer.scale(22.0 / 24.0, 22.0 / 24.0);
            layer.setStroke(new BasicStroke(2.2F, BasicStroke.CAP_ROUND, BasicStroke.JOIN_ROUND));
            layer.setColor(color(0xFFFFD166, state[0] * (pass == 0 ? 0.67F : 1.0F)));
            Path2D.Float cup = new Path2D.Float();
            cup.moveTo(6, 9);
            cup.lineTo(4.5, 9);
            cup.curveTo(2, 9, 2, 4, 4.5, 4);
            cup.lineTo(6, 4);
            cup.moveTo(18, 9);
            cup.lineTo(19.5, 9);
            cup.curveTo(22, 9, 22, 4, 19.5, 4);
            cup.lineTo(18, 4);
            cup.moveTo(4, 22);
            cup.lineTo(20, 22);
            cup.moveTo(10, 14.66);
            cup.lineTo(10, 17);
            cup.curveTo(10, 17.55, 9.53, 17.98, 9.03, 18.21);
            cup.curveTo(7.85, 18.75, 7, 20.24, 7, 22);
            cup.moveTo(14, 14.66);
            cup.lineTo(14, 17);
            cup.curveTo(14, 17.55, 14.47, 17.98, 14.97, 18.21);
            cup.curveTo(16.15, 18.75, 17, 20.24, 17, 22);
            cup.moveTo(18, 2);
            cup.lineTo(6, 2);
            cup.lineTo(6, 9);
            cup.curveTo(6, 12.31, 8.69, 15, 12, 15);
            cup.curveTo(15.31, 15, 18, 12.31, 18, 9);
            cup.closePath();
            layer.draw(cup);
            layer.setTransform(keep);
        }
    }
}
