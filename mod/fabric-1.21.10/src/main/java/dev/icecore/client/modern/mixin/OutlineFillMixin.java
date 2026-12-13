package dev.icecore.client.modern.mixin;

import dev.icecore.client.mods.IcecoreOutline;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.culling.Frustum;
import net.minecraft.client.renderer.debug.DebugRenderer;
import net.minecraft.client.renderer.MultiBufferSource;
import com.mojang.blaze3d.vertex.PoseStack;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.phys.BlockHitResult;
import net.minecraft.world.phys.HitResult;
import net.minecraft.world.phys.shapes.VoxelShape;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Fills the block the player looks at. */
@Mixin(DebugRenderer.class)
public abstract class OutlineFillMixin {
    @Inject(method = "render(Lcom/mojang/blaze3d/vertex/PoseStack;Lnet/minecraft/client/renderer/culling/Frustum;Lnet/minecraft/client/renderer/MultiBufferSource$BufferSource;DDDZ)V", at = @At("TAIL"))
    private void icecore$fill(PoseStack pose, Frustum frustum, MultiBufferSource.BufferSource buffers, double x, double y, double z, boolean translucent, CallbackInfo callback) {
        if (translucent) return;
        int fill = IcecoreOutline.fill();
        Minecraft client = Minecraft.getInstance();
        if (fill == 0 || client.level == null || !(client.hitResult instanceof BlockHitResult hit) || hit.getType() == HitResult.Type.MISS || client.player == null || client.player.isSpectator()) return;
        BlockState state = client.level.getBlockState(hit.getBlockPos());
        VoxelShape shape = state.getShape(client.level, hit.getBlockPos());
        if (state.isAir() || shape.isEmpty()) return;
        DebugRenderer.renderFilledBox(pose, buffers, shape.bounds().move(hit.getBlockPos()).inflate(0.003).move(-x, -y, -z), (fill >> 16 & 255) / 255.0F, (fill >> 8 & 255) / 255.0F, (fill & 255) / 255.0F, (fill >>> 24) / 255.0F);
        buffers.endBatch(net.minecraft.client.renderer.RenderType.debugFilledBox());
    }
}
