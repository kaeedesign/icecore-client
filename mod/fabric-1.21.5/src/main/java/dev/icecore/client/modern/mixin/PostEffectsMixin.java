package dev.icecore.client.modern.mixin;

import dev.icecore.client.modern.IcecorePostEffects;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.GameRenderer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Motion Blur and Vibrance, over the finished world and under the HUD. */
@Mixin(GameRenderer.class)
public abstract class PostEffectsMixin {
    @Inject(method = "render(Lnet/minecraft/client/DeltaTracker;Z)V", at = @At(value = "INVOKE", target = "Lcom/mojang/blaze3d/systems/CommandEncoder;clearDepthTexture(Lcom/mojang/blaze3d/textures/GpuTexture;D)V", ordinal = 0))
    private void icecore$post(net.minecraft.client.DeltaTracker deltaTracker, boolean advance, CallbackInfo callback) {
        IcecorePostEffects.render(Minecraft.getInstance().getMainRenderTarget().width, Minecraft.getInstance().getMainRenderTarget().height);
    }
}
