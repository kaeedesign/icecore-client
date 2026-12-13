package dev.icecore.client.fabric.mixin;

import dev.icecore.client.fabric.IcecoreFreelook;
import net.minecraft.client.font.TextRenderer;
import net.minecraft.client.option.GameOptions;
import net.minecraft.client.render.entity.EntityRenderDispatcher;
import net.minecraft.entity.Entity;
import net.minecraft.world.World;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Keeps name tags and billboards facing the freelook camera. */
@Mixin(EntityRenderDispatcher.class)
public abstract class EntityRenderDispatcherFreelookMixin {
    private static final String UPDATE_CAMERA = "method_1523(Lnet/minecraft/world/World;Lnet/minecraft/client/texture/TextureManager;Lnet/minecraft/client/font/TextRenderer;Lnet/minecraft/entity/LivingEntity;Lnet/minecraft/entity/Entity;Lnet/minecraft/client/option/GameOptions;F)V";

    @Inject(method = UPDATE_CAMERA, at = @At("HEAD"))
    private void icecore$beginCamera(World world, net.minecraft.client.texture.TextureManager textures, TextRenderer textRenderer, net.minecraft.entity.LivingEntity camera, Entity target, GameOptions options, float tickDelta, CallbackInfo callback) {
        IcecoreFreelook.swapIn(camera);
    }

    @Inject(method = UPDATE_CAMERA, at = @At("RETURN"))
    private void icecore$endCamera(World world, net.minecraft.client.texture.TextureManager textures, TextRenderer textRenderer, net.minecraft.entity.LivingEntity camera, Entity target, GameOptions options, float tickDelta, CallbackInfo callback) {
        IcecoreFreelook.swapOut();
    }
}
