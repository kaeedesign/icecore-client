package dev.icecore.client.fabric.mixin;

import dev.icecore.client.fabric.IcecoreFabricScreenshots;
import net.minecraft.client.gl.Framebuffer;
import net.minecraft.client.util.ScreenshotUtils;
import net.minecraft.text.Text;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

import java.io.File;

@Mixin(ScreenshotUtils.class)
public abstract class ScreenshotUtilsMixin {
    @Inject(method = "saveScreenshot(Ljava/io/File;Ljava/lang/String;IILnet/minecraft/client/gl/Framebuffer;)Lnet/minecraft/text/Text;", at = @At("RETURN"), cancellable = true)
    private static void icecore$addButtons(File directory, String name, int width, int height, Framebuffer framebuffer, CallbackInfoReturnable<Text> callback) {
        callback.setReturnValue(IcecoreFabricScreenshots.buttons(callback.getReturnValue()));
    }
}
