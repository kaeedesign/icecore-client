package dev.icecore.client.modern.mixin;

import dev.icecore.client.modern.IcecoreHitboxes;
import dev.icecore.client.mods.IcecoreMods;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.culling.Frustum;
import net.minecraft.client.renderer.debug.DebugRenderer;
import net.minecraft.world.phys.AABB;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.client.renderer.ShapeRenderer;
import com.mojang.blaze3d.vertex.PoseStack;
import com.mojang.blaze3d.vertex.VertexConsumer;
import dev.icecore.client.modern.IcecoreLines;
import net.minecraft.world.entity.Entity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Coloured hitboxes (never through walls). */
@Mixin(DebugRenderer.class)
public abstract class HitboxMixin {
    @Inject(method = "render(Lcom/mojang/blaze3d/vertex/PoseStack;Lnet/minecraft/client/renderer/culling/Frustum;Lnet/minecraft/client/renderer/MultiBufferSource$BufferSource;DDDZ)V", at = @At("TAIL"))
    private void icecore$hitboxes(PoseStack pose, Frustum frustum, MultiBufferSource.BufferSource buffers, double x, double y, double z, boolean translucent, CallbackInfo callback) {
        if (translucent) return;
        Minecraft client = Minecraft.getInstance();
        if (!IcecoreMods.HITBOXES.enabled || client.level == null) return;
        float partialTicks = client.getDeltaTracker().getGameTimeDeltaPartialTick(false);
        VertexConsumer lines = buffers.getBuffer(IcecoreLines.HITBOXES);
        for (Entity entity : client.level.entitiesForRendering()) {
            if (entity == client.getCameraEntity() && client.options.getCameraType().isFirstPerson()) continue;
            int color = IcecoreHitboxes.color(entity);
            if (color == 0 || !frustum.isVisible(entity.getBoundingBox())) continue;
            AABB box = entity.getBoundingBox().move(entity.getPosition(partialTicks).subtract(entity.position())).move(-x, -y, -z);
            ShapeRenderer.renderLineBox(pose.last(), lines, box, (color >> 16 & 255) / 255.0F, (color >> 8 & 255) / 255.0F, (color & 255) / 255.0F, (color >>> 24) / 255.0F);
        }
        buffers.endBatch(IcecoreLines.HITBOXES);
    }
}
