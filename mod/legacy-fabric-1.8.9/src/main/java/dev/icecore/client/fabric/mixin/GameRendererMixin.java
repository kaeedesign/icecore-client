package dev.icecore.client.fabric.mixin;

import dev.icecore.client.media.IcecoreLyricsRenderer;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.render.GameRenderer;
import net.minecraft.client.render.entity.EntityRenderDispatcher;
import net.minecraft.entity.Entity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(GameRenderer.class)
public abstract class GameRendererMixin {
    @Inject(method = "render(FJ)V", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/render/GameRenderer;renderWorld(FJ)V", shift = At.Shift.AFTER))
    private void icecore$post(float tickDelta, long limitTime, CallbackInfo callbackInfo) {
        MinecraftClient client = MinecraftClient.getInstance();
        if (client.player != null) dev.icecore.client.mods.IcecoreLegacyPost.render(client.width, client.height, client.currentScreen != null, client.player.yaw, client.player.pitch, client.options.fov);
    }

    // The world camera matrices are still active right before the first-person hand pass.
    @Inject(method = "renderHand(FI)V", at = @At("HEAD"))
    private void icecore$renderWorldLyrics(float tickDelta, int anaglyphFilter, CallbackInfo callbackInfo) {
        MinecraftClient client = MinecraftClient.getInstance();
        Entity viewer = client.player;
        if (viewer == null || client.options.hudHidden) return;
        EntityRenderDispatcher dispatcher = client.getEntityRenderManager();
        dev.icecore.client.mods.IcecoreLegacyWorld.capture(dispatcher.cameraX, dispatcher.cameraY, dispatcher.cameraZ);
        double x = viewer.prevTickX + (viewer.x - viewer.prevTickX) * tickDelta - dispatcher.cameraX;
        double y = viewer.prevTickY + (viewer.y - viewer.prevTickY) * tickDelta + viewer.getEyeHeight() - dispatcher.cameraY;
        double z = viewer.prevTickZ + (viewer.z - viewer.prevTickZ) * tickDelta - dispatcher.cameraZ;
        float yaw = viewer.prevYaw + (viewer.yaw - viewer.prevYaw) * tickDelta;
        IcecoreLyricsRenderer.renderWorld(x, y, z, yaw, dispatcher.yaw, dispatcher.pitch, client.options.perspective == 2,
            dispatcher.cameraX, dispatcher.cameraY, dispatcher.cameraZ);
    }
}
