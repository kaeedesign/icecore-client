package dev.icecore.client.modern.mixin;

import dev.icecore.client.modern.IcecoreBadge;
import net.minecraft.client.renderer.entity.EntityRenderer;
import net.minecraft.network.chat.Component;
import net.minecraft.world.entity.Entity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** Puts the ICEMEDIA logo in front of the name tag of ICECORE players. */
@Mixin(EntityRenderer.class)
public abstract class EntityRendererMixin {
    @Inject(method = "getNameTag(Lnet/minecraft/world/entity/Entity;)Lnet/minecraft/network/chat/Component;", at = @At("RETURN"), cancellable = true)
    private void icecore$badge(Entity entity, CallbackInfoReturnable<Component> callback) {
        if (callback.getReturnValue() != null && entity instanceof net.minecraft.world.entity.player.Player && IcecoreBadge.shows(entity.getUUID())) {
            callback.setReturnValue(IcecoreBadge.decorate(entity.getUUID(), callback.getReturnValue()));
        }
    }
}