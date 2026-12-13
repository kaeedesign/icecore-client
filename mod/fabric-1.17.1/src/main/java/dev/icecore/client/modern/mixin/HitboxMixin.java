package dev.icecore.client.modern.mixin;

import com.mojang.blaze3d.vertex.PoseStack;
import com.mojang.blaze3d.vertex.VertexConsumer;
import dev.icecore.client.modern.IcecoreHitboxes;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.client.renderer.entity.EntityRenderDispatcher;
import net.minecraft.world.entity.Entity;
import org.objectweb.asm.Opcodes;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Redirect;

/** Coloured hitboxes, drawn by the game's own hitbox code (so never through walls). */
@Mixin(EntityRenderDispatcher.class)
public abstract class HitboxMixin {
    @Shadow private boolean renderHitBoxes;

    @Redirect(method = "render(Lnet/minecraft/world/entity/Entity;DDDFFLcom/mojang/blaze3d/vertex/PoseStack;Lnet/minecraft/client/renderer/MultiBufferSource;I)V",
        at = @At(value = "FIELD", opcode = Opcodes.GETFIELD, target = "Lnet/minecraft/client/renderer/entity/EntityRenderDispatcher;renderHitBoxes:Z"))
    private boolean icecore$shown(EntityRenderDispatcher dispatcher, Entity entity, double x, double y, double z, float yaw, float partialTick, PoseStack pose, MultiBufferSource buffers, int light) {
        return renderHitBoxes || IcecoreHitboxes.color(entity) != 0;
    }

    @Redirect(method = "renderHitbox(Lcom/mojang/blaze3d/vertex/PoseStack;Lcom/mojang/blaze3d/vertex/VertexConsumer;Lnet/minecraft/world/entity/Entity;F)V",
        at = @At(value = "INVOKE", ordinal = 0, target = "Lnet/minecraft/client/renderer/LevelRenderer;renderLineBox(Lcom/mojang/blaze3d/vertex/PoseStack;Lcom/mojang/blaze3d/vertex/VertexConsumer;Lnet/minecraft/world/phys/AABB;FFFF)V"))
    private static void icecore$color(PoseStack pose, VertexConsumer output, net.minecraft.world.phys.AABB box, float red, float green, float blue, float alpha, PoseStack outerPose, VertexConsumer outerOutput, Entity entity, float partialTick) {
        int color = IcecoreHitboxes.color(entity);
        if (color == 0) net.minecraft.client.renderer.LevelRenderer.renderLineBox(pose, output, box, red, green, blue, alpha);
        else net.minecraft.client.renderer.LevelRenderer.renderLineBox(pose, output, box, (color >> 16 & 255) / 255.0F, (color >> 8 & 255) / 255.0F, (color & 255) / 255.0F, 1.0F);
    }
}
