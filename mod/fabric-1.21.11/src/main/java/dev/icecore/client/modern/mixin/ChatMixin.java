package dev.icecore.client.modern.mixin;

import dev.icecore.client.mods.IcecoreChat;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.ChatComponent;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Smooth Chat. */
@Mixin(ChatComponent.class)
public abstract class ChatMixin {
    @Inject(method = "addMessageToQueue", at = @At("HEAD"))
    private void icecore$added(CallbackInfo callback) {
        IcecoreChat.added();
    }

    @Inject(method = "render(Lnet/minecraft/client/gui/GuiGraphics;Lnet/minecraft/client/gui/Font;IIIZZ)V", at = @At("HEAD"))
    private void icecore$slide(GuiGraphics graphics, net.minecraft.client.gui.Font font, int ticks, int mouseX, int mouseY, boolean focused, boolean cursor, CallbackInfo callback) {
        graphics.pose().pushMatrix();
        graphics.pose().translate(0.0F, IcecoreChat.offset());
    }

    @Inject(method = "render(Lnet/minecraft/client/gui/GuiGraphics;Lnet/minecraft/client/gui/Font;IIIZZ)V", at = @At("RETURN"))
    private void icecore$place(GuiGraphics graphics, net.minecraft.client.gui.Font font, int ticks, int mouseX, int mouseY, boolean focused, boolean cursor, CallbackInfo callback) {
        graphics.pose().popMatrix();
    }
}
