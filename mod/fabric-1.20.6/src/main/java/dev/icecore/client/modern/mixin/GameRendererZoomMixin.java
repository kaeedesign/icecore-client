package dev.icecore.client.modern.mixin;

import dev.icecore.client.mods.IcecoreHud;
import net.minecraft.client.Camera;
import net.minecraft.client.renderer.GameRenderer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** Zoom; the hand keeps its size. */
@Mixin(GameRenderer.class)
public abstract class GameRendererZoomMixin {
    @Inject(method = "getFov(Lnet/minecraft/client/Camera;FZ)D", at = @At("RETURN"), cancellable = true)
    private void icecore$zoom(Camera camera, float partialTick, boolean useSetting, CallbackInfoReturnable<Double> callback) {
        float zoom = IcecoreHud.zoom();
        net.minecraft.client.Minecraft client = net.minecraft.client.Minecraft.getInstance();
        if (useSetting && IcecoreHud.viewChanged(zoom, (float) client.getWindow().getWidth() / Math.max(1, client.getWindow().getHeight())) && client.levelRenderer != null) client.levelRenderer.needsUpdate();
        if (useSetting && zoom > 1.0F) callback.setReturnValue(callback.getReturnValue() / zoom);
    }
}
