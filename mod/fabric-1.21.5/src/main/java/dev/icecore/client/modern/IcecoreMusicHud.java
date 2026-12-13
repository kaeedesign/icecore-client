package dev.icecore.client.modern;

import dev.icecore.client.modern.mixin.GameRendererAccessor;
import dev.icecore.client.mods.IcecoreHud;
import dev.icecore.client.mods.IcecoreWaypoints;
import net.minecraft.client.Camera;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.world.phys.Vec3;

/** Draws lyrics and the now-playing widget on the in-game HUD; {@link IcecoreHudLayer} decides what goes where. */
public final class IcecoreMusicHud {
    public static void render(GuiGraphics graphics) {
        Minecraft client = Minecraft.getInstance();
        if (client.player == null || client.options.hideGui) return;
        boolean flat = client.screen == null && !client.getDebugOverlay().showDebugScreen();
        if (!client.getDebugOverlay().showDebugScreen() && !(client.screen instanceof IcecoreScreen) && !(client.screen instanceof IcecoreHudEditor) && !(client.screen instanceof IcecoreMapScreen)) {
            if (IcecoreWaypoints.visible()) {
                int width = graphics.guiWidth(), height = graphics.guiHeight();
                IcecoreHudLayer.View view = view(client);
                IcecoreWaypoints.render(IcecoreCanvas.of(graphics), width, height, view.cameraX, view.cameraY, view.cameraZ,
                    (x, y, z) -> IcecoreHudLayer.point(width, height, view, x, y, z));
            }
            IcecoreHud.render(IcecoreCanvas.of(graphics), graphics.guiWidth(), graphics.guiHeight());
        }
        IcecoreHudLayer.render(graphics.guiWidth(), graphics.guiHeight(), (float) client.getWindow().getGuiScale(), view(client), flat,
            (surface, x, y, w, h) -> surface.draw(graphics, x, y, w, h, surface.opacity));
    }

    private static IcecoreHudLayer.View view(Minecraft client) {
        float partial = client.getDeltaTracker().getGameTimeDeltaPartialTick(true);
        Camera camera = client.gameRenderer.getMainCamera();
        Vec3 position = camera.getPosition();
        Vec3 eyes = client.player.getEyePosition(partial);
        IcecoreHudLayer.View view = new IcecoreHudLayer.View();
        view.eyeX = eyes.x;
        view.eyeY = eyes.y;
        view.eyeZ = eyes.z;
        view.cameraX = position.x;
        view.cameraY = position.y;
        view.cameraZ = position.z;
        view.playerYaw = client.player.getViewYRot(partial);
        view.cameraYaw = camera.getYRot();
        view.cameraPitch = camera.getXRot();
        view.fov = (float) ((GameRendererAccessor) client.gameRenderer).icecore$fov(camera, partial, true);
        return view;
    }

    private IcecoreMusicHud() {
    }
}
