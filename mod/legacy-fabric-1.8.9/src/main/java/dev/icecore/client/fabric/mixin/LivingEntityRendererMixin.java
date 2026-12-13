package dev.icecore.client.fabric.mixin;

import dev.icecore.client.fabric.IcecoreFabricClient;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.render.entity.LivingEntityRenderer;
import net.minecraft.entity.LivingEntity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** Vanilla never draws the local player's name tag; show it in third person so the logo is visible there too. */
@Mixin(LivingEntityRenderer.class)
public abstract class LivingEntityRendererMixin {
    @Inject(method = "hasLabel(Lnet/minecraft/entity/LivingEntity;)Z", at = @At("HEAD"), cancellable = true)
    private void icecore$ownLabel(LivingEntity entity, CallbackInfoReturnable<Boolean> callback) {
        MinecraftClient client = MinecraftClient.getInstance();
        if (entity != client.player || !IcecoreFabricClient.ownNametag) return;
        callback.setReturnValue(client.options.perspective != 0 && !client.options.hudHidden && !entity.isInvisible() && entity.rider == null);
    }
}
