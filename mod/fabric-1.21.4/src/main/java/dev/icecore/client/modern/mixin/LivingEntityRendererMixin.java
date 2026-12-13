package dev.icecore.client.modern.mixin;

import dev.icecore.client.modern.IcecoreModernClient;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.entity.LivingEntityRenderer;
import net.minecraft.world.entity.LivingEntity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** Vanilla never draws the local player's name tag; show it in third person so the logo is visible there too. */
@Mixin(LivingEntityRenderer.class)
public abstract class LivingEntityRendererMixin {
    @Inject(method = "shouldShowName(Lnet/minecraft/world/entity/LivingEntity;D)Z", at = @At("HEAD"), cancellable = true)
    private void icecore$ownName(LivingEntity entity, double distance, CallbackInfoReturnable<Boolean> callback) {
        Minecraft client = Minecraft.getInstance();
        if (entity != client.player || !IcecoreModernClient.ownNametag) return;
        callback.setReturnValue(!client.options.getCameraType().isFirstPerson() && !client.options.hideGui && !entity.isInvisible());
    }
}
