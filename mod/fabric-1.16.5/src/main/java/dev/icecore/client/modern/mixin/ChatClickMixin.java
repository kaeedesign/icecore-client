package dev.icecore.client.modern.mixin;

import dev.icecore.client.modern.IcecoreScreenshotButtons;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Style;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** Runs our chat buttons here instead of sending them to the server as commands. */
@Mixin(Screen.class)
public abstract class ChatClickMixin {
    @Inject(method = "handleComponentClicked(Lnet/minecraft/network/chat/Style;)Z", at = @At("HEAD"), cancellable = true)
    private void icecore$screenshotButton(Style style, CallbackInfoReturnable<Boolean> callback) {
        if (style != null && style.getClickEvent() != null && IcecoreScreenshotButtons.handle(style.getClickEvent().getValue())) callback.setReturnValue(true);
    }
}
