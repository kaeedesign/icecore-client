package dev.icecore.client.modern.mixin;

import dev.icecore.client.modern.IcecoreCanvas;
import dev.icecore.client.mods.IcecoreLoading;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.screens.LoadingOverlay;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.ModifyArg;
import org.spongepowered.asm.mixin.injection.Redirect;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

import java.util.function.IntSupplier;

/** The ICECORE loading screen. */
@Mixin(LoadingOverlay.class)
public abstract class LoadingOverlayMixin {
    @Shadow private float currentProgress;

    @Redirect(method = "extractRenderState(Lnet/minecraft/client/gui/GuiGraphicsExtractor;IIF)V", at = @At(value = "INVOKE", target = "Ljava/util/function/IntSupplier;getAsInt()I", remap = false))
    private int icecore$background(IntSupplier color) {
        return IcecoreLoading.BACKGROUND;
    }

    @ModifyArg(method = "extractRenderState(Lnet/minecraft/client/gui/GuiGraphicsExtractor;IIF)V", index = 12, at = @At(value = "INVOKE", target = "Lnet/minecraft/client/gui/GuiGraphicsExtractor;blit(Lcom/mojang/renderpearl/api/pipeline/RenderPipeline;Lnet/minecraft/resources/Identifier;IIFFIIIIIII)V"))
    private int icecore$hideLogo(int color) {
        return color & 0xFFFFFF;
    }

    @Inject(method = "extractProgressBar(Lnet/minecraft/client/gui/GuiGraphicsExtractor;IIIIF)V", at = @At("HEAD"), cancellable = true)
    private void icecore$logo(GuiGraphicsExtractor graphics, int left, int top, int right, int bottom, float alpha, CallbackInfo callback) {
        callback.cancel();
        IcecoreLoading.draw(IcecoreCanvas.of(graphics), graphics.guiWidth(), graphics.guiHeight(), currentProgress, alpha, false);
    }
}
