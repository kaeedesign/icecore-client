package dev.icecore.client.ui;

import java.awt.image.BufferedImage;
import java.awt.image.DataBufferInt;
import java.util.Arrays;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Draws a player with their skin and a cape into a picture, without the game's own renderer, so it looks the same on
 * every version. Pictures are made on their own thread; the menu always shows the last finished one.
 */
final class IcecoreFigure {
    static final int WIDTH = 440, HEIGHT = 520;
    /** Drawn this much larger and averaged, which keeps the edges smooth. */
    private static final int FINE = 2;
    private static final float DISTANCE = 92.0F, MIDDLE = 16.6F;
    private static final float[] LIGHT = {-0.36F, 0.52F, 0.775F};
    private static final long FRAME = 22_000_000L;

    private static final ExecutorService PAINTERS = Executors.newFixedThreadPool(2, task -> {
        Thread thread = new Thread(task, "ICECORE player preview");
        thread.setDaemon(true);
        thread.setPriority(Thread.NORM_PRIORITY - 1);
        return thread;
    });

    private final int wide, tall, W, H;
    private final float ZOOM;
    /** What the last picture shows. */
    private Pixels lastSkin, lastCape;
    private boolean lastSlim;
    private float lastYaw, lastPitch, lastSeconds = -1.0F;
    private int texture;
    private BufferedImage ready;
    private boolean drawing;
    private long started;

    private final int[] colors;
    private final float[] depths;
    private final float[] px = new float[4], py = new float[4], pz = new float[4];
    /** The part being drawn: where it turns around, by how much, and the turn of the whole figure. */
    private float pivotX, pivotY, pivotZ, sinX, cosX, sinZ, cosZ, sinYaw, cosYaw, sinPitch, cosPitch;
    private boolean turned;
    private Pixels pixels;

    IcecoreFigure(int width, int height) {
        wide = width;
        tall = height;
        W = width * FINE;
        H = height * FINE;
        ZOOM = H * 2.46F;
        colors = new int[W * H];
        depths = new float[W * H];
    }

    /** A picture's pixels; textures may be larger than the usual 64 pixels. */
    static final class Pixels {
        final int width, height;
        final int[] argb;

        Pixels(BufferedImage image) {
            width = image.getWidth();
            height = image.getHeight();
            argb = image.getRGB(0, 0, width, height, null, 0, width);
        }
    }

    /** The texture to show now, 0 before the first picture is done. Asks for the next picture at the same time. */
    int texture(final Pixels skin, final boolean slim, final Pixels cape, final float yaw, final float pitch, final float seconds) {
        BufferedImage fresh;
        boolean free;
        synchronized (this) {
            fresh = ready;
            ready = null;
            boolean same = skin == lastSkin && cape == lastCape && slim == lastSlim && yaw == lastYaw && pitch == lastPitch && seconds == lastSeconds;
            free = !same && !drawing && System.nanoTime() - started >= FRAME;
            if (free) {
                lastSkin = skin;
                lastCape = cape;
                lastSlim = slim;
                lastYaw = yaw;
                lastPitch = pitch;
                lastSeconds = seconds;
                drawing = true;
                started = System.nanoTime();
            }
        }
        if (fresh != null) {
            IcecoreMenuTheme.deleteTexture(texture);
            texture = IcecoreMenuTheme.uploadImage(fresh);
        }
        if (free) {
            PAINTERS.execute(() -> {
                BufferedImage picture = null;
                try {
                    picture = draw(skin, slim, cape, yaw, pitch, seconds);
                } catch (RuntimeException broken) {
                    // A texture with odd dimensions: the last picture stays.
                }
                synchronized (this) {
                    if (picture != null) ready = picture;
                    drawing = false;
                }
            });
        }
        return texture;
    }

    void forget() {
        IcecoreMenuTheme.deleteTexture(texture);
        texture = 0;
    }

    private BufferedImage draw(Pixels skin, boolean slim, Pixels cape, float yaw, float pitch, float seconds) {
        Arrays.fill(colors, 0);
        Arrays.fill(depths, 0.0F);
        sinYaw = sin(yaw);
        cosYaw = cos(yaw);
        sinPitch = sin(pitch);
        cosPitch = cos(pitch);
        float breath = (float) Math.sin(seconds * 1.7F), swing = 5.0F + breath * 2.5F;
        int arm = slim ? 3 : 4;
        boolean old = skin.height * 2 == skin.width;
        pixels = skin;
        for (int layer = 0; layer < 2; layer++) {
            boolean over = layer == 1;
            float grow = over ? 0.25F : 0.0F;
            part(0.0F, 24.0F, 0.0F, breath * 1.2F, 0.0F, false);
            box(-4.0F, 24.0F, -4.0F, 8, 8, 8, over ? 32 : 0, 0, over ? 0.5F : 0.0F, false, over);
            // Skins from before 1.8 have one arm, one leg and only a second layer for the head.
            if (over && old) break;
            part(0.0F, 24.0F, 0.0F, 0.0F, 0.0F, false);
            box(-4.0F, 12.0F, -2.0F, 8, 12, 4, 16, over ? 32 : 16, grow, false, over);
            part(-5.0F, 22.0F, 0.0F, -swing, -3.0F - breath, false);
            box(-4.0F - arm, 12.0F, -2.0F, arm, 12, 4, 40, over ? 32 : 16, grow, false, over);
            part(5.0F, 22.0F, 0.0F, swing, 3.0F + breath, false);
            if (old) box(4.0F, 12.0F, -2.0F, arm, 12, 4, 40, 16, grow, true, false);
            else box(4.0F, 12.0F, -2.0F, arm, 12, 4, over ? 48 : 32, 48, grow, false, over);
            part(-2.0F, 12.0F, 0.0F, 6.0F, 0.0F, false);
            box(-4.0F, 0.0F, -2.0F, 4, 12, 4, 0, over ? 32 : 16, grow, false, over);
            part(2.0F, 12.0F, 0.0F, -6.0F, 0.0F, false);
            if (old) box(0.0F, 0.0F, -2.0F, 4, 12, 4, 0, 16, grow, true, false);
            else box(0.0F, 0.0F, -2.0F, 4, 12, 4, over ? 0 : 16, 48, grow, false, over);
        }
        if (cape != null) {
            pixels = cape;
            // It hangs from the shoulders and moves a little in the wind.
            float wind = 12.0F + (float) (Math.sin(seconds * 1.15F) * 2.6F + Math.sin(seconds * 2.3F + 1.0F) * 1.2F);
            part(0.0F, 24.0F, -2.3F, wind, (float) Math.sin(seconds * 0.8F) * 0.8F, true);
            box(-5.0F, 8.0F, 0.0F, 10, 16, 1, 0, 0, 0.0F, false, false);
        }
        return smooth();
    }

    /** {@code back}: the part is turned around, as capes are. */
    private void part(float x, float y, float z, float angleX, float angleZ, boolean back) {
        pivotX = x;
        pivotY = y;
        pivotZ = z;
        sinX = sin(angleX);
        cosX = cos(angleX);
        sinZ = sin(angleZ);
        cosZ = cos(angleZ);
        turned = back;
    }

    /** A box from its lowest corner, with the usual layout of Minecraft textures starting at (u, v). */
    private void box(float x, float y, float z, int width, int height, int depth, int u, int v, float grow, boolean mirror, boolean holes) {
        float left = x - grow, right = x + width + grow, low = y - grow, high = y + height + grow, back = z - grow, front = z + depth + grow;
        int side = v + depth;
        face(left, high, front, right, high, front, right, low, front, left, low, front, u + depth, side, width, height, mirror, holes, 0, 0, 1);
        face(right, high, back, left, high, back, left, low, back, right, low, back, u + 2 * depth + width, side, width, height, mirror, holes, 0, 0, -1);
        int first = mirror ? u + depth + width : u, second = mirror ? u : u + depth + width;
        face(left, high, back, left, high, front, left, low, front, left, low, back, first, side, depth, height, mirror, holes, -1, 0, 0);
        face(right, high, front, right, high, back, right, low, back, right, low, front, second, side, depth, height, mirror, holes, 1, 0, 0);
        face(left, high, back, right, high, back, right, high, front, left, high, front, u + depth, v, width, depth, mirror, holes, 0, 1, 0);
        face(left, low, back, right, low, back, right, low, front, left, low, front, u + depth + width, v, width, depth, mirror, holes, 0, -1, 0);
    }

    /** Corners in reading order of the texture: top left, top right, bottom right, bottom left. */
    private void face(float x0, float y0, float z0, float x1, float y1, float z1, float x2, float y2, float z2, float x3, float y3, float z3,
                      int u, int v, int width, int height, boolean mirror, boolean holes, float normalX, float normalY, float normalZ) {
        corner(0, x0, y0, z0);
        corner(1, x1, y1, z1);
        corner(2, x2, y2, z2);
        corner(3, x3, y3, z3);
        float area = (px[1] - px[0]) * (py[2] - py[0]) - (px[2] - px[0]) * (py[1] - py[0]);
        // Top and bottom are listed the same way round, so the bottom turns the other way.
        boolean away = normalY < 0.0F ? area >= 0.0F : area <= 0.0F;
        if (away && !holes) return;
        float[] normal = turn(normalX, normalY, normalZ);
        float facing = normal[0] * LIGHT[0] + normal[1] * LIGHT[1] + normal[2] * LIGHT[2];
        if (away) facing = -facing * 0.6F;
        float light = 0.72F + 0.40F * Math.max(0.0F, facing) + 0.05F * Math.min(0.0F, facing);
        float u0 = mirror ? u + width : u, u1 = mirror ? u : u + width;
        triangle(0, 1, 2, u0, v, u1, v, u1, v + height, u, v, width, height, light, holes);
        triangle(0, 2, 3, u0, v, u1, v + height, u0, v + height, u, v, width, height, light, holes);
    }

    private float[] turn(float x, float y, float z) {
        if (turned) {
            x = -x;
            z = -z;
        }
        float ax = x * cosZ - y * sinZ, ay = x * sinZ + y * cosZ;
        float by = ay * cosX - z * sinX, bz = ay * sinX + z * cosX;
        float cx = ax * cosYaw + bz * sinYaw, cz = bz * cosYaw - ax * sinYaw;
        return new float[] {cx, by * cosPitch - cz * sinPitch, by * sinPitch + cz * cosPitch};
    }

    private void corner(int index, float x, float y, float z) {
        // Turned parts are already given around their own pivot in depth.
        float[] local = turnLocal(x - (turned ? 0.0F : pivotX), y - pivotY, turned ? z : z - pivotZ);
        float worldX = local[0] + pivotX, worldY = local[1] + pivotY - MIDDLE, worldZ = local[2] + pivotZ;
        float cx = worldX * cosYaw + worldZ * sinYaw, cz = worldZ * cosYaw - worldX * sinYaw;
        float dy = worldY * cosPitch - cz * sinPitch, dz = worldY * sinPitch + cz * cosPitch;
        float inverse = 1.0F / (DISTANCE - dz);
        px[index] = W / 2.0F + cx * ZOOM * inverse;
        py[index] = H / 2.0F - dy * ZOOM * inverse;
        pz[index] = inverse;
    }

    private float[] turnLocal(float x, float y, float z) {
        if (turned) {
            x = -x;
            z = -z;
        }
        float ax = x * cosZ - y * sinZ, ay = x * sinZ + y * cosZ;
        return new float[] {ax, ay * cosX - z * sinX, ay * sinX + z * cosX};
    }

    private void triangle(int a, int b, int c, float ua, float va, float ub, float vb, float uc, float vc, int u, int v, int width, int height, float light, boolean holes) {
        float area = (px[b] - px[a]) * (py[c] - py[a]) - (px[c] - px[a]) * (py[b] - py[a]);
        if (Math.abs(area) < 0.01F) return;
        int fromX = Math.max(0, (int) Math.min(px[a], Math.min(px[b], px[c]))), toX = Math.min(W - 1, (int) Math.max(px[a], Math.max(px[b], px[c])) + 1);
        int fromY = Math.max(0, (int) Math.min(py[a], Math.min(py[b], py[c]))), toY = Math.min(H - 1, (int) Math.max(py[a], Math.max(py[b], py[c])) + 1);
        float scale = pixels.width / 64.0F;
        int minU = (int) (u * scale), maxU = (int) ((u + width) * scale) - 1, minV = (int) (v * scale), maxV = (int) ((v + height) * scale) - 1;
        if (maxU >= pixels.width || maxV >= pixels.height) return;
        for (int y = fromY; y <= toY; y++) {
            for (int x = fromX; x <= toX; x++) {
                float cx = x + 0.5F, cy = y + 0.5F;
                float wa = ((px[b] - cx) * (py[c] - cy) - (px[c] - cx) * (py[b] - cy)) / area;
                float wb = ((px[c] - cx) * (py[a] - cy) - (px[a] - cx) * (py[c] - cy)) / area;
                float wc = 1.0F - wa - wb;
                if (wa < -0.0001F || wb < -0.0001F || wc < -0.0001F) continue;
                float near = wa * pz[a] + wb * pz[b] + wc * pz[c];
                int at = y * W + x;
                if (near <= depths[at]) continue;
                float textureU = (wa * pz[a] * ua + wb * pz[b] * ub + wc * pz[c] * uc) / near;
                float textureV = (wa * pz[a] * va + wb * pz[b] * vb + wc * pz[c] * vc) / near;
                int column = Math.max(minU, Math.min(maxU, (int) (textureU * scale))), row = Math.max(minV, Math.min(maxV, (int) (textureV * scale)));
                int color = pixels.argb[row * pixels.width + column];
                int strength = holes ? color >>> 24 : 255;
                if (strength < 16) continue;
                int red = Math.min(255, (int) ((color >> 16 & 255) * light)), green = Math.min(255, (int) ((color >> 8 & 255) * light)), blue = Math.min(255, (int) ((color & 255) * light));
                if (strength < 250 && colors[at] != 0) {
                    int under = colors[at];
                    red = (red * strength + (under >> 16 & 255) * (255 - strength)) / 255;
                    green = (green * strength + (under >> 8 & 255) * (255 - strength)) / 255;
                    blue = (blue * strength + (under & 255) * (255 - strength)) / 255;
                }
                colors[at] = 0xFF000000 | red << 16 | green << 8 | blue;
                depths[at] = near;
            }
        }
    }

    private BufferedImage smooth() {
        BufferedImage image = new BufferedImage(wide, tall, BufferedImage.TYPE_INT_ARGB);
        int[] out = ((DataBufferInt) image.getRaster().getDataBuffer()).getData();
        for (int y = 0; y < tall; y++) {
            for (int x = 0; x < wide; x++) {
                int count = 0, red = 0, green = 0, blue = 0;
                for (int part = 0; part < FINE * FINE; part++) {
                    int color = colors[(y * FINE + part / FINE) * W + x * FINE + part % FINE];
                    if (color == 0) continue;
                    count++;
                    red += color >> 16 & 255;
                    green += color >> 8 & 255;
                    blue += color & 255;
                }
                if (count > 0) out[y * wide + x] = 255 * count / (FINE * FINE) << 24 | red / count << 16 | green / count << 8 | blue / count;
            }
        }
        return image;
    }

    private static float sin(float degrees) {
        return (float) Math.sin(Math.toRadians(degrees));
    }

    private static float cos(float degrees) {
        return (float) Math.cos(Math.toRadians(degrees));
    }
}
