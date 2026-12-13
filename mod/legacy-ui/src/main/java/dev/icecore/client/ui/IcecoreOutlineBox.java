package dev.icecore.client.ui;

import dev.icecore.client.mods.IcecoreOutline;
import org.lwjgl.opengl.GL11;
import org.lwjgl.opengl.GL13;

/** The block outline of Minecraft 1.8.9; the place is relative to the camera. */
public final class IcecoreOutlineBox {
    public static void draw(double x0, double y0, double z0, double x1, double y1, double z1) {
        double[] x = {x0, x1}, y = {y0, y1}, z = {z0, z1};
        GL11.glPushAttrib(GL11.GL_ENABLE_BIT | GL11.GL_CURRENT_BIT | GL11.GL_LINE_BIT | GL11.GL_DEPTH_BUFFER_BIT | GL11.GL_COLOR_BUFFER_BIT);
        GL11.glEnable(GL11.GL_BLEND);
        GL11.glBlendFunc(GL11.GL_SRC_ALPHA, GL11.GL_ONE_MINUS_SRC_ALPHA);
        GL11.glDisable(GL11.GL_TEXTURE_2D);
        GL11.glDisable(GL11.GL_LIGHTING);
        GL11.glDisable(GL11.GL_CULL_FACE);
        GL11.glDisable(GL11.GL_ALPHA_TEST);
        GL11.glDepthMask(false);
        int fill = IcecoreOutline.fill();
        if (fill != 0) {
            color(fill);
            GL11.glBegin(GL11.GL_QUADS);
            for (int side = 0; side < 2; side++) {
                quad(x[side], y0, z0, x[side], y1, z0, x[side], y1, z1, x[side], y0, z1);
                quad(x0, y[side], z0, x1, y[side], z0, x1, y[side], z1, x0, y[side], z1);
                quad(x0, y0, z[side], x1, y0, z[side], x1, y1, z[side], x0, y1, z[side]);
            }
            GL11.glEnd();
        }
        color(IcecoreOutline.lines());
        GL11.glLineWidth(IcecoreOutline.width());
        GL11.glBegin(GL11.GL_LINES);
        for (int a = 0; a < 2; a++) {
            for (int b = 0; b < 2; b++) {
                GL11.glVertex3d(x0, y[a], z[b]);
                GL11.glVertex3d(x1, y[a], z[b]);
                GL11.glVertex3d(x[a], y0, z[b]);
                GL11.glVertex3d(x[a], y1, z[b]);
                GL11.glVertex3d(x[a], y[b], z0);
                GL11.glVertex3d(x[a], y[b], z1);
            }
        }
        GL11.glEnd();
        GL11.glPopAttrib();
    }

    /** The edges of a box in one colour, hidden behind blocks like everything else. */
    public static void lines(double x0, double y0, double z0, double x1, double y1, double z1, int color, float width) {
        double[] x = {x0, x1}, y = {y0, y1}, z = {z0, z1};
        GL11.glPushAttrib(GL11.GL_ENABLE_BIT | GL11.GL_TEXTURE_BIT | GL11.GL_CURRENT_BIT | GL11.GL_LINE_BIT | GL11.GL_DEPTH_BUFFER_BIT | GL11.GL_COLOR_BUFFER_BIT);
        GL13.glActiveTexture(GL13.GL_TEXTURE1);
        GL11.glDisable(GL11.GL_TEXTURE_2D);
        GL13.glActiveTexture(GL13.GL_TEXTURE0);
        GL11.glDisable(GL11.GL_TEXTURE_2D);
        GL11.glDisable(GL11.GL_LIGHTING);
        GL11.glDisable(GL11.GL_BLEND);
        GL11.glDisable(GL11.GL_ALPHA_TEST);
        GL11.glEnable(GL11.GL_DEPTH_TEST);
        GL11.glDepthMask(false);
        color(color | 0xFF000000);
        GL11.glLineWidth(width);
        GL11.glBegin(GL11.GL_LINES);
        for (int a = 0; a < 2; a++) {
            for (int b = 0; b < 2; b++) {
                GL11.glVertex3d(x0, y[a], z[b]);
                GL11.glVertex3d(x1, y[a], z[b]);
                GL11.glVertex3d(x[a], y0, z[b]);
                GL11.glVertex3d(x[a], y1, z[b]);
                GL11.glVertex3d(x[a], y[b], z0);
                GL11.glVertex3d(x[a], y[b], z1);
            }
        }
        GL11.glEnd();
        GL11.glPopAttrib();
    }

    private static void color(int color) {
        GL11.glColor4f((color >> 16 & 255) / 255.0F, (color >> 8 & 255) / 255.0F, (color & 255) / 255.0F, (color >>> 24) / 255.0F);
    }

    private static void quad(double ax, double ay, double az, double bx, double by, double bz, double cx, double cy, double cz, double dx, double dy, double dz) {
        GL11.glVertex3d(ax, ay, az);
        GL11.glVertex3d(bx, by, bz);
        GL11.glVertex3d(cx, cy, cz);
        GL11.glVertex3d(dx, dy, dz);
    }

    private IcecoreOutlineBox() {
    }
}
