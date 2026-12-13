package dev.icecore.client.modern.mixin;

import dev.icecore.client.mods.IcecoreHud;
import net.minecraft.client.Minecraft;
import net.minecraft.client.multiplayer.MultiPlayerGameMode;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.player.Player;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Tells the fight mods about hits; the attack itself is not changed. */
@Mixin(MultiPlayerGameMode.class)
public abstract class MultiPlayerGameModeMixin {
    @Inject(method = "attack(Lnet/minecraft/world/entity/player/Player;Lnet/minecraft/world/entity/Entity;)V", at = @At("HEAD"))
    private void icecore$attack(Player player, Entity target, CallbackInfo callback) {
        Minecraft client = Minecraft.getInstance();
        if (player != client.player || client.hitResult == null || !(target instanceof LivingEntity) || ((LivingEntity) target).hurtTime > 2) return;
        IcecoreHud.hit(client.hitResult.getLocation().distanceTo(player.getEyePosition(1.0F)));
    }
}
