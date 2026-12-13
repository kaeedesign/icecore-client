package dev.icecore.client.modern;

import com.mojang.blaze3d.platform.InputConstants;
import net.minecraft.client.CameraType;
import net.minecraft.client.Minecraft;

/** 360° view: while active the camera orbits the player in third person without turning the player. */
public final class IcecoreFreelook {
    private static boolean active;
    private static boolean keyWasDown;
    private static float cameraYaw;
    private static float cameraPitch;
    private static CameraType previousCamera = CameraType.FIRST_PERSON;

    public static boolean active() { return active; }
    public static float yaw() { return cameraYaw; }
    public static float pitch() { return cameraPitch; }

    /** Called once per client tick to follow the configured key. */
    public static void tick(Minecraft client) {
        boolean usable = IcecoreModernClient.freelookEnabled && client.level != null && client.player != null && client.gui.screen() == null;
        boolean down = usable && IcecoreKeys.down(IcecoreModernClient.freelookKeyCode());
        if (!usable) {
            // A screen opening mid-look (chat, inventory) ends a hold-to-look but keeps a toggled view.
            if (active && (IcecoreModernClient.freelookHold || client.player == null || !IcecoreModernClient.freelookEnabled)) stop(client);
        } else if (IcecoreModernClient.freelookHold) {
            if (down && !active) start(client);
            else if (!down && active) stop(client);
        } else if (down && !keyWasDown) {
            if (active) stop(client);
            else start(client);
        }
        keyWasDown = down;
    }

    /** Mouse movement while active turns the camera instead of the player (same scale vanilla uses in Entity.turn). */
    public static void turn(double deltaX, double deltaY) {
        float sensitivity = IcecoreModernClient.freelookSensitivity;
        cameraYaw += (float) deltaX * 0.15F * sensitivity;
        cameraPitch += (float) deltaY * 0.15F * sensitivity * (IcecoreModernClient.freelookInvert ? -1.0F : 1.0F);
        cameraPitch = Math.max(-90.0F, Math.min(90.0F, cameraPitch));
    }

    private static void start(Minecraft client) {
        active = true;
        cameraYaw = client.player.getYRot();
        cameraPitch = client.player.getXRot();
        previousCamera = client.options.getCameraType();
        if (previousCamera.isFirstPerson()) client.options.setCameraType(CameraType.THIRD_PERSON_BACK);
    }

    private static void stop(Minecraft client) {
        if (!active) return;
        active = false;
        client.options.setCameraType(previousCamera);
    }

    private IcecoreFreelook() {
    }
}
