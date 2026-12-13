package dev.icecore.client.modern.mixin;

import dev.icecore.client.mods.IcecoreHud;
import net.minecraft.client.Camera;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** Zoom. */
@Mixin(Camera.class)
public abstract class CameraZoomMixin {
    @Inject(method = "calculateFov(F)F", at = @At("RETURN"), cancellable = true)
    private void icecore$zoom(float partialTicks, CallbackInfoReturnable<Float> callback) {
        float zoom = IcecoreHud.zoom();
        net.minecraft.client.Minecraft client = net.minecraft.client.Minecraft.getInstance();
        if (IcecoreHud.viewChanged(zoom, (float) client.getWindow().getWidth() / Math.max(1, client.getWindow().getHeight())) && client.levelRenderer != null) client.levelRenderer.needsUpdate();
        if (zoom > 1.0F) callback.setReturnValue(callback.getReturnValue() / zoom);
    }
}
