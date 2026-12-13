package dev.icecore.client.modern.mixin;

import dev.icecore.client.mods.IcecoreOutline;
import com.mojang.blaze3d.vertex.VertexConsumer;
import dev.icecore.client.modern.IcecoreLines;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.LevelRenderer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.ModifyVariable;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Colour and thickness of the block outline. */
@Mixin(LevelRenderer.class)
public abstract class OutlineMixin {
    @ModifyVariable(method = "renderHitOutline(Lcom/mojang/blaze3d/vertex/PoseStack;Lcom/mojang/blaze3d/vertex/VertexConsumer;Lnet/minecraft/world/entity/Entity;DDDLnet/minecraft/core/BlockPos;Lnet/minecraft/world/level/block/state/BlockState;I)V", at = @At("HEAD"), argsOnly = true)
    private int icecore$color(int color) {
        return IcecoreOutline.on() ? IcecoreOutline.lines() : color;
    }

    @ModifyVariable(method = "renderHitOutline(Lcom/mojang/blaze3d/vertex/PoseStack;Lcom/mojang/blaze3d/vertex/VertexConsumer;Lnet/minecraft/world/entity/Entity;DDDLnet/minecraft/core/BlockPos;Lnet/minecraft/world/level/block/state/BlockState;I)V", at = @At("HEAD"), argsOnly = true)
    private VertexConsumer icecore$thick(VertexConsumer consumer) {
        return IcecoreOutline.on() ? Minecraft.getInstance().renderBuffers().bufferSource().getBuffer(IcecoreLines.OUTLINE) : consumer;
    }

    @Inject(method = "renderHitOutline(Lcom/mojang/blaze3d/vertex/PoseStack;Lcom/mojang/blaze3d/vertex/VertexConsumer;Lnet/minecraft/world/entity/Entity;DDDLnet/minecraft/core/BlockPos;Lnet/minecraft/world/level/block/state/BlockState;I)V", at = @At("RETURN"))
    private void icecore$done(CallbackInfo callback) {
        if (IcecoreOutline.on()) Minecraft.getInstance().renderBuffers().bufferSource().endBatch(IcecoreLines.OUTLINE);
    }
}
