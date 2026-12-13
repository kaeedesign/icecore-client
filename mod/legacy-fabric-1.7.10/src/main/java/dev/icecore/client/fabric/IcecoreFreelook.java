package dev.icecore.client.fabric;

import net.minecraft.client.MinecraftClient;
import dev.icecore.client.mods.IcecoreLegacyKeys;

/** 360° view: while active the camera orbits the player independently of where the player is looking. */
public final class IcecoreFreelook {
    private static boolean active;
    private static boolean keyWasDown;
    private static float cameraYaw;
    private static float cameraPitch;
    private static int previousPerspective;

    public static boolean active() { return active; }
    public static float yaw() { return cameraYaw; }
    public static float pitch() { return cameraPitch; }

    /** Called once per client tick to follow the configured key. */
    public static void tick(MinecraftClient client) {
        boolean usable = IcecoreFabricClient.freelookEnabled && client.world != null && client.field_3805 != null && client.currentScreen == null;
        boolean down = usable && IcecoreLegacyKeys.down(IcecoreFabricClient.freelookKeyCode());
        if (!usable) {
            stop(client);
        } else if (IcecoreFabricClient.freelookHold) {
            if (down && !active) start(client);
            else if (!down && active) stop(client);
        } else if (down && !keyWasDown) {
            if (active) stop(client);
            else start(client);
        }
        keyWasDown = down;
    }

    /** Mouse movement while active turns the camera instead of the player (same scale vanilla uses). */
    public static void turn(float deltaX, float deltaY) {
        float sensitivity = IcecoreFabricClient.freelookSensitivity;
        cameraYaw += deltaX * 0.15F * sensitivity;
        cameraPitch -= deltaY * 0.15F * sensitivity * (IcecoreFabricClient.freelookInvert ? -1.0F : 1.0F);
        cameraPitch = Math.max(-90.0F, Math.min(90.0F, cameraPitch));
    }

    private static net.minecraft.entity.Entity swapped;
    private static float savedYaw;
    private static float savedPitch;
    private static float savedPrevYaw;
    private static float savedPrevPitch;

    /** Temporarily gives the camera entity the freelook angles while vanilla sets up the camera. */
    public static void swapIn(net.minecraft.entity.Entity entity) {
        if (!active || entity == null || swapped != null) return;
        swapped = entity;
        savedYaw = entity.yaw;
        savedPitch = entity.pitch;
        savedPrevYaw = entity.prevYaw;
        savedPrevPitch = entity.prevPitch;
        entity.yaw = entity.prevYaw = cameraYaw;
        entity.pitch = entity.prevPitch = cameraPitch;
    }

    public static void swapOut() {
        net.minecraft.entity.Entity entity = swapped;
        if (entity == null) return;
        swapped = null;
        entity.yaw = savedYaw;
        entity.pitch = savedPitch;
        entity.prevYaw = savedPrevYaw;
        entity.prevPitch = savedPrevPitch;
    }

    private static void start(MinecraftClient client) {
        active = true;
        cameraYaw = client.field_3805.yaw;
        cameraPitch = client.field_3805.pitch;
        previousPerspective = client.options.perspective;
        if (client.options.perspective == 0) client.options.perspective = 1;
    }

    private static void stop(MinecraftClient client) {
        if (!active) return;
        active = false;
        client.options.perspective = previousPerspective;
    }

    private IcecoreFreelook() {
    }
}
