package dev.icecore.client.ui;

import javax.imageio.ImageIO;
import java.awt.AlphaComposite;
import java.awt.BasicStroke;
import java.awt.Color;
import java.awt.Composite;
import java.awt.Font;
import java.awt.GradientPaint;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.Shape;
import java.awt.font.FontRenderContext;
import java.awt.geom.AffineTransform;
import java.awt.geom.Ellipse2D;
import java.awt.geom.Line2D;
import java.awt.geom.Path2D;
import java.awt.geom.Rectangle2D;
import java.awt.geom.RoundRectangle2D;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.HashMap;
import java.util.Map;

/**
 * The modern clients' drop-in for the 1.8.9 theme: same methods, but painted with Java2D into an image that the
 * game then shows as one texture. That keeps the menu identical on every Minecraft version.
 * Only used from the render thread.
 */
public final class IcecoreMenuTheme {
    public static final int SURFACE = 0xFF303A44;
    public static final int TEXT = 0xFFF0F3F8;

    public static final float TITLE = 18.0F;
    public static final float HEADING = 15.0F;
    public static final float LABEL = 13.0F;
    public static final float SMALL = 12.0F;
    public static final float R_XS = 6.0F;

    public static final int FONT_REGULAR = 0;
    public static final int FONT_MEDIUM = 1;
    public static final int FONT_SEMIBOLD = 2;

    private static final String[] FONT_FILES = {"DMSans-Regular.ttf", "DMSans-Medium.ttf", "DMSans-Bold.ttf"};
    private static final FontRenderContext MEASURE = new FontRenderContext(null, true, true);
    /** Text is measured once at this size and scaled, so widths don't jitter with the GUI scale. */
    private static final float MEASURE_SIZE = 48.0F;
    private static final Font[] FONTS = new Font[3];
    private static final Font[] MEASURE_FONTS = new Font[3];
    private static final Font[] FALLBACK = new Font[3];
    private static final float[] ASCENT = new float[3];
    @SuppressWarnings("unchecked")
    private static final Map<String, Float>[] WIDTHS = new Map[] {new HashMap<String, Float>(), new HashMap<String, Float>(), new HashMap<String, Float>()};
    private static final Map<Integer, BufferedImage> IMAGES = new java.util.concurrent.ConcurrentHashMap<>();
    private static final Deque<AffineTransform> MATRICES = new ArrayDeque<>();
    private static int nextImage = 1;
    private static int logoImage;
    private static boolean logoUnavailable;
    private static boolean initialized;
    private static Graphics2D target;

    private IcecoreMenuTheme() {
    }

    /** Starts painting into a picture; everything until {@link #end()} goes there. */
    public static void begin(Graphics2D graphics) {
        graphics.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
        graphics.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
        graphics.setRenderingHint(RenderingHints.KEY_FRACTIONALMETRICS, RenderingHints.VALUE_FRACTIONALMETRICS_ON);
        graphics.setRenderingHint(RenderingHints.KEY_STROKE_CONTROL, RenderingHints.VALUE_STROKE_PURE);
        graphics.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
        MATRICES.clear();
        target = graphics;
    }

    public static void end() {
        target = null;
        MATRICES.clear();
    }

    /** The picture being painted now, or null. */
    public static Graphics2D graphics() {
        return target;
    }

    /** Runs the painter with everything going into another picture, then goes back. */
    public static void into(Graphics2D graphics, Runnable painter) {
        Graphics2D outside = target;
        target = graphics;
        try {
            painter.run();
        } finally {
            target = outside;
        }
    }

    public static void push() {
        if (target != null) MATRICES.push(target.getTransform());
    }

    public static void pop() {
        if (target != null && !MATRICES.isEmpty()) target.setTransform(MATRICES.pop());
    }

    private static Shape unclipped;

    /** Until {@link #unclip()} nothing is painted outside this area. */
    public static void clip(float left, float top, float right, float bottom) {
        if (target == null) return;
        unclipped = target.getClip();
        target.clip(new Rectangle2D.Float(left, top, right - left, bottom - top));
    }

    public static void unclip() {
        if (target != null) target.setClip(unclipped);
    }

    public static void translate(float x, float y) {
        if (target != null) target.translate(x, y);
    }

    public static void scale(float x, float y) {
        if (target != null) target.scale(x, y);
    }

    private static Color color(int argb) {
        return new Color(argb, true);
    }

    private static boolean invisible(int argb) {
        return (argb >>> 24) == 0;
    }

    private static Shape rounded(float left, float top, float right, float bottom, float radius) {
        float width = right - left;
        float height = bottom - top;
        float bounded = Math.max(0.0F, Math.min(radius, Math.min(width, height) / 2.0F));
        if (bounded < 0.05F) return new Rectangle2D.Float(left, top, width, height);
        return new RoundRectangle2D.Float(left, top, width, height, bounded * 2.0F, bounded * 2.0F);
    }

    public static boolean roundedRect(float left, float top, float right, float bottom, float radius, int color) {
        if (target == null || right <= left || bottom <= top || invisible(color)) return true;
        target.setPaint(color(color));
        target.fill(rounded(left, top, right, bottom, radius));
        return true;
    }

    public static boolean roundedRect(float left, float top, float right, float bottom,
        float topLeft, float topRight, float bottomRight, float bottomLeft, int color) {
        if (target == null || right <= left || bottom <= top || invisible(color)) return true;
        if (topLeft == topRight && topRight == bottomRight && bottomRight == bottomLeft) {
            return roundedRect(left, top, right, bottom, topLeft, color);
        }
        // 0.5523 turns a cubic curve into a quarter circle.
        float k = 1.0F - 0.5523F;
        Path2D.Float path = new Path2D.Float();
        path.moveTo(left + topLeft, top);
        path.lineTo(right - topRight, top);
        path.curveTo(right - topRight * k, top, right, top + topRight * k, right, top + topRight);
        path.lineTo(right, bottom - bottomRight);
        path.curveTo(right, bottom - bottomRight * k, right - bottomRight * k, bottom, right - bottomRight, bottom);
        path.lineTo(left + bottomLeft, bottom);
        path.curveTo(left + bottomLeft * k, bottom, left, bottom - bottomLeft * k, left, bottom - bottomLeft);
        path.lineTo(left, top + topLeft);
        path.curveTo(left, top + topLeft * k, left + topLeft * k, top, left + topLeft, top);
        path.closePath();
        target.setPaint(color(color));
        target.fill(path);
        return true;
    }

    public static void gradientRect(float left, float top, float right, float bottom, float radius, int from, int to, boolean vertical) {
        if (target == null || right <= left || bottom <= top || invisible(from) && invisible(to)) return;
        target.setPaint(new GradientPaint(left, top, color(from), vertical ? left : right, vertical ? bottom : top, color(to)));
        target.fill(rounded(left, top, right, bottom, radius));
    }

    public static void layeredGradientRect(float left, float top, float right, float bottom, float radius, int from, int to, boolean vertical) {
        gradientRect(left, top, right, bottom, radius, from, to, vertical);
    }

    /** A thin line around a rounded area, from one colour at the top to another at the bottom. */
    public static void outline(float left, float top, float right, float bottom, float radius, float thickness, int from, int to) {
        if (target == null || right <= left || bottom <= top || invisible(from) && invisible(to)) return;
        float half = thickness / 2.0F;
        target.setPaint(from == to ? color(from) : new GradientPaint(left, top, color(from), left, bottom, color(to)));
        target.setStroke(new BasicStroke(thickness));
        target.draw(rounded(left + half, top + half, right - half, bottom - half, radius - half));
    }

    private static final class Kept {
        String key = "";
        BufferedImage picture;
    }

    private static final java.util.Map<String, Kept> KEPT = new java.util.HashMap<>();

    /** Paints something that rarely changes into a picture and shows that until the key or the place changes. Every slot keeps one. */
    public static void cached(String slot, String key, float left, float top, float right, float bottom, Runnable painter) {
        if (target == null) return;
        AffineTransform place = target.getTransform();
        int x = (int) Math.floor(left * place.getScaleX() + place.getTranslateX()), y = (int) Math.floor(top * place.getScaleY() + place.getTranslateY());
        int width = (int) Math.ceil(right * place.getScaleX() + place.getTranslateX()) - x, height = (int) Math.ceil(bottom * place.getScaleY() + place.getTranslateY()) - y;
        if (width < 1 || height < 1 || width > 8192 || height > 8192) return;
        String full = key + place + x + "," + y + "," + width + "," + height;
        Kept kept = KEPT.computeIfAbsent(slot, name -> new Kept());
        if (!full.equals(kept.key)) {
            BufferedImage picture = new BufferedImage(width, height, BufferedImage.TYPE_INT_ARGB);
            Graphics2D outside = target, graphics = picture.createGraphics();
            graphics.setRenderingHints(outside.getRenderingHints());
            graphics.translate(-x, -y);
            graphics.transform(place);
            target = graphics;
            try {
                painter.run();
            } finally {
                target = outside;
                graphics.dispose();
            }
            kept.picture = picture;
            kept.key = full;
        }
        target.setTransform(new AffineTransform());
        target.drawImage(kept.picture, x, y, null);
        target.setTransform(place);
    }

    /** A soft round light around (centerX, centerY), only inside the rounded area. */
    public static void glow(float left, float top, float right, float bottom, float radius, float centerX, float centerY, float reach, int color) {
        if (target == null || reach <= 0.0F || invisible(color)) return;
        int strength = color >>> 24, base = color & 0x00FFFFFF;
        target.setPaint(new java.awt.RadialGradientPaint(centerX, centerY, reach, new float[] {0.0F, 0.35F, 0.7F, 1.0F},
            new Color[] {color(color), color(base | strength * 62 / 100 << 24), color(base | strength * 20 / 100 << 24), color(base)}));
        target.fill(rounded(left, top, right, bottom, radius));
    }

    public static void circle(float centerX, float centerY, float radius, int color) {
        if (target == null || invisible(color)) return;
        target.setPaint(color(color));
        target.fill(new Ellipse2D.Float(centerX - radius, centerY - radius, radius * 2.0F, radius * 2.0F));
    }

    public static void ring(float centerX, float centerY, float radius, float thickness, int color) {
        if (target == null || invisible(color)) return;
        target.setPaint(color(color));
        target.setStroke(new BasicStroke(thickness));
        target.draw(new Ellipse2D.Float(centerX - radius, centerY - radius, radius * 2.0F, radius * 2.0F));
    }

    public static void segment(float x1, float y1, float x2, float y2, float thickness, int color) {
        if (target == null || invisible(color)) return;
        target.setPaint(color(color));
        target.setStroke(new BasicStroke(thickness, BasicStroke.CAP_ROUND, BasicStroke.JOIN_ROUND));
        target.draw(new Line2D.Float(x1, y1, x2, y2));
    }

    public static synchronized int uploadImage(BufferedImage image) {
        int id = nextImage++;
        IMAGES.put(id, image);
        return id;
    }

    public static void deleteTexture(int image) {
        IMAGES.remove(image);
        SHRUNK.remove(image);
    }

    public static void drawImage(int id, float left, float top, float right, float bottom, int alpha) {
        BufferedImage image = IMAGES.get(id);
        if (target == null || image == null || alpha <= 0) return;
        double pixels = (right - left) * target.getTransform().getScaleX();
        image = shrink(id, image, (int) Math.ceil(pixels));
        Composite previous = target.getComposite();
        if (alpha < 255) target.setComposite(AlphaComposite.getInstance(AlphaComposite.SRC_OVER, alpha / 255.0F));
        AffineTransform place = AffineTransform.getTranslateInstance(left, top);
        place.scale((right - left) / image.getWidth(), (bottom - top) / image.getHeight());
        target.drawImage(image, place, null);
        target.setComposite(previous);
    }

    private static final Map<Integer, BufferedImage> SHRUNK = new java.util.concurrent.ConcurrentHashMap<>();

    /** Halves a much larger picture until bilinear drawing no longer skips pixels; only the last size is kept. */
    private static BufferedImage shrink(int id, BufferedImage image, int pixels) {
        if (pixels < 1 || image.getWidth() < pixels * 2) return image;
        BufferedImage cached = SHRUNK.get(id);
        if (cached != null && cached.getWidth() >= pixels && cached.getWidth() < pixels * 2) return cached;
        BufferedImage current = image;
        while (current.getWidth() >= pixels * 2 && current.getHeight() >= 2) {
            BufferedImage half = new BufferedImage(current.getWidth() / 2, current.getHeight() / 2, BufferedImage.TYPE_INT_ARGB);
            Graphics2D graphics = half.createGraphics();
            graphics.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
            graphics.drawImage(current, 0, 0, half.getWidth(), half.getHeight(), null);
            graphics.dispose();
            current = half;
        }
        SHRUNK.put(id, current);
        if (SHRUNK.size() > 8) SHRUNK.keySet().retainAll(java.util.Collections.singleton(id));
        return current;
    }

    public static void drawLogo(float left, float top, float size, int alpha) {
        if (logoImage == 0 && !logoUnavailable) {
            try (InputStream stream = IcecoreMenuTheme.class.getResourceAsStream("/assets/icecore/textures/gui/icemedia-logo.png")) {
                BufferedImage image = stream == null ? null : ImageIO.read(stream);
                if (image == null) logoUnavailable = true;
                else logoImage = uploadImage(image);
            } catch (IOException exception) {
                logoUnavailable = true;
            }
        }
        drawImage(logoImage, left, top, left + size, top + size, alpha);
    }

    /** Supplies a colour for each glyph so lyrics can use gradients, rainbow or album colours. */
    public interface GlyphPaint {
        int color(int index, float fraction);
    }

    public static void drawPainted(String text, float x, float y, float scale, float size, int weight, GlyphPaint paint) {
        if (target == null || text == null || text.isEmpty()) return;
        initialize();
        int font = fontIndex(weight);
        float em = size * scale;
        float baseline = y + ASCENT[font] * em;
        float total = Math.max(0.01F, measure(text, em, font));
        target.setFont(sized(font(text, font), em));
        float cursor = x;
        int run = 0;
        float runX = x;
        int runColor = 0;
        // Neighbouring letters of the same colour are drawn together, which is much faster for solid colours.
        for (int index = 0; index < text.length(); index++) {
            float advance = measure(text.substring(index, index + 1), em, font);
            int color = paint.color(index, (cursor - x + advance * 0.5F) / total);
            if (index == 0) {
                runColor = color;
            } else if (color != runColor) {
                drawRun(text.substring(run, index), runX, baseline, runColor);
                run = index;
                runX = cursor;
                runColor = color;
            }
            cursor += advance;
        }
        drawRun(text.substring(run), runX, baseline, runColor);
    }

    private static void drawRun(String text, float x, float baseline, int color) {
        if (invisible(color)) return;
        target.setPaint(color(color));
        target.drawString(text, x, baseline);
    }

    public static void drawStyled(String text, float x, float y, int color, float scale, float size, int weight) {
        drawStyled(text, x, y, color, scale, size, weight, 0.0F);
    }

    public static void drawStyled(String text, float x, float y, int color, float scale, float size, int weight, float letterSpacing) {
        if (target == null || text == null || text.isEmpty() || invisible(color)) return;
        initialize();
        int font = fontIndex(weight);
        float em = size * scale;
        float baseline = y + ASCENT[font] * em;
        target.setFont(sized(font(text, font), em));
        target.setPaint(color(color));
        if (letterSpacing == 0.0F) {
            target.drawString(text, x, baseline);
            return;
        }
        float cursor = x;
        for (int index = 0; index < text.length(); index++) {
            String letter = text.substring(index, index + 1);
            target.drawString(letter, cursor, baseline);
            cursor += measure(letter, em, font) + letterSpacing * scale;
        }
    }

    public static void drawCenteredStyled(String text, float centerX, float y, int color, float scale, float size, int weight) {
        drawStyled(text, centerX - widthStyled(text, scale, size, 0.0F, weight) / 2.0F, y, color, scale, size, weight);
    }

    public static float measureStyled(String text, float scale, float size, int weight) {
        return text == null || text.isEmpty() ? 0.0F : measure(text, scale * size, fontIndex(weight));
    }

    public static float widthStyled(String text, float scale, float size, float letterSpacing, int weight) {
        if (text == null || text.isEmpty()) return 0.0F;
        return measure(text, scale * size, fontIndex(weight)) + Math.max(0, text.length() - 1) * letterSpacing * scale;
    }

    private static synchronized float measure(String text, float em, int font) {
        initialize();
        Float width = WIDTHS[font].get(text);
        if (width == null) {
            if (WIDTHS[font].size() > 4096) WIDTHS[font].clear();
            boolean plain = FONTS[font].canDisplayUpTo(text) < 0;
            Font measured = plain ? MEASURE_FONTS[font] : FALLBACK[font].deriveFont(MEASURE_SIZE);
            width = (float) measured.getStringBounds(text, MEASURE).getWidth() / MEASURE_SIZE;
            WIDTHS[font].put(text, width);
        }
        return width * em;
    }

    private static final java.util.concurrent.ConcurrentHashMap<Long, Font> SIZED = new java.util.concurrent.ConcurrentHashMap<Long, Font>();

    /** The font at this size, made once: making it again for every word was slow. */
    private static Font sized(Font font, float em) {
        long key = (long) System.identityHashCode(font) << 32 | Float.floatToIntBits(em) & 0xFFFFFFFFL;
        Font made = SIZED.get(key);
        if (made == null) {
            if (SIZED.size() > 512) SIZED.clear();
            made = font.deriveFont(em);
            SIZED.put(key, made);
        }
        return made;
    }

    /** DM Sans, or a system font when the text has letters it lacks (Cyrillic, Japanese...). */
    private static Font font(String text, int font) {
        return FONTS[font].canDisplayUpTo(text) < 0 ? FONTS[font] : FALLBACK[font];
    }

    private static int fontIndex(int weight) {
        return Math.max(FONT_REGULAR, Math.min(FONT_SEMIBOLD, weight));
    }

    private static synchronized void initialize() {
        if (initialized) return;
        initialized = true;
        for (int weight = FONT_REGULAR; weight <= FONT_SEMIBOLD; weight++) {
            FALLBACK[weight] = new Font(Font.SANS_SERIF, weight == FONT_SEMIBOLD ? Font.BOLD : Font.PLAIN, 1);
            try (InputStream stream = IcecoreMenuTheme.class.getResourceAsStream("/assets/icecore/fonts/" + FONT_FILES[weight])) {
                if (stream == null) throw new IOException("The DM Sans font is missing.");
                FONTS[weight] = Font.createFont(Font.TRUETYPE_FONT, stream);
            } catch (Exception exception) {
                FONTS[weight] = FALLBACK[weight];
            }
            MEASURE_FONTS[weight] = FONTS[weight].deriveFont(MEASURE_SIZE);
            ASCENT[weight] = MEASURE_FONTS[weight].getLineMetrics("Hg", MEASURE).getAscent() / MEASURE_SIZE;
        }
    }
}
