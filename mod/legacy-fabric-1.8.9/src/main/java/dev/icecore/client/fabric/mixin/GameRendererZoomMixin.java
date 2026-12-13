package dev.icecore.client.fabric.mixin;

import dev.icecore.client.mods.IcecoreHud;
import net.minecraft.client.render.GameRenderer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** Zoom; the hand keeps its size. */
@Mixin(GameRenderer.class)
public abstract class GameRendererZoomMixin {
    @Inject(method = "getFov", at = @At("RETURN"), cancellable = true)
    private void icecore$zoom(float tickDelta, boolean changingFov, CallbackInfoReturnable<Float> callback) {
        float zoom = IcecoreHud.zoom();
        net.minecraft.client.MinecraftClient client = net.minecraft.client.MinecraftClient.getInstance();
        if (changingFov && IcecoreHud.viewChanged(zoom, (float) client.width / Math.max(1, client.height)) && client.worldRenderer != null) client.worldRenderer.scheduleTerrainUpdate();
        if (changingFov && zoom > 1.0F) callback.setReturnValue(callback.getReturnValue() / zoom);
    }
}
