package dev.icecore.client.fabric.mixin;

import dev.icecore.client.mods.IcecoreHud;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.network.ClientPlayerInteractionManager;
import net.minecraft.entity.Entity;
import net.minecraft.entity.LivingEntity;
import net.minecraft.entity.player.PlayerEntity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Tells the fight mods about hits; the attack itself is not changed. */
@Mixin(ClientPlayerInteractionManager.class)
public abstract class InteractionManagerMixin {
    @Inject(method = "attackEntity", at = @At("HEAD"))
    private void icecore$attack(PlayerEntity player, Entity target, CallbackInfo callback) {
        MinecraftClient client = MinecraftClient.getInstance();
        if (player != client.player || client.result == null || client.result.pos == null || !(target instanceof LivingEntity) || ((LivingEntity) target).hurtTime > 2) return;
        IcecoreHud.hit(client.result.pos.distanceTo(player.getCameraPosVec(1.0F)));
    }
}
