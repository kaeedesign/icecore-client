package dev.icecore.client.fabric.mixin;

import dev.icecore.client.mods.IcecoreOutline;
import dev.icecore.client.ui.IcecoreOutlineBox;
import net.minecraft.block.Block;
import net.minecraft.block.material.Material;
import net.minecraft.client.render.WorldRenderer;
import net.minecraft.entity.player.PlayerEntity;
import net.minecraft.util.hit.BlockHitResult;
import net.minecraft.util.math.BlockPos;
import net.minecraft.util.math.Box;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Colour and thickness of the block outline. */
@Mixin(WorldRenderer.class)
public abstract class OutlineMixin {
    @Inject(method = "drawBlockOutline", at = @At("HEAD"), cancellable = true)
    private void icecore$outline(PlayerEntity player, BlockHitResult hit, int pass, float tickDelta, CallbackInfo callback) {
        if (!IcecoreOutline.on() || pass != 0 || hit.type != BlockHitResult.Type.BLOCK) return;
        callback.cancel();
        BlockPos place = hit.getBlockPos();
        net.minecraft.block.BlockState state = player.world.getBlockState(place);
        Block block = state.getBlock();
        if (block.getMaterial(state) == Material.AIR || !player.world.getWorldBorder().contains(place)) return;
        Box box = block.method_11563(state, player.world, place);
        if (box == null) return;
        double x = player.prevTickX + (player.x - player.prevTickX) * tickDelta;
        double y = player.prevTickY + (player.y - player.prevTickY) * tickDelta;
        double z = player.prevTickZ + (player.z - player.prevTickZ) * tickDelta;
        box = box.expand(0.002, 0.002, 0.002).offset(-x, -y, -z);
        IcecoreOutlineBox.draw(box.minX, box.minY, box.minZ, box.maxX, box.maxY, box.maxZ);
    }
}
