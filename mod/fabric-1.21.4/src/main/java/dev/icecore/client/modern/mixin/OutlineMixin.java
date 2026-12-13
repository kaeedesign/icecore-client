package dev.icecore.client.modern.mixin;

import com.mojang.blaze3d.vertex.PoseStack;
import com.mojang.blaze3d.vertex.VertexConsumer;
import dev.icecore.client.mods.IcecoreOutline;
import dev.icecore.client.modern.IcecoreLines;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.LevelRenderer;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.client.renderer.debug.DebugRenderer;
import net.minecraft.core.BlockPos;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.phys.AABB;
import net.minecraft.world.phys.shapes.CollisionContext;
import net.minecraft.world.phys.shapes.VoxelShape;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.ModifyArg;
import org.spongepowered.asm.mixin.injection.ModifyVariable;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Colour and thickness of the block outline. */
@Mixin(LevelRenderer.class)
public abstract class OutlineMixin {
    @ModifyVariable(method = "renderHitOutline(Lcom/mojang/blaze3d/vertex/PoseStack;Lcom/mojang/blaze3d/vertex/VertexConsumer;Lnet/minecraft/world/entity/Entity;DDDLnet/minecraft/core/BlockPos;Lnet/minecraft/world/level/block/state/BlockState;I)V", at = @At("HEAD"), argsOnly = true)
    private VertexConsumer icecore$thick(VertexConsumer consumer) {
        return IcecoreOutline.on() ? Minecraft.getInstance().renderBuffers().bufferSource().getBuffer(IcecoreLines.TYPE) : consumer;
    }

    @ModifyVariable(method = "renderHitOutline(Lcom/mojang/blaze3d/vertex/PoseStack;Lcom/mojang/blaze3d/vertex/VertexConsumer;Lnet/minecraft/world/entity/Entity;DDDLnet/minecraft/core/BlockPos;Lnet/minecraft/world/level/block/state/BlockState;I)V", at = @At("HEAD"), argsOnly = true)
    private int icecore$color(int color) {
        return IcecoreOutline.on() ? IcecoreOutline.lines() : color;
    }

    @Inject(method = "renderHitOutline(Lcom/mojang/blaze3d/vertex/PoseStack;Lcom/mojang/blaze3d/vertex/VertexConsumer;Lnet/minecraft/world/entity/Entity;DDDLnet/minecraft/core/BlockPos;Lnet/minecraft/world/level/block/state/BlockState;I)V", at = @At("RETURN"))
    private void icecore$done(PoseStack pose, VertexConsumer consumer, Entity entity, double x, double y, double z, BlockPos place, BlockState state, int color, CallbackInfo callback) {
        if (!IcecoreOutline.on()) return;
        MultiBufferSource.BufferSource buffers = Minecraft.getInstance().renderBuffers().bufferSource();
        buffers.endBatch(IcecoreLines.TYPE);
        int fill = IcecoreOutline.fill();
        VoxelShape shape = state.getShape(entity.level(), place, CollisionContext.of(entity));
        if (fill == 0 || shape.isEmpty()) return;
        AABB box = shape.bounds().move(place).inflate(0.003).move(-x, -y, -z);
        DebugRenderer.renderFilledBox(pose, buffers, box, (fill >> 16 & 255) / 255.0F, (fill >> 8 & 255) / 255.0F, (fill & 255) / 255.0F, (fill >>> 24) / 255.0F);
        buffers.endLastBatch();
    }
}
