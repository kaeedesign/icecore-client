package dev.icecore.client.fabric.mixin;

import dev.icecore.client.fabric.IcecoreFreelook;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.render.GameRenderer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.Redirect;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Points the camera with the freelook angles and keeps mouse input off the player while 360° view is active. */
@Mixin(GameRenderer.class)
public abstract class GameRendererFreelookMixin {
    @Redirect(method = "renderGui(F)V", at = @At(value = "INVOKE", target = "Lnet/minecraft/entity/player/ControllablePlayerEntity;increaseTransforms(FF)V"))
    private void icecore$turn(net.minecraft.entity.player.ControllablePlayerEntity player, float deltaX, float deltaY) {
        if (IcecoreFreelook.active()) IcecoreFreelook.turn(deltaX, deltaY);
        else player.increaseTransforms(deltaX, deltaY);
    }

    @Inject(method = "transformCamera", at = @At("HEAD"))
    private void icecore$beginCamera(float tickDelta, CallbackInfo callback) {
        IcecoreFreelook.swapIn(MinecraftClient.getInstance().field_6279);
    }

    @Inject(method = "transformCamera", at = @At("RETURN"))
    private void icecore$endCamera(float tickDelta, CallbackInfo callback) {
        IcecoreFreelook.swapOut();
    }
}
