package dev.icecore.client.modern.mixin;

import dev.icecore.client.modern.IcecoreScreenshotButtons;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.multiplayer.ClientPacketListener;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Runs our chat buttons here instead of sending them to the server as commands. */
@Mixin(ClientPacketListener.class)
public abstract class ClientPacketListenerMixin {
    @Inject(method = "sendUnattendedCommand(Ljava/lang/String;Lnet/minecraft/client/gui/screens/Screen;)V", at = @At("HEAD"), cancellable = true)
    private void icecore$screenshotButton(String command, Screen screen, CallbackInfo callback) {
        if (IcecoreScreenshotButtons.handle(command)) callback.cancel();
    }
}
