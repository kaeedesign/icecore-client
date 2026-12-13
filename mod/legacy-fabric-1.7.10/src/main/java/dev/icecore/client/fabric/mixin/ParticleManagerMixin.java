package dev.icecore.client.fabric.mixin;

import net.minecraft.client.MinecraftClient;
import net.minecraft.client.particle.Particle;
import net.minecraft.client.particle.ParticleManager;
import net.minecraft.client.render.CullingCameraView;
import net.minecraft.entity.Entity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Unique;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.Redirect;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Skips particles outside the view. Vanilla builds every particle, even those behind the player. */
@Mixin(ParticleManager.class)
public abstract class ParticleManagerMixin {
    @Unique private CullingCameraView icecore$view;

    @Inject(method = "renderParticles", at = @At("HEAD"))
    private void icecore$prepare(Entity camera, float tickDelta, CallbackInfo callback) {
        icecore$view = new CullingCameraView();
        icecore$view.setPos(
            camera.prevTickX + (camera.x - camera.prevTickX) * tickDelta,
            camera.prevTickY + (camera.y - camera.prevTickY) * tickDelta,
            camera.prevTickZ + (camera.z - camera.prevTickZ) * tickDelta);
    }

    @Redirect(method = "renderParticles", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/particle/Particle;method_1283(Lnet/minecraft/client/render/Tessellator;FFFFFF)V"))
    private void icecore$draw(Particle particle, net.minecraft.client.render.Tessellator buffer, float tickDelta, float x, float y, float z, float w, float v) {
        // The margin covers the largest particles, which are drawn bigger than their box.
        if (icecore$view.isBoxInFrustum(particle.boundingBox.expand(2.5, 2.5, 2.5))) particle.method_1283(buffer, tickDelta, x, y, z, w, v);
    }
}
