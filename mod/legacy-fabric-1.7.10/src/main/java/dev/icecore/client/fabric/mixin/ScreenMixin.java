package dev.icecore.client.fabric.mixin;

import dev.icecore.client.fabric.IcecoreFabricScreenshots;
import net.minecraft.client.gui.hud.ChatHud;
import net.minecraft.client.gui.screen.ChatScreen;
import net.minecraft.text.Text;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Redirect;

/** Runs our chat buttons here instead of sending them to the server as commands. */
@Mixin(ChatScreen.class)
public abstract class ScreenMixin {
    @Redirect(method = "mouseClicked", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/gui/hud/ChatHud;getTextAt(II)Lnet/minecraft/text/Text;"))
    private Text icecore$screenshotButton(ChatHud chat, int x, int y) {
        Text text = chat.getTextAt(x, y);
        return IcecoreFabricScreenshots.click(text) ? null : text;
    }
}
