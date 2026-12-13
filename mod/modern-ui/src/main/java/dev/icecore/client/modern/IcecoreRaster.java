package dev.icecore.client.modern;

import dev.icecore.client.ui.IcecoreMenuTheme;

import java.awt.AlphaComposite;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.awt.image.DataBufferInt;
import java.util.Arrays;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** A picture painted with the ICECORE theme. {@link IcecoreSurface} uploads it as a texture and shows it. */
public abstract class IcecoreRaster {
    private static final ExecutorService PAINTER = Executors.newSingleThreadExecutor(task -> {
        Thread thread = new Thread(task, "ICECORE HUD painter");
        thread.setDaemon(true);
        thread.setPriority(Thread.NORM_PRIORITY - 1);
        return thread;
    });

    private BufferedImage image;
    private long paintedAt;
    private String paintedKey = "";
    private boolean stale = true;
    private int requestedWidth;
    private int requestedHeight;
    /** What the texture holds now, and the picture being prepared. They swap on every upload. */
    private int[] shown = new int[0];
    private int[] next = new int[0];
    private int nextWidth;
    private int nextHeight;
    private volatile boolean painting;
    private volatile boolean ready;
    private boolean reported;
    private volatile String nextKey = "";
    private volatile String shownKey = "";
    public float opacity = 1.0F;
    protected int width;
    protected int height;

    /** Paints something in GUI pixels. */
    public interface Painter {
        void paint();
    }

    /**
     * Repaints if the last picture is older than {@code maxAgeMs} or was painted for another {@code key}.
     * The area starts at (left, top) and is guiWidth x guiHeight GUI pixels, at {@code scale} real pixels each.
     */
    public final void update(float left, float top, float guiWidth, float guiHeight, float scale, long maxAgeMs, String key, Painter painter) {
        if (!due(guiWidth, guiHeight, scale, maxAgeMs, key)) return;
        paint(left, top, scale, requestedWidth, requestedHeight, painter);
        show();
    }

    /** Like {@link #update}, but paints on another thread so the game never waits: the picture appears a frame or two later. */
    public final void updateInBackground(float left, float top, float guiWidth, float guiHeight, float scale, long maxAgeMs, String key, Painter painter) {
        if (ready) {
            ready = false;
            show();
            shownKey = nextKey;
        }
        if (painting || !due(guiWidth, guiHeight, scale, maxAgeMs, key)) return;
        painting = true;
        int paintWidth = requestedWidth;
        int paintHeight = requestedHeight;
        PAINTER.execute(() -> {
            try {
                paint(left, top, scale, paintWidth, paintHeight, painter);
                // Sending an identical picture to the graphics card again would be wasted work.
                boolean same = nextWidth == width && nextHeight == height && Arrays.equals(next, shown);
                if (same) {
                    shownKey = key;
                } else {
                    nextKey = key;
                    ready = true;
                }
            } catch (Throwable error) {
                if (!reported) System.out.println("[ICECORE] HUD painting failed: " + error);
                reported = true;
            } finally {
                painting = false;
            }
        });
    }

    /** True when the texture holds the picture painted for this key. */
    public final boolean shows(String key) {
        return key.equals(shownKey);
    }

    private boolean due(float guiWidth, float guiHeight, float scale, long maxAgeMs, String key) {
        int wantedWidth = Math.max(1, Math.min(8192, (int) Math.ceil(guiWidth * scale)));
        int wantedHeight = Math.max(1, Math.min(8192, (int) Math.ceil(guiHeight * scale)));
        long now = System.currentTimeMillis();
        boolean resized = wantedWidth != requestedWidth || wantedHeight != requestedHeight;
        if (!resized && !stale && now - paintedAt < maxAgeMs && key.equals(paintedKey)) return false;
        requestedWidth = wantedWidth;
        requestedHeight = wantedHeight;
        paintedAt = now;
        paintedKey = key;
        stale = false;
        return true;
    }

    private void paint(float left, float top, float scale, int paintWidth, int paintHeight, Painter painter) {
        // The theme paints into one picture at a time.
        synchronized (IcecoreMenuTheme.class) {
            if (image == null || image.getWidth() != paintWidth || image.getHeight() != paintHeight) {
                image = new BufferedImage(paintWidth, paintHeight, BufferedImage.TYPE_INT_ARGB);
            }
            int[] pixels = ((DataBufferInt) image.getRaster().getDataBuffer()).getData();
            Arrays.fill(pixels, 0);
            Graphics2D graphics = image.createGraphics();
            graphics.setComposite(AlphaComposite.SrcOver);
            graphics.scale(scale, scale);
            graphics.translate(-left, -top);
            IcecoreMenuTheme.begin(graphics);
            try {
                painter.paint();
            } finally {
                IcecoreMenuTheme.end();
                graphics.dispose();
            }
            if (next.length != pixels.length) next = new int[pixels.length];
            // Minecraft's textures store red in the lowest byte.
            for (int index = 0; index < pixels.length; index++) {
                int argb = pixels[index];
                if (argb == 0) {
                    // Empty places take the colour of the letter next to them: smoothing would otherwise draw dark edges.
                    int column = index % paintWidth;
                    int near = column > 0 ? pixels[index - 1] : 0;
                    if (near == 0 && column < paintWidth - 1) near = pixels[index + 1];
                    if (near == 0 && index >= paintWidth) near = pixels[index - paintWidth];
                    if (near == 0 && index + paintWidth < pixels.length) near = pixels[index + paintWidth];
                    argb = near & 0xFFFFFF;
                }
                next[index] = argb & 0xFF00FF00 | (argb & 0xFF) << 16 | argb >>> 16 & 0xFF;
            }
            nextWidth = paintWidth;
            nextHeight = paintHeight;
        }
    }

    /** Shows pixels that were made elsewhere. */
    public final void pixels(int[] argb, int wide, int tall) {
        if (next.length != argb.length) next = new int[argb.length];
        for (int index = 0; index < argb.length; index++) {
            int pixel = argb[index];
            next[index] = pixel & 0xFF00FF00 | (pixel & 0xFF) << 16 | pixel >>> 16 & 0xFF;
        }
        nextWidth = wide;
        nextHeight = tall;
        show();
    }

    private void show() {
        boolean resized = nextWidth != width || nextHeight != height;
        width = nextWidth;
        height = nextHeight;
        upload(next, resized);
        int[] previous = shown;
        shown = next;
        next = previous;
    }

    protected abstract void upload(int[] abgr, boolean resized);
}
