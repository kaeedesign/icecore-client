package dev.icecore.client.fabric.mixin;

import dev.icecore.client.fabric.IcecoreFreelook;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.render.GameRenderer;
import net.minecraft.entity.player.ClientPlayerEntity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.Redirect;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Points the camera with the freelook angles and keeps mouse input off the player while 360° view is active. */
@Mixin(GameRenderer.class)
public abstract class GameRendererFreelookMixin {
    @Redirect(method = "render(FJ)V", at = @At(value = "INVOKE", target = "Lnet/minecraft/entity/player/ClientPlayerEntity;increaseTransforms(FF)V"))
    private void icecore$turn(ClientPlayerEntity player, float deltaX, float deltaY) {
        if (IcecoreFreelook.active()) IcecoreFreelook.turn(deltaX, deltaY);
        else player.increaseTransforms(deltaX, deltaY);
    }

    @Inject(method = "transformCamera", at = @At("HEAD"))
    private void icecore$beginCamera(float tickDelta, CallbackInfo callback) {
        IcecoreFreelook.swapIn(MinecraftClient.getInstance().getCameraEntity());
    }

    @Inject(method = "transformCamera", at = @At("RETURN"))
    private void icecore$endCamera(float tickDelta, CallbackInfo callback) {
        IcecoreFreelook.swapOut();
    }
}
