package dev.icecore.client.modern.mixin;

import com.mojang.blaze3d.systems.RenderSystem;
import dev.icecore.client.modern.IcecoreLines;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** Own thickness for the lines of {@link IcecoreLines}. */
@Mixin(value = RenderSystem.class, remap = false)
public abstract class LineWidthMixin {
    @Inject(method = "getShaderLineWidth()F", at = @At("HEAD"), cancellable = true)
    private static void icecore$width(CallbackInfoReturnable<Float> callback) {
        if (IcecoreLines.width > 0.0F) callback.setReturnValue(IcecoreLines.width);
    }
}
