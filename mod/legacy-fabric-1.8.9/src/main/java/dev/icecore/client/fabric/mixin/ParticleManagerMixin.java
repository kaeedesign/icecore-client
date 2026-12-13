package dev.icecore.client.fabric.mixin;

import net.minecraft.client.MinecraftClient;
import net.minecraft.client.particle.Particle;
import net.minecraft.client.particle.ParticleManager;
import net.minecraft.client.render.BufferBuilder;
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
        icecore$view = new CullingCameraView(FrustumAccessor.icecore$current());
        icecore$view.setPos(
            camera.prevTickX + (camera.x - camera.prevTickX) * tickDelta,
            camera.prevTickY + (camera.y - camera.prevTickY) * tickDelta,
            camera.prevTickZ + (camera.z - camera.prevTickZ) * tickDelta);
    }

    @Redirect(method = "renderParticles", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/particle/Particle;draw(Lnet/minecraft/client/render/BufferBuilder;Lnet/minecraft/entity/Entity;FFFFFF)V"))
    private void icecore$draw(Particle particle, BufferBuilder buffer, Entity camera, float tickDelta, float x, float y, float z, float w, float v) {
        // The margin covers the largest particles, which are drawn bigger than their box.
        if (icecore$view.isBoxInFrustum(particle.getBoundingBox().expand(2.5, 2.5, 2.5))) particle.draw(buffer, camera, tickDelta, x, y, z, w, v);
    }
}
