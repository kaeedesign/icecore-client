package dev.icecore.client.ui;

import org.lwjgl.opengl.GL11;
import org.lwjgl.opengl.GL13;
import org.lwjgl.opengl.GL14;
import org.lwjgl.opengl.GL15;
import org.lwjgl.opengl.GL20;
import org.lwjgl.opengl.Display;
import org.lwjgl.opengl.GL;
import org.lwjgl.nanovg.NVGColor;
import org.lwjgl.nanovg.NVGPaint;
import org.lwjgl.nanovg.NanoVG;
import org.lwjgl.nanovg.NanoVGGL2;

import java.awt.Font;
import java.awt.FontMetrics;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.util.HashMap;
import java.util.Map;

public final class IcecoreMenuTheme {
    public static final int PANEL = 0xC411171C;
    public static final int SIDEBAR = 0xB2151C22;
    public static final int CHIP = 0xFF353F49;
    public static final int CARD = 0x59232D32;
    public static final int SURFACE = 0xFF303A44;
    public static final int SURFACE_HOVER = 0xFF3B4652;
    public static final int BORDER = 0x66505C68;
    public static final int TEXT = 0xFFF0F3F8;
    public static final int MUTED = 0xFF9BA6B3;
    public static final int SUBTLE = 0xFFB7C0C9;
    public static final int ACCENT = 0xFF385CFF;
    public static final int ACCENT_DARK = 0xFF2547D8;
    public static final int ACCENT_SOFT = 0x55385CFF;
    public static final int FAVORITE = 0xFFFFD700;
    public static final int ICON_TINT = 0xBFDFEAFF;
    public static final int SHADOW = 0xFF000000;
    public static final int TEXT_HEIGHT = 14;

    public static final float TITLE = 18.0F;
    public static final float HEADING = 15.0F;
    public static final float BODY = 14.0F;
    public static final float LABEL = 13.0F;
    public static final float SMALL = 12.0F;
    public static final float CAPTION = 11.0F;
    public static final float EYEBROW = 11.0F;

    public static final float R_XS = 6.0F;
    public static final float R_SM = 8.0F;
    public static final float R_MD = 10.0F;
    public static final float R_LG = 12.0F;
    public static final float R_WINDOW = 16.0F;
    public static final float R_NAV_ENTRY = R_SM;
    public static final float R_CARD = 16.0F;
    public static final float R_CHECKBOX = R_XS;
    public static final float R_BUTTON = 5.0F;
    public static final float R_POPUP = R_MD;

    public static final int FONT_REGULAR = 0;
    public static final int FONT_MEDIUM = 1;
    public static final int FONT_SEMIBOLD = 2;

    private static final int FIRST_CHAR = 32;
    private static final int LAST_CHAR = 383;
    private static final int FONT_SIZE = 72;
    private static final float FONT_SCALE = 6.0F;
    private static final int CELL_WIDTH = 120;
    private static final int CELL_HEIGHT = 114;
    private static final int COLUMNS = 16;
    private static final int ROWS = 22;
    private static final int ATLAS_WIDTH = CELL_WIDTH * COLUMNS;
    private static final int ATLAS_HEIGHT = CELL_HEIGHT * ROWS;
    private static final String[] FONT_FILES = {"DMSans-Regular.ttf", "DMSans-Medium.ttf", "DMSans-Bold.ttf"};
    @SuppressWarnings("unchecked")
    private static final Map<Character, Glyph>[] GLYPHS = new Map[] {
        new HashMap<Character, Glyph>(), new HashMap<Character, Glyph>(), new HashMap<Character, Glyph>()
    };
    private static final int[] TEXTURES = new int[3];
    private static final int[] FONT_HEIGHTS = new int[3];
    private static boolean initialized;
    private static int shapeProgram;
    private static int shapePointsLocation;
    private static int shapeParamsLocation;
    private static int shapeColorLocation;
    private static boolean shapeUnavailable;
    private static long nanoVGContext;
    private static boolean nanoVGUnavailable;
    private static boolean nanoVGFrameOpen;
    private static ByteBuffer[] nanoVGFontData;
    private static NVGColor nanoVGColor;
    private static NVGColor nanoVGColor2;
    private static NVGPaint nanoVGPaint;
    private static int sdfProgram;
    private static int sdfSizeLocation;
    private static int sdfRadiiLocation;
    private static int sdfColorLocation;
    private static int sdfColor2Location;
    private static int sdfDirectionLocation;
    private static int logoTexture;
    private static boolean logoUnavailable;
    private static boolean sdfUnavailable;

    private IcecoreMenuTheme() {
    }

    public static void beginFrame(int width, int height) {
        if (nanoVGUnavailable || width <= 0 || height <= 0) return;
        try {
            initializeNanoVG();
            float pixelRatio = Math.max(Display.getWidth() / (float) width, Display.getHeight() / (float) height);
            NanoVG.nvgBeginFrame(nanoVGContext, width, height, pixelRatio);
            nanoVGFrameOpen = true;
        } catch (LinkageError | RuntimeException exception) {
            disableNanoVG(exception);
        }
    }

    public static void endFrame() {
        if (!nanoVGFrameOpen) return;
        // NanoVG changes depth, cull, blend, stencil, texture, program and buffer state without restoring it. Minecraft
        // caches that state, so leaking it breaks world rendering behind the menu on the next frame.
        int previousProgram = GL11.glGetInteger(GL20.GL_CURRENT_PROGRAM);
        int previousArrayBuffer = GL11.glGetInteger(GL15.GL_ARRAY_BUFFER_BINDING);
        int previousElementBuffer = GL11.glGetInteger(GL15.GL_ELEMENT_ARRAY_BUFFER_BINDING);
        int previousActiveTexture = GL11.glGetInteger(GL13.GL_ACTIVE_TEXTURE);
        GL13.glActiveTexture(GL13.GL_TEXTURE0);
        int previousTexture = GL11.glGetInteger(GL11.GL_TEXTURE_BINDING_2D);
        GL11.glPushAttrib(GL11.GL_ALL_ATTRIB_BITS);
        GL11.glPushClientAttrib(0xFFFFFFFF); // GL_CLIENT_ALL_ATTRIB_BITS (named differently in LWJGL 2 and 3)
        try {
            NanoVG.nvgEndFrame(nanoVGContext);
        } catch (LinkageError | RuntimeException exception) {
            disableNanoVG(exception);
        } finally {
            nanoVGFrameOpen = false;
            GL11.glPopClientAttrib();
            GL11.glPopAttrib();
            GL20.glUseProgram(previousProgram);
            GL15.glBindBuffer(GL15.GL_ARRAY_BUFFER, previousArrayBuffer);
            GL15.glBindBuffer(GL15.GL_ELEMENT_ARRAY_BUFFER, previousElementBuffer);
            GL13.glActiveTexture(GL13.GL_TEXTURE0);
            GL11.glBindTexture(GL11.GL_TEXTURE_2D, previousTexture);
            GL13.glActiveTexture(previousActiveTexture);
        }
    }

    /** Until {@link #unclip()} nothing is painted outside this area. */
    public static void clip(float left, float top, float right, float bottom) {
        if (nanoVGFrameOpen) NanoVG.nvgScissor(nanoVGContext, left, top, right - left, bottom - top);
    }

    public static void unclip() {
        if (nanoVGFrameOpen) NanoVG.nvgResetScissor(nanoVGContext);
    }

    public static void translate(float x, float y) {
        if (!nanoVGFrameOpen) return;
        NanoVG.nvgTranslate(nanoVGContext, x, y);
    }

    public static boolean roundedRect(float left, float top, float right, float bottom, float radius, int color) {
        return roundedRect(left, top, right, bottom, radius, radius, radius, radius, color);
    }

    public static boolean roundedRect(float left, float top, float right, float bottom,
        float topLeftRadius, float topRightRadius, float bottomRightRadius, float bottomLeftRadius, int color) {
        if (right <= left || bottom <= top) return true;
        if (nanoVGFrameOpen) {
            try {
                NanoVG.nvgBeginPath(nanoVGContext);
                NanoVG.nvgRoundedRectVarying(nanoVGContext, left, top, right - left, bottom - top,
                    topLeftRadius, topRightRadius, bottomRightRadius, bottomLeftRadius);
                setNanoVGColor(color);
                NanoVG.nvgFill(nanoVGContext);
                return true;
            } catch (LinkageError | RuntimeException exception) {
                disableNanoVG(exception);
            }
        }
        return drawSdfRoundedRect(left, top, right, bottom, topLeftRadius, topRightRadius,
            bottomRightRadius, bottomLeftRadius, color, color, false);
    }

    public static void gradientRect(float left, float top, float right, float bottom, float radius, int from, int to, boolean vertical) {
        if (right <= left || bottom <= top) return;
        drawSdfRoundedRect(left, top, right, bottom, radius, radius, radius, radius, from, to, vertical);
    }

    /** Like {@link #gradientRect} but painted in NanoVG order, so later NanoVG shapes don't cover it. */
    public static void layeredGradientRect(float left, float top, float right, float bottom, float radius, int from, int to, boolean vertical) {
        if (right <= left || bottom <= top) return;
        if (nanoVGFrameOpen) {
            try {
                NanoVG.nvgRGBA((byte) (from >>> 16), (byte) (from >>> 8), (byte) from, (byte) (from >>> 24), nanoVGColor);
                NanoVG.nvgRGBA((byte) (to >>> 16), (byte) (to >>> 8), (byte) to, (byte) (to >>> 24), nanoVGColor2);
                NanoVG.nvgLinearGradient(nanoVGContext, left, top, vertical ? left : right, vertical ? bottom : top, nanoVGColor, nanoVGColor2, nanoVGPaint);
                NanoVG.nvgBeginPath(nanoVGContext);
                NanoVG.nvgRoundedRect(nanoVGContext, left, top, right - left, bottom - top, Math.min(radius, Math.min(right - left, bottom - top) / 2.0F));
                NanoVG.nvgFillPaint(nanoVGContext, nanoVGPaint);
                NanoVG.nvgFill(nanoVGContext);
                return;
            } catch (LinkageError | RuntimeException exception) {
                disableNanoVG(exception);
            }
        }
        drawSdfRoundedRect(left, top, right, bottom, radius, radius, radius, radius, from, to, vertical);
    }

    /** A thin line around a rounded area, from one colour at the top to another at the bottom. */
    public static void outline(float left, float top, float right, float bottom, float radius, float thickness, int from, int to) {
        if (!nanoVGFrameOpen || right <= left || bottom <= top) return;
        try {
            float half = thickness / 2.0F;
            NanoVG.nvgRGBA((byte) (from >>> 16), (byte) (from >>> 8), (byte) from, (byte) (from >>> 24), nanoVGColor);
            NanoVG.nvgRGBA((byte) (to >>> 16), (byte) (to >>> 8), (byte) to, (byte) (to >>> 24), nanoVGColor2);
            NanoVG.nvgLinearGradient(nanoVGContext, left, top, left, bottom, nanoVGColor, nanoVGColor2, nanoVGPaint);
            NanoVG.nvgBeginPath(nanoVGContext);
            NanoVG.nvgRoundedRect(nanoVGContext, left + half, top + half, right - left - thickness, bottom - top - thickness, Math.max(0.0F, Math.min(radius, (bottom - top) / 2.0F) - half));
            NanoVG.nvgStrokeWidth(nanoVGContext, thickness);
            NanoVG.nvgStrokePaint(nanoVGContext, nanoVGPaint);
            NanoVG.nvgStroke(nanoVGContext);
        } catch (LinkageError | RuntimeException exception) {
            disableNanoVG(exception);
        }
    }

    /** The graphics card paints fast enough here. */
    public static void cached(String slot, String key, float left, float top, float right, float bottom, Runnable painter) {
        painter.run();
    }

    /** A soft round light around (centerX, centerY), only inside the rounded area. */
    public static void glow(float left, float top, float right, float bottom, float radius, float centerX, float centerY, float reach, int color) {
        if (!nanoVGFrameOpen || reach <= 0.0F || color >>> 24 == 0) return;
        try {
            // Two lights on top of each other fall off softly, as the launcher's do.
            for (int layer = 1; layer <= 2; layer++) {
                int strength = (color >>> 24) / 2;
                NanoVG.nvgRGBA((byte) (color >>> 16), (byte) (color >>> 8), (byte) color, (byte) strength, nanoVGColor);
                NanoVG.nvgRGBA((byte) (color >>> 16), (byte) (color >>> 8), (byte) color, (byte) 0, nanoVGColor2);
                NanoVG.nvgRadialGradient(nanoVGContext, centerX, centerY, 0.0F, reach * (layer == 1 ? 1.0F : 0.6F), nanoVGColor, nanoVGColor2, nanoVGPaint);
                NanoVG.nvgBeginPath(nanoVGContext);
                NanoVG.nvgRoundedRect(nanoVGContext, left, top, right - left, bottom - top, radius);
                NanoVG.nvgFillPaint(nanoVGContext, nanoVGPaint);
                NanoVG.nvgFill(nanoVGContext);
            }
        } catch (LinkageError | RuntimeException exception) {
            disableNanoVG(exception);
        }
    }

    private static void uniformColor(int location, int color) {
        GL20.glUniform4f(location, ((color >>> 16) & 255) / 255.0F, ((color >>> 8) & 255) / 255.0F,
            (color & 255) / 255.0F, ((color >>> 24) & 255) / 255.0F);
    }

    private static boolean drawSdfRoundedRect(float left, float top, float right, float bottom,
        float topLeftRadius, float topRightRadius, float bottomRightRadius, float bottomLeftRadius, int color, int color2, boolean vertical) {
        int program = initializeSdfProgram();
        if (program == 0) return false;
        float width = right - left;
        float height = bottom - top;
        float maxRadius = Math.min(width, height) * 0.5F;
        int previousProgram = GL11.glGetInteger(GL20.GL_CURRENT_PROGRAM);
        GL11.glPushAttrib(GL11.GL_ENABLE_BIT | GL11.GL_COLOR_BUFFER_BIT | GL11.GL_CURRENT_BIT | GL11.GL_TEXTURE_BIT);
        try {
            GL11.glEnable(GL11.GL_BLEND);
            GL11.glBlendFunc(GL11.GL_SRC_ALPHA, GL11.GL_ONE_MINUS_SRC_ALPHA);
            GL11.glDisable(GL11.GL_TEXTURE_2D);
            GL11.glDisable(GL11.GL_ALPHA_TEST);
            GL20.glUseProgram(program);
            GL20.glUniform2f(sdfSizeLocation, width, height);
            GL20.glUniform4f(sdfRadiiLocation,
                Math.max(0.0F, Math.min(maxRadius, topLeftRadius)),
                Math.max(0.0F, Math.min(maxRadius, topRightRadius)),
                Math.max(0.0F, Math.min(maxRadius, bottomRightRadius)),
                Math.max(0.0F, Math.min(maxRadius, bottomLeftRadius)));
            uniformColor(sdfColorLocation, color);
            uniformColor(sdfColor2Location, color2);
            GL20.glUniform1f(sdfDirectionLocation, vertical ? 1.0F : 0.0F);
            GL11.glBegin(GL11.GL_QUADS);
            GL11.glTexCoord2f(0.0F, 0.0F); GL11.glVertex2f(left, top);
            GL11.glTexCoord2f(0.0F, 1.0F); GL11.glVertex2f(left, bottom);
            GL11.glTexCoord2f(1.0F, 1.0F); GL11.glVertex2f(right, bottom);
            GL11.glTexCoord2f(1.0F, 0.0F); GL11.glVertex2f(right, top);
            GL11.glEnd();
            return true;
        } finally {
            GL20.glUseProgram(previousProgram);
            GL11.glPopAttrib();
        }
    }

    private static int initializeSdfProgram() {
        if (sdfProgram != 0) return sdfProgram;
        if (sdfUnavailable) return 0;
        String vertexSource = "#version 120\n"
            + "void main() { gl_Position = gl_ModelViewProjectionMatrix * gl_Vertex; gl_TexCoord[0] = gl_MultiTexCoord0; }\n";
        String fragmentSource = "#version 120\n"
            + "uniform vec2 size;\n"
            + "uniform vec4 radii;\n"
            + "uniform vec4 fillColor;\n"
            + "uniform vec4 fillColor2;\n"
            + "uniform float direction;\n"
            + "void main() {\n"
            + "  vec2 point = gl_TexCoord[0].st * size;\n"
            + "  vec2 centered = point - size * 0.5;\n"
            + "  float radius = centered.y < 0.0 ? (centered.x < 0.0 ? radii.x : radii.y) : (centered.x >= 0.0 ? radii.z : radii.w);\n"
            + "  vec2 distancePoint = abs(centered) - size * 0.5 + radius;\n"
            + "  float distanceToEdge = min(max(distancePoint.x, distancePoint.y), 0.0) + length(max(distancePoint, 0.0)) - radius;\n"
            + "  float edge = max(fwidth(distanceToEdge), 0.0001) * 0.75;\n"
            + "  float coverage = 1.0 - smoothstep(-edge, edge, distanceToEdge);\n"
            + "  vec4 paint = mix(fillColor, fillColor2, clamp(direction > 0.5 ? gl_TexCoord[0].t : gl_TexCoord[0].s, 0.0, 1.0));\n"
            + "  gl_FragColor = vec4(paint.rgb, paint.a * coverage);\n"
            + "}\n";
        int vertexShader = compileSdfShader(GL20.GL_VERTEX_SHADER, vertexSource);
        int fragmentShader = compileSdfShader(GL20.GL_FRAGMENT_SHADER, fragmentSource);
        if (vertexShader == 0 || fragmentShader == 0) {
            if (vertexShader != 0) GL20.glDeleteShader(vertexShader);
            if (fragmentShader != 0) GL20.glDeleteShader(fragmentShader);
            sdfUnavailable = true;
            return 0;
        }
        int program = GL20.glCreateProgram();
        GL20.glAttachShader(program, vertexShader);
        GL20.glAttachShader(program, fragmentShader);
        GL20.glLinkProgram(program);
        GL20.glDeleteShader(vertexShader);
        GL20.glDeleteShader(fragmentShader);
        if (GL20.glGetProgrami(program, GL20.GL_LINK_STATUS) == GL11.GL_FALSE) {
            System.err.println("ICECORE SDF rounded-rectangle shader link failed: " + GL20.glGetProgramInfoLog(program, 4096));
            GL20.glDeleteProgram(program);
            sdfUnavailable = true;
            return 0;
        }
        sdfSizeLocation = GL20.glGetUniformLocation(program, "size");
        sdfRadiiLocation = GL20.glGetUniformLocation(program, "radii");
        sdfColorLocation = GL20.glGetUniformLocation(program, "fillColor");
        sdfColor2Location = GL20.glGetUniformLocation(program, "fillColor2");
        sdfDirectionLocation = GL20.glGetUniformLocation(program, "direction");
        sdfProgram = program;
        return sdfProgram;
    }

    public static int uploadImage(BufferedImage image) {
        int width = image.getWidth();
        int height = image.getHeight();
        ByteBuffer pixels = ByteBuffer.allocateDirect(width * height * 4);
        for (int row = 0; row < height; row++) {
            for (int column = 0; column < width; column++) {
                int pixel = image.getRGB(column, row);
                pixels.put((byte) (pixel >>> 16)).put((byte) (pixel >>> 8)).put((byte) pixel).put((byte) (pixel >>> 24));
            }
        }
        pixels.flip();
        int previousTexture = GL11.glGetInteger(GL11.GL_TEXTURE_BINDING_2D);
        int texture = GL11.glGenTextures();
        GL11.glBindTexture(GL11.GL_TEXTURE_2D, texture);
        GL11.glTexParameteri(GL11.GL_TEXTURE_2D, GL14.GL_GENERATE_MIPMAP, GL11.GL_TRUE);
        GL11.glTexParameteri(GL11.GL_TEXTURE_2D, GL11.GL_TEXTURE_MIN_FILTER, GL11.GL_LINEAR_MIPMAP_LINEAR);
        GL11.glTexParameteri(GL11.GL_TEXTURE_2D, GL11.GL_TEXTURE_MAG_FILTER, GL11.GL_LINEAR);
        GL11.glTexParameteri(GL11.GL_TEXTURE_2D, GL11.GL_TEXTURE_WRAP_S, GL11.GL_CLAMP);
        GL11.glTexParameteri(GL11.GL_TEXTURE_2D, GL11.GL_TEXTURE_WRAP_T, GL11.GL_CLAMP);
        GL11.glTexImage2D(GL11.GL_TEXTURE_2D, 0, GL11.GL_RGBA, width, height, 0, GL11.GL_RGBA, GL11.GL_UNSIGNED_BYTE, pixels);
        GL11.glBindTexture(GL11.GL_TEXTURE_2D, previousTexture);
        return texture;
    }

    public static void deleteTexture(int texture) {
        if (texture == 0) return;
        Integer image = nanoVGImages.remove(texture);
        if (image != null && nanoVGContext != 0L) {
            try {
                NanoVG.nvgDeleteImage(nanoVGContext, image);
            } catch (LinkageError | RuntimeException ignored) {
            }
        }
        GL11.glDeleteTextures(texture);
    }

    private static final Map<Integer, Integer> nanoVGImages = new HashMap<Integer, Integer>();

    public static void drawImage(int texture, float left, float top, float right, float bottom, int alpha) {
        if (texture == 0) return;
        if (nanoVGFrameOpen) {
            try {
                Integer image = nanoVGImages.get(texture);
                if (image == null) {
                    image = NanoVGGL2.nvglCreateImageFromHandle(nanoVGContext, texture, 64, 64, NanoVGGL2.NVG_IMAGE_NODELETE);
                    nanoVGImages.put(texture, image);
                }
                NanoVG.nvgImagePattern(nanoVGContext, left, top, right - left, bottom - top, 0.0F, image, Math.max(0, Math.min(255, alpha)) / 255.0F, nanoVGPaint);
                NanoVG.nvgBeginPath(nanoVGContext);
                NanoVG.nvgRect(nanoVGContext, left, top, right - left, bottom - top);
                NanoVG.nvgFillPaint(nanoVGContext, nanoVGPaint);
                NanoVG.nvgFill(nanoVGContext);
                return;
            } catch (LinkageError | RuntimeException exception) {
                disableNanoVG(exception);
            }
        }
        GL11.glPushAttrib(GL11.GL_ENABLE_BIT | GL11.GL_TEXTURE_BIT | GL11.GL_CURRENT_BIT | GL11.GL_COLOR_BUFFER_BIT);
        GL11.glEnable(GL11.GL_TEXTURE_2D);
        GL11.glEnable(GL11.GL_BLEND);
        GL11.glDisable(GL11.GL_ALPHA_TEST);
        GL11.glBlendFunc(GL11.GL_SRC_ALPHA, GL11.GL_ONE_MINUS_SRC_ALPHA);
        GL11.glBindTexture(GL11.GL_TEXTURE_2D, texture);
        GL11.glColor4f(1.0F, 1.0F, 1.0F, Math.max(0, Math.min(255, alpha)) / 255.0F);
        GL11.glBegin(GL11.GL_QUADS);
        GL11.glTexCoord2f(0.0F, 0.0F); GL11.glVertex2f(left, top);
        GL11.glTexCoord2f(0.0F, 1.0F); GL11.glVertex2f(left, bottom);
        GL11.glTexCoord2f(1.0F, 1.0F); GL11.glVertex2f(right, bottom);
        GL11.glTexCoord2f(1.0F, 0.0F); GL11.glVertex2f(right, top);
        GL11.glEnd();
        GL11.glPopAttrib();
    }

    public static void drawLogo(float left, float top, float size, int alpha) {
        if (logoTexture == 0 && !logoUnavailable) {
            try (InputStream stream = IcecoreMenuTheme.class.getResourceAsStream("/assets/icecore/textures/gui/icemedia-logo.png")) {
                BufferedImage image = stream == null ? null : javax.imageio.ImageIO.read(stream);
                if (image == null) logoUnavailable = true;
                else logoTexture = uploadImage(image);
            } catch (IOException exception) {
                logoUnavailable = true;
            }
        }
        drawImage(logoTexture, left, top, left + size, top + size, alpha);
    }

    /** Supplies a colour for each glyph so lyrics can use gradients, rainbow or album colours. */
    public interface GlyphPaint {
        int color(int index, float fraction);
    }

    public static void drawPainted(String text, float x, float y, float scale, float size, int weight, GlyphPaint paint) {
        if (text == null || text.isEmpty()) return;
        initialize();
        int font = fontIndex(weight);
        int fontHeight = FONT_HEIGHTS[font];
        float atlasScale = scale * size / SMALL;
        float total = Math.max(1.0F, measure(text, atlasScale, weight));
        GL11.glPushAttrib(GL11.GL_ENABLE_BIT | GL11.GL_TEXTURE_BIT | GL11.GL_CURRENT_BIT | GL11.GL_COLOR_BUFFER_BIT);
        GL11.glEnable(GL11.GL_TEXTURE_2D);
        GL11.glEnable(GL11.GL_BLEND);
        GL11.glDisable(GL11.GL_ALPHA_TEST);
        GL11.glBlendFunc(GL11.GL_SRC_ALPHA, GL11.GL_ONE_MINUS_SRC_ALPHA);
        GL11.glBindTexture(GL11.GL_TEXTURE_2D, TEXTURES[font]);
        GL11.glBegin(GL11.GL_QUADS);
        float cursor = x;
        for (int index = 0; index < text.length(); index++) {
            Glyph glyph = glyph(font, text.charAt(index));
            float logicalWidth = glyph.width / FONT_SCALE * atlasScale;
            float logicalHeight = fontHeight / FONT_SCALE * atlasScale;
            int color = paint.color(index, (cursor - x + logicalWidth * 0.5F) / total);
            GL11.glColor4f(((color >>> 16) & 255) / 255.0F, ((color >>> 8) & 255) / 255.0F,
                (color & 255) / 255.0F, ((color >>> 24) & 255) / 255.0F);
            float left = glyph.atlasX / (float) ATLAS_WIDTH;
            float top = glyph.atlasY / (float) ATLAS_HEIGHT;
            float right = (glyph.atlasX + glyph.width) / (float) ATLAS_WIDTH;
            float bottom = (glyph.atlasY + fontHeight) / (float) ATLAS_HEIGHT;
            GL11.glTexCoord2f(left, top); GL11.glVertex2f(cursor, y);
            GL11.glTexCoord2f(left, bottom); GL11.glVertex2f(cursor, y + logicalHeight);
            GL11.glTexCoord2f(right, bottom); GL11.glVertex2f(cursor + logicalWidth, y + logicalHeight);
            GL11.glTexCoord2f(right, top); GL11.glVertex2f(cursor + logicalWidth, y);
            cursor += logicalWidth;
        }
        GL11.glEnd();
        GL11.glPopAttrib();
    }

    public static float measureStyled(String text, float scale, float size, int weight) {
        return measure(text, scale * size / SMALL, weight);
    }

    public static void segment(float x1, float y1, float x2, float y2, float thickness, int color) {
        if (nanoVGFrameOpen) {
            try {
                NanoVG.nvgBeginPath(nanoVGContext);
                NanoVG.nvgMoveTo(nanoVGContext, x1, y1);
                NanoVG.nvgLineTo(nanoVGContext, x2, y2);
                NanoVG.nvgLineCap(nanoVGContext, NanoVG.NVG_ROUND);
                NanoVG.nvgStrokeWidth(nanoVGContext, thickness);
                setNanoVGStroke(color);
                NanoVG.nvgStroke(nanoVGContext);
                return;
            } catch (LinkageError | RuntimeException exception) {
                disableNanoVG(exception);
            }
        }
        float pad = thickness + 1.5F;
        float left = Math.min(x1, x2) - pad;
        float top = Math.min(y1, y2) - pad;
        drawShape(left, top, Math.max(x1, x2) + pad, Math.max(y1, y2) + pad,
            x1 - left, y1 - top, x2 - left, y2 - top, 0.0F, thickness * 0.5F, 0.0F, color);
    }

    public static void ring(float centerX, float centerY, float radius, float thickness, int color) {
        if (nanoVGFrameOpen) {
            try {
                NanoVG.nvgBeginPath(nanoVGContext);
                NanoVG.nvgCircle(nanoVGContext, centerX, centerY, radius);
                NanoVG.nvgStrokeWidth(nanoVGContext, thickness);
                setNanoVGStroke(color);
                NanoVG.nvgStroke(nanoVGContext);
                return;
            } catch (LinkageError | RuntimeException exception) {
                disableNanoVG(exception);
            }
        }
        float pad = radius + thickness + 1.5F;
        drawShape(centerX - pad, centerY - pad, centerX + pad, centerY + pad,
            pad, pad, 0.0F, 0.0F, 1.0F, thickness * 0.5F, radius, color);
    }

    public static void circle(float centerX, float centerY, float radius, int color) {
        roundedRect(centerX - radius, centerY - radius, centerX + radius, centerY + radius, radius, color);
    }

    private static void drawShape(float left, float top, float right, float bottom, float ax, float ay, float bx, float by,
        float mode, float halfWidth, float radius, int color) {
        int program = initializeShapeProgram();
        if (program == 0) return;
        int previousProgram = GL11.glGetInteger(GL20.GL_CURRENT_PROGRAM);
        GL11.glPushAttrib(GL11.GL_ENABLE_BIT | GL11.GL_COLOR_BUFFER_BIT | GL11.GL_CURRENT_BIT | GL11.GL_TEXTURE_BIT);
        try {
            GL11.glEnable(GL11.GL_BLEND);
            GL11.glBlendFunc(GL11.GL_SRC_ALPHA, GL11.GL_ONE_MINUS_SRC_ALPHA);
            GL11.glDisable(GL11.GL_TEXTURE_2D);
            GL11.glDisable(GL11.GL_ALPHA_TEST);
            GL20.glUseProgram(program);
            GL20.glUniform4f(shapePointsLocation, ax, ay, bx, by);
            GL20.glUniform3f(shapeParamsLocation, mode, halfWidth, radius);
            GL20.glUniform4f(shapeColorLocation, ((color >>> 16) & 255) / 255.0F, ((color >>> 8) & 255) / 255.0F,
                (color & 255) / 255.0F, ((color >>> 24) & 255) / 255.0F);
            float width = right - left;
            float height = bottom - top;
            GL11.glBegin(GL11.GL_QUADS);
            GL11.glTexCoord2f(0.0F, 0.0F); GL11.glVertex2f(left, top);
            GL11.glTexCoord2f(0.0F, height); GL11.glVertex2f(left, bottom);
            GL11.glTexCoord2f(width, height); GL11.glVertex2f(right, bottom);
            GL11.glTexCoord2f(width, 0.0F); GL11.glVertex2f(right, top);
            GL11.glEnd();
        } finally {
            GL20.glUseProgram(previousProgram);
            GL11.glPopAttrib();
        }
    }

    private static int initializeShapeProgram() {
        if (shapeProgram != 0) return shapeProgram;
        if (shapeUnavailable) return 0;
        String vertexSource = "#version 120\n"
            + "void main() { gl_Position = gl_ModelViewProjectionMatrix * gl_Vertex; gl_TexCoord[0] = gl_MultiTexCoord0; }\n";
        String fragmentSource = "#version 120\n"
            + "uniform vec4 points;\n"
            + "uniform vec3 params;\n"
            + "uniform vec4 fillColor;\n"
            + "void main() {\n"
            + "  vec2 p = gl_TexCoord[0].st;\n"
            + "  float d;\n"
            + "  if (params.x < 0.5) {\n"
            + "    vec2 pa = p - points.xy;\n"
            + "    vec2 ba = points.zw - points.xy;\n"
            + "    float h = clamp(dot(pa, ba) / max(dot(ba, ba), 0.0001), 0.0, 1.0);\n"
            + "    d = length(pa - ba * h) - params.y;\n"
            + "  } else {\n"
            + "    d = abs(length(p - points.xy) - params.z) - params.y;\n"
            + "  }\n"
            + "  float edge = max(fwidth(d), 0.0001) * 0.75;\n"
            + "  gl_FragColor = vec4(fillColor.rgb, fillColor.a * (1.0 - smoothstep(-edge, edge, d)));\n"
            + "}\n";
        int vertexShader = compileSdfShader(GL20.GL_VERTEX_SHADER, vertexSource);
        int fragmentShader = compileSdfShader(GL20.GL_FRAGMENT_SHADER, fragmentSource);
        if (vertexShader == 0 || fragmentShader == 0) {
            if (vertexShader != 0) GL20.glDeleteShader(vertexShader);
            if (fragmentShader != 0) GL20.glDeleteShader(fragmentShader);
            shapeUnavailable = true;
            return 0;
        }
        int program = GL20.glCreateProgram();
        GL20.glAttachShader(program, vertexShader);
        GL20.glAttachShader(program, fragmentShader);
        GL20.glLinkProgram(program);
        GL20.glDeleteShader(vertexShader);
        GL20.glDeleteShader(fragmentShader);
        if (GL20.glGetProgrami(program, GL20.GL_LINK_STATUS) == GL11.GL_FALSE) {
            System.err.println("ICECORE SDF shape shader link failed: " + GL20.glGetProgramInfoLog(program, 4096));
            GL20.glDeleteProgram(program);
            shapeUnavailable = true;
            return 0;
        }
        shapePointsLocation = GL20.glGetUniformLocation(program, "points");
        shapeParamsLocation = GL20.glGetUniformLocation(program, "params");
        shapeColorLocation = GL20.glGetUniformLocation(program, "fillColor");
        shapeProgram = program;
        return shapeProgram;
    }

    private static int compileSdfShader(int shaderType, String source) {
        int shader = GL20.glCreateShader(shaderType);
        GL20.glShaderSource(shader, source);
        GL20.glCompileShader(shader);
        if (GL20.glGetShaderi(shader, GL20.GL_COMPILE_STATUS) == GL11.GL_FALSE) {
            System.err.println("ICECORE SDF rounded-rectangle shader compile failed: " + GL20.glGetShaderInfoLog(shader, 4096));
            GL20.glDeleteShader(shader);
            return 0;
        }
        return shader;
    }

    public static void draw(String text, float x, float y, int color) {
        draw(text, x, y, color, 1.0F);
    }

    public static void draw(String text, float x, float y, int color, float scale) {
        drawStyled(text, x, y, color, scale, SMALL, FONT_REGULAR, 0.0F);
    }

    public static void drawStyled(String text, float x, float y, int color, float scale, float size, int weight) {
        drawStyled(text, x, y, color, scale, size, weight, 0.0F);
    }

    public static void drawStyled(String text, float x, float y, int color, float scale, float size, int weight, float letterSpacing) {
        if (text == null || text.isEmpty()) return;
        if (drawNanoVGText(text, x, y, color, scale, size, weight, letterSpacing)) return;
        initialize();
        int font = fontIndex(weight);
        int fontHeight = FONT_HEIGHTS[font];
        float atlasScale = scale * size / SMALL;
        GL11.glPushAttrib(GL11.GL_ENABLE_BIT | GL11.GL_TEXTURE_BIT | GL11.GL_CURRENT_BIT | GL11.GL_COLOR_BUFFER_BIT);
        GL11.glEnable(GL11.GL_TEXTURE_2D);
        GL11.glEnable(GL11.GL_BLEND);
        GL11.glDisable(GL11.GL_ALPHA_TEST);
        GL11.glBlendFunc(GL11.GL_SRC_ALPHA, GL11.GL_ONE_MINUS_SRC_ALPHA);
        GL11.glBindTexture(GL11.GL_TEXTURE_2D, TEXTURES[font]);
        GL11.glColor4f(((color >>> 16) & 255) / 255.0F, ((color >>> 8) & 255) / 255.0F,
            (color & 255) / 255.0F, ((color >>> 24) & 255) / 255.0F);
        GL11.glBegin(GL11.GL_QUADS);
        float cursor = x;
        for (int index = 0; index < text.length(); index++) {
            Glyph glyph = glyph(font, text.charAt(index));
            float left = glyph.atlasX / (float) ATLAS_WIDTH;
            float top = glyph.atlasY / (float) ATLAS_HEIGHT;
            float right = (glyph.atlasX + glyph.width) / (float) ATLAS_WIDTH;
            float bottom = (glyph.atlasY + fontHeight) / (float) ATLAS_HEIGHT;
            float logicalWidth = glyph.width / FONT_SCALE * atlasScale;
            float logicalHeight = fontHeight / FONT_SCALE * atlasScale;
            GL11.glTexCoord2f(left, top); GL11.glVertex2f(cursor, y);
            GL11.glTexCoord2f(left, bottom); GL11.glVertex2f(cursor, y + logicalHeight);
            GL11.glTexCoord2f(right, bottom); GL11.glVertex2f(cursor + logicalWidth, y + logicalHeight);
            GL11.glTexCoord2f(right, top); GL11.glVertex2f(cursor + logicalWidth, y);
            cursor += logicalWidth + letterSpacing * scale;
        }
        GL11.glEnd();
        GL11.glPopAttrib();
    }

    public static void drawCentered(String text, float centerX, float y, int color) {
        drawCentered(text, centerX, y, color, 1.0F);
    }

    public static void drawCentered(String text, float centerX, float y, int color, float scale) {
        draw(text, centerX - width(text, scale) / 2.0F, y, color, scale);
    }

    public static void drawCenteredStyled(String text, float centerX, float y, int color, float scale, float size, int weight) {
        drawStyled(text, centerX - widthStyled(text, scale, size, 0.0F, weight) / 2.0F, y, color, scale, size, weight);
    }

    public static int width(String text) {
        return width(text, 1.0F);
    }

    public static int width(String text, float scale) {
        return Math.round(measure(text, scale, FONT_REGULAR));
    }

    public static int widthStyled(String text, float scale, float size, float letterSpacing) {
        return widthStyled(text, scale, size, letterSpacing, FONT_REGULAR);
    }

    public static int widthStyled(String text, float scale, float size, float letterSpacing, int weight) {
        if (text == null || text.isEmpty()) return 0;
        return Math.round(measure(text, scale * size / SMALL, weight) + Math.max(0, text.length() - 1) * letterSpacing * scale);
    }

    private static float measure(String text, float scale, int weight) {
        if (text == null || text.isEmpty()) return 0.0F;
        initialize();
        int font = fontIndex(weight);
        float result = 0.0F;
        for (int index = 0; index < text.length(); index++) result += glyph(font, text.charAt(index)).width;
        return result / FONT_SCALE * scale;
    }

    private static int fontIndex(int weight) {
        return Math.max(FONT_REGULAR, Math.min(FONT_SEMIBOLD, weight));
    }

    public static String trimStyled(String text, int maxWidth, float scale, float size, float letterSpacing) {
        if (text == null || widthStyled(text, scale, size, letterSpacing) <= maxWidth) return text == null ? "" : text;
        String suffix = "...";
        int available = maxWidth - widthStyled(suffix, scale, size, letterSpacing);
        int end = 0;
        while (end < text.length() && widthStyled(text.substring(0, end + 1), scale, size, letterSpacing) <= available) end++;
        return text.substring(0, end) + suffix;
    }

    public static String trim(String text, int maxWidth) {
        return trim(text, maxWidth, 1.0F);
    }

    public static String trim(String text, int maxWidth, float scale) {
        if (text == null || width(text, scale) <= maxWidth) return text == null ? "" : text;
        String suffix = "...";
        int available = maxWidth - width(suffix, scale);
        int end = 0;
        while (end < text.length() && width(text.substring(0, end + 1), scale) <= available) end++;
        return text.substring(0, end) + suffix;
    }

    private static Glyph glyph(int font, char value) {
        Glyph result = GLYPHS[font].get(value);
        if (result == null) result = GLYPHS[font].get('?');
        return result;
    }

    private static boolean drawNanoVGText(String text, float x, float y, int color, float scale, float size, int weight, float letterSpacing) {
        if (!nanoVGFrameOpen) return false;
        try {
            NanoVG.nvgFontSize(nanoVGContext, size * scale);
            NanoVG.nvgFontFace(nanoVGContext, fontFace(weight));
            NanoVG.nvgTextLetterSpacing(nanoVGContext, letterSpacing * scale);
            NanoVG.nvgTextAlign(nanoVGContext, NanoVG.NVG_ALIGN_LEFT | NanoVG.NVG_ALIGN_TOP);
            setNanoVGColor(color);
            NanoVG.nvgText(nanoVGContext, x, y, text);
            return true;
        } catch (LinkageError | RuntimeException exception) {
            disableNanoVG(exception);
            return false;
        }
    }

    private static void initializeNanoVG() {
        if (nanoVGContext != 0L) return;
        GL.createCapabilities();
        nanoVGContext = NanoVGGL2.nvgCreate(NanoVGGL2.NVG_ANTIALIAS | NanoVGGL2.NVG_STENCIL_STROKES);
        if (nanoVGContext == 0L) throw new IllegalStateException("NanoVG could not create an OpenGL 2 context.");
        nanoVGColor = NVGColor.create();
        nanoVGColor2 = NVGColor.create();
        nanoVGPaint = NVGPaint.create();
        nanoVGFontData = new ByteBuffer[] {
            loadFontData(FONT_FILES[0]), loadFontData(FONT_FILES[1]), loadFontData(FONT_FILES[2])
        };
        for (int weight = FONT_REGULAR; weight <= FONT_SEMIBOLD; weight++) {
            if (NanoVG.nvgCreateFontMem(nanoVGContext, fontFace(weight), nanoVGFontData[weight], false) < 0) {
                throw new IllegalStateException("NanoVG could not load the font weight " + weight + ".");
            }
        }
    }

    private static String fontFace(int weight) {
        return weight == FONT_SEMIBOLD ? "icecore-semibold" : weight == FONT_MEDIUM ? "icecore-medium" : "icecore-regular";
    }

    private static ByteBuffer loadFontData(String fileName) {
        try (InputStream stream = IcecoreMenuTheme.class.getResourceAsStream("/assets/icecore/fonts/" + fileName)) {
            if (stream == null) throw new IllegalStateException("A font is missing: " + fileName);
            ByteArrayOutputStream output = new ByteArrayOutputStream();
            byte[] chunk = new byte[4096];
            int count;
            while ((count = stream.read(chunk)) != -1) output.write(chunk, 0, count);
            ByteBuffer data = ByteBuffer.allocateDirect(output.size());
            data.put(output.toByteArray());
            data.flip();
            return data;
        } catch (IOException exception) {
            throw new IllegalStateException("Inter font resource could not be read.", exception);
        }
    }

    private static void setNanoVGStroke(int color) {
        NanoVG.nvgRGBA((byte) (color >>> 16), (byte) (color >>> 8), (byte) color, (byte) (color >>> 24), nanoVGColor);
        NanoVG.nvgStrokeColor(nanoVGContext, nanoVGColor);
    }

    private static void setNanoVGColor(int color) {
        NanoVG.nvgRGBA((byte) (color >>> 16), (byte) (color >>> 8), (byte) color, (byte) (color >>> 24), nanoVGColor);
        NanoVG.nvgFillColor(nanoVGContext, nanoVGColor);
    }

    private static void disableNanoVG(Throwable exception) {
        nanoVGUnavailable = true;
        nanoVGFrameOpen = false;
        System.err.println("ICECORE NanoVG disabled; using the OpenGL text fallback: " + exception);
        if (exception.getCause() != null) exception.getCause().printStackTrace();
    }

    private static void initialize() {
        if (initialized) return;
        for (int weight = FONT_REGULAR; weight <= FONT_SEMIBOLD; weight++) buildAtlas(weight);
        initialized = true;
    }

    private static void buildAtlas(int weight) {
        Font font;
        try (InputStream stream = IcecoreMenuTheme.class.getResourceAsStream("/assets/icecore/fonts/" + FONT_FILES[weight])) {
            if (stream == null) throw new IllegalStateException("Poppins font resource is missing.");
            font = Font.createFont(Font.TRUETYPE_FONT, stream).deriveFont((float) FONT_SIZE);
        } catch (Exception exception) {
            font = new Font(Font.SANS_SERIF, weight == FONT_REGULAR ? Font.PLAIN : Font.BOLD, FONT_SIZE);
        }
        Map<Character, Glyph> glyphs = GLYPHS[weight];

        BufferedImage atlas = new BufferedImage(ATLAS_WIDTH, ATLAS_HEIGHT, BufferedImage.TYPE_INT_ARGB);
        Graphics2D graphics = atlas.createGraphics();
        graphics.setFont(font);
        graphics.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
        graphics.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
        graphics.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
        FontMetrics metrics = graphics.getFontMetrics();
        FONT_HEIGHTS[weight] = metrics.getHeight();
        for (int value = FIRST_CHAR; value <= LAST_CHAR; value++) {
            int position = value - FIRST_CHAR;
            int cellX = (position % COLUMNS) * CELL_WIDTH;
            int cellY = (position / COLUMNS) * CELL_HEIGHT;
            int glyphWidth = Math.max(1, metrics.charWidth((char) value));
            graphics.setColor(java.awt.Color.WHITE);
            graphics.drawString(String.valueOf((char) value), cellX + 1, cellY + 1 + metrics.getAscent());
            glyphs.put((char) value, new Glyph(cellX + 1, cellY + 1, glyphWidth));
        }
        graphics.dispose();

        ByteBuffer pixels = ByteBuffer.allocateDirect(ATLAS_WIDTH * ATLAS_HEIGHT * 4);
        int[] line = new int[ATLAS_WIDTH];
        for (int row = 0; row < ATLAS_HEIGHT; row++) {
            atlas.getRGB(0, row, ATLAS_WIDTH, 1, line, 0, ATLAS_WIDTH);
            for (int pixel : line) {
                // White also where the picture is empty: otherwise the edges of letters turn dark.
                pixels.put((byte) 255).put((byte) 255).put((byte) 255);
                pixels.put((byte) (pixel >>> 24));
            }
        }
        pixels.flip();
        int previousTexture = GL11.glGetInteger(GL11.GL_TEXTURE_BINDING_2D);
        int textureId = GL11.glGenTextures();
        GL11.glBindTexture(GL11.GL_TEXTURE_2D, textureId);
        GL11.glTexParameteri(GL11.GL_TEXTURE_2D, GL14.GL_GENERATE_MIPMAP, GL11.GL_TRUE);
        GL11.glTexParameteri(GL11.GL_TEXTURE_2D, GL11.GL_TEXTURE_MIN_FILTER, GL11.GL_LINEAR_MIPMAP_LINEAR);
        GL11.glTexParameteri(GL11.GL_TEXTURE_2D, GL11.GL_TEXTURE_MAG_FILTER, GL11.GL_LINEAR);
        GL11.glTexParameteri(GL11.GL_TEXTURE_2D, GL11.GL_TEXTURE_WRAP_S, GL11.GL_CLAMP);
        GL11.glTexParameteri(GL11.GL_TEXTURE_2D, GL11.GL_TEXTURE_WRAP_T, GL11.GL_CLAMP);
        GL11.glTexImage2D(GL11.GL_TEXTURE_2D, 0, GL11.GL_RGBA, ATLAS_WIDTH, ATLAS_HEIGHT, 0,
            GL11.GL_RGBA, GL11.GL_UNSIGNED_BYTE, pixels);
        GL11.glBindTexture(GL11.GL_TEXTURE_2D, previousTexture);
        TEXTURES[weight] = textureId;
    }

    private static final class Glyph {
        private final int atlasX;
        private final int atlasY;
        private final int width;

        private Glyph(int atlasX, int atlasY, int width) {
            this.atlasX = atlasX;
            this.atlasY = atlasY;
            this.width = width;
        }
    }
}