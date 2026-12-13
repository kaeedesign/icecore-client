package dev.icecore.client.fabric.mixin;

import dev.icecore.client.fabric.IcecoreFreelook;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.render.CameraView;
import net.minecraft.client.render.WorldRenderer;
import net.minecraft.entity.Entity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** The game picks the chunks to draw by where the player looks; in the 360 degree view that must be the camera. */
@Mixin(WorldRenderer.class)
public abstract class TerrainFreelookMixin {
    @Inject(method = "setupTerrain", at = @At("HEAD"))
    private void icecore$begin(Entity entity, double tickDelta, CameraView view, int frame, boolean spectator, CallbackInfo callback) {
        IcecoreFreelook.swapIn(MinecraftClient.getInstance().getCameraEntity());
    }

    @Inject(method = "setupTerrain", at = @At("RETURN"))
    private void icecore$end(Entity entity, double tickDelta, CameraView view, int frame, boolean spectator, CallbackInfo callback) {
        IcecoreFreelook.swapOut();
    }
}
