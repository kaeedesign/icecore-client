package dev.icecore.client.modern.mixin;

import dev.icecore.client.modern.IcecoreCanvas;
import dev.icecore.client.mods.IcecoreLoading;
import dev.icecore.client.modern.GuiGraphics;
import com.mojang.blaze3d.vertex.PoseStack;
import net.minecraft.client.gui.screens.LoadingOverlay;
import org.objectweb.asm.Opcodes;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.ModifyArg;
import org.spongepowered.asm.mixin.injection.Redirect;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** The ICECORE loading screen. */
@Mixin(LoadingOverlay.class)
public abstract class LoadingOverlayMixin {
    @Shadow private float currentProgress;

    @Redirect(method = "render(Lcom/mojang/blaze3d/vertex/PoseStack;IIF)V", at = @At(value = "FIELD", target = "Lnet/minecraft/client/gui/screens/LoadingOverlay;BRAND_BACKGROUND:I", opcode = Opcodes.GETSTATIC))
    private int icecore$background() {
        return IcecoreLoading.BACKGROUND;
    }

    @Redirect(method = "render(Lcom/mojang/blaze3d/vertex/PoseStack;IIF)V", at = @At(value = "FIELD", target = "Lnet/minecraft/client/gui/screens/LoadingOverlay;BRAND_BACKGROUND_NO_ALPHA:I", opcode = Opcodes.GETSTATIC))
    private int icecore$fadedBackground() {
        return IcecoreLoading.BACKGROUND & 0xFFFFFF;
    }

    @ModifyArg(method = "render(Lcom/mojang/blaze3d/vertex/PoseStack;IIF)V", index = 3, at = @At(value = "INVOKE", target = "Lcom/mojang/blaze3d/systems/RenderSystem;color4f(FFFF)V", ordinal = 0, remap = false))
    private float icecore$hideLogo(float alpha) {
        return 0.0F;
    }

    @Inject(method = "drawProgressBar(Lcom/mojang/blaze3d/vertex/PoseStack;IIIIF)V", at = @At("HEAD"), cancellable = true)
    private void icecore$logo(PoseStack pose, int left, int top, int right, int bottom, float alpha, CallbackInfo callback) {
        callback.cancel();
        GuiGraphics graphics = new GuiGraphics(pose);
        IcecoreLoading.draw(IcecoreCanvas.of(graphics), graphics.guiWidth(), graphics.guiHeight(), currentProgress, alpha, false);
    }
}
