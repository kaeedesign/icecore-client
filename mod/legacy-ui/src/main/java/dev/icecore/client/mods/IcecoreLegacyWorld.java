package dev.icecore.client.mods;

import org.lwjgl.BufferUtils;
import org.lwjgl.opengl.GL11;

import java.nio.FloatBuffer;

/** Hands the matrices of the world being drawn to the waypoints. */
public final class IcecoreLegacyWorld {
    private static final FloatBuffer MODEL = BufferUtils.createFloatBuffer(16);
    private static final FloatBuffer PROJECTION = BufferUtils.createFloatBuffer(16);

    public static void capture(double cameraX, double cameraY, double cameraZ) {
        if (!IcecoreWaypoints.visible()) return;
        MODEL.clear();
        PROJECTION.clear();
        GL11.glGetFloat(GL11.GL_MODELVIEW_MATRIX, MODEL);
        GL11.glGetFloat(GL11.GL_PROJECTION_MATRIX, PROJECTION);
        IcecoreWaypoints.capture(MODEL, PROJECTION, cameraX, cameraY, cameraZ);
    }

    private IcecoreLegacyWorld() {
    }
}
