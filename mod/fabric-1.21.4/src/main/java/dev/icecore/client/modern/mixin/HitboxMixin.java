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
import org.spongepowered.asm.mixin.injection.ModifyArg;
import org.spongepowered.asm.mixin.injection.Redirect;

/** Coloured hitboxes, drawn by the game's own hitbox code (so never through walls). */
@Mixin(EntityRenderDispatcher.class)
public abstract class HitboxMixin {
    @Shadow private boolean renderHitBoxes;

    @Redirect(method = "render(Lnet/minecraft/world/entity/Entity;DDDFLcom/mojang/blaze3d/vertex/PoseStack;Lnet/minecraft/client/renderer/MultiBufferSource;ILnet/minecraft/client/renderer/entity/EntityRenderer;)V",
        at = @At(value = "FIELD", opcode = Opcodes.GETFIELD, target = "Lnet/minecraft/client/renderer/entity/EntityRenderDispatcher;renderHitBoxes:Z"))
    private boolean icecore$shown(EntityRenderDispatcher dispatcher, Entity entity, double x, double y, double z, float partialTick, PoseStack pose, MultiBufferSource buffers, int light, net.minecraft.client.renderer.entity.EntityRenderer<?, ?> renderer) {
        return renderHitBoxes || IcecoreHitboxes.color(entity) != 0;
    }

    @ModifyArg(method = "render(Lnet/minecraft/world/entity/Entity;DDDFLcom/mojang/blaze3d/vertex/PoseStack;Lnet/minecraft/client/renderer/MultiBufferSource;ILnet/minecraft/client/renderer/entity/EntityRenderer;)V", index = 4,
        at = @At(value = "INVOKE", target = "Lnet/minecraft/client/renderer/entity/EntityRenderDispatcher;renderHitbox(Lcom/mojang/blaze3d/vertex/PoseStack;Lcom/mojang/blaze3d/vertex/VertexConsumer;Lnet/minecraft/world/entity/Entity;FFFF)V"))
    private float icecore$red(PoseStack pose, VertexConsumer output, Entity entity, float partialTick, float red, float green, float blue) {
        int color = IcecoreHitboxes.color(entity);
        return color == 0 ? red : (color >> 16 & 255) / 255.0F;
    }

    @ModifyArg(method = "render(Lnet/minecraft/world/entity/Entity;DDDFLcom/mojang/blaze3d/vertex/PoseStack;Lnet/minecraft/client/renderer/MultiBufferSource;ILnet/minecraft/client/renderer/entity/EntityRenderer;)V", index = 5,
        at = @At(value = "INVOKE", target = "Lnet/minecraft/client/renderer/entity/EntityRenderDispatcher;renderHitbox(Lcom/mojang/blaze3d/vertex/PoseStack;Lcom/mojang/blaze3d/vertex/VertexConsumer;Lnet/minecraft/world/entity/Entity;FFFF)V"))
    private float icecore$green(PoseStack pose, VertexConsumer output, Entity entity, float partialTick, float red, float green, float blue) {
        int color = IcecoreHitboxes.color(entity);
        return color == 0 ? green : (color >> 8 & 255) / 255.0F;
    }

    @ModifyArg(method = "render(Lnet/minecraft/world/entity/Entity;DDDFLcom/mojang/blaze3d/vertex/PoseStack;Lnet/minecraft/client/renderer/MultiBufferSource;ILnet/minecraft/client/renderer/entity/EntityRenderer;)V", index = 6,
        at = @At(value = "INVOKE", target = "Lnet/minecraft/client/renderer/entity/EntityRenderDispatcher;renderHitbox(Lcom/mojang/blaze3d/vertex/PoseStack;Lcom/mojang/blaze3d/vertex/VertexConsumer;Lnet/minecraft/world/entity/Entity;FFFF)V"))
    private float icecore$blue(PoseStack pose, VertexConsumer output, Entity entity, float partialTick, float red, float green, float blue) {
        int color = IcecoreHitboxes.color(entity);
        return color == 0 ? blue : (color >> 0 & 255) / 255.0F;
    }
}
