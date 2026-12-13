package dev.icecore.client.fabric.mixin;

import dev.icecore.client.fabric.IcecoreFabricScreenshots;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.text.Text;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** Runs our chat buttons here instead of sending them to the server as commands. */
@Mixin(Screen.class)
public abstract class ScreenMixin {
    @Inject(method = "handleTextClick", at = @At("HEAD"), cancellable = true)
    private void icecore$screenshotButton(Text text, CallbackInfoReturnable<Boolean> callback) {
        if (IcecoreFabricScreenshots.click(text)) callback.setReturnValue(true);
    }
}
