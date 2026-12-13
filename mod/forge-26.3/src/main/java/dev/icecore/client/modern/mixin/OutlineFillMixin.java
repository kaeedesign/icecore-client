package dev.icecore.client.modern.mixin;

import dev.icecore.client.mods.IcecoreOutline;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.culling.Frustum;
import net.minecraft.client.renderer.debug.DebugRenderer;
import net.minecraft.gizmos.GizmoStyle;
import net.minecraft.gizmos.Gizmos;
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
    @Inject(method = "emitGizmos(Lnet/minecraft/client/renderer/culling/Frustum;DDDF)V", at = @At("TAIL"))
    private void icecore$fill(Frustum frustum, double x, double y, double z, float partialTicks, CallbackInfo callback) {
        int fill = IcecoreOutline.fill();
        Minecraft client = Minecraft.getInstance();
        if (fill == 0 || client.level == null || !(client.hitResult instanceof BlockHitResult hit) || hit.getType() == HitResult.Type.MISS || client.player == null || client.player.isSpectator()) return;
        BlockState state = client.level.getBlockState(hit.getBlockPos());
        VoxelShape shape = state.getShape(client.level, hit.getBlockPos());
        if (!state.isAir() && !shape.isEmpty()) Gizmos.cuboid(shape.bounds().move(hit.getBlockPos()).inflate(0.003), GizmoStyle.fill(fill));
    }
}
