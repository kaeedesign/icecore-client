package dev.icecore.client.modern.mixin;

import dev.icecore.client.mods.IcecoreOutline;
import net.minecraft.client.renderer.LevelRenderer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.ModifyVariable;

/** Colour and thickness of the block outline. */
@Mixin(LevelRenderer.class)
public abstract class OutlineMixin {
    @ModifyVariable(method = "submitHitOutline(Lcom/mojang/blaze3d/vertex/PoseStack;Lnet/minecraft/client/renderer/SubmitNodeCollector;Lnet/minecraft/client/renderer/rendertype/RenderType;Lnet/minecraft/client/renderer/state/level/BlockOutlineRenderState;IFZ)V", at = @At("HEAD"), argsOnly = true)
    private int icecore$color(int color) {
        return IcecoreOutline.on() ? IcecoreOutline.lines() : color;
    }

    @ModifyVariable(method = "submitHitOutline(Lcom/mojang/blaze3d/vertex/PoseStack;Lnet/minecraft/client/renderer/SubmitNodeCollector;Lnet/minecraft/client/renderer/rendertype/RenderType;Lnet/minecraft/client/renderer/state/level/BlockOutlineRenderState;IFZ)V", at = @At("HEAD"), argsOnly = true)
    private float icecore$width(float width) {
        return IcecoreOutline.on() ? IcecoreOutline.width() : width;
    }
}
