package dev.icecore.client.fabric;

import org.lwjgl.opengl.GL11;
import org.lwjgl.opengl.GL13;
import org.lwjgl.opengl.GL14;

/** What later versions of the game offer for drawing; this one talks to OpenGL directly. */
public final class GlStateManager {
    public static void activeTexture(int unit) { GL13.glActiveTexture(unit); }
    public static void alphaFunc(int function, float value) { GL11.glAlphaFunc(function, value); }
    public static void blendFuncSeparate(int source, int target, int sourceAlpha, int targetAlpha) { GL14.glBlendFuncSeparate(source, target, sourceAlpha, targetAlpha); }
    public static void clear(int mask) { GL11.glClear(mask); }
    public static void clearColor(float red, float green, float blue, float alpha) { GL11.glClearColor(red, green, blue, alpha); }
    public static void color(float red, float green, float blue, float alpha) { GL11.glColor4f(red, green, blue, alpha); }
    public static void disableDepthTest() { GL11.glDisable(GL11.GL_DEPTH_TEST); }
    public static void enableDepthTest() { GL11.glEnable(GL11.GL_DEPTH_TEST); }
    public static void disableFog() { GL11.glDisable(GL11.GL_FOG); }
    public static void disableLighting() { GL11.glDisable(GL11.GL_LIGHTING); }
    public static void enableRescaleNormal() { GL11.glEnable(0x803A); }
    public static void disableRescaleNormal() { GL11.glDisable(0x803A); }
    public static void enableTexture() { GL11.glEnable(GL11.GL_TEXTURE_2D); }
    public static void disableTexture() { GL11.glDisable(GL11.GL_TEXTURE_2D); }
    public static void enableAlphaTest() { GL11.glEnable(GL11.GL_ALPHA_TEST); }
    public static void enableBlend() { GL11.glEnable(GL11.GL_BLEND); }
    public static void enableColorMaterial() { GL11.glEnable(GL11.GL_COLOR_MATERIAL); }
    public static void loadIdentity() { GL11.glLoadIdentity(); }
    public static void matrixMode(int mode) { GL11.glMatrixMode(mode); }
    public static void ortho(double left, double right, double bottom, double top, double near, double far) { GL11.glOrtho(left, right, bottom, top, near, far); }
    public static void pushMatrix() { GL11.glPushMatrix(); }
    public static void popMatrix() { GL11.glPopMatrix(); }
    public static void rotate(float angle, float x, float y, float z) { GL11.glRotatef(angle, x, y, z); }
    public static void scale(float x, float y, float z) { GL11.glScalef(x, y, z); }
    public static void translate(float x, float y, float z) { GL11.glTranslatef(x, y, z); }
    public static void viewport(int x, int y, int width, int height) { GL11.glViewport(x, y, width, height); }

    private GlStateManager() {
    }
}
