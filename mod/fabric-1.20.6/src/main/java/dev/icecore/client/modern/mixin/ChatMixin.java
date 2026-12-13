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

    @Inject(method = "render(Lnet/minecraft/client/gui/GuiGraphics;IIIZ)V", at = @At("HEAD"))
    private void icecore$slide(GuiGraphics graphics, int ticks, int mouseX, int mouseY, boolean focused, CallbackInfo callback) {
        graphics.pose().pushPose();
        graphics.pose().translate(0.0F, IcecoreChat.offset(), 0.0F);
    }

    @Inject(method = "render(Lnet/minecraft/client/gui/GuiGraphics;IIIZ)V", at = @At("RETURN"))
    private void icecore$place(GuiGraphics graphics, int ticks, int mouseX, int mouseY, boolean focused, CallbackInfo callback) {
        graphics.pose().popPose();
    }
}
