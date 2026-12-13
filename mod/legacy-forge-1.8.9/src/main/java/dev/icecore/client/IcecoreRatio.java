package dev.icecore.client;

import dev.icecore.client.mods.IcecoreHud;
import net.minecraft.client.Minecraft;
import org.lwjgl.util.glu.Project;

/** Called by the game's camera, see IcecoreTransformer. */
public final class IcecoreRatio {
    public static void gluPerspective(float fov, float aspect, float near, float far) {
        Minecraft client = Minecraft.getMinecraft();
        Project.gluPerspective(fov, aspect / IcecoreHud.stretch((float) client.displayWidth / Math.max(1, client.displayHeight)), near, far);
    }

    private IcecoreRatio() {
    }
}
