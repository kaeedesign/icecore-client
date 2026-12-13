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
    @Inject(method = "addMessage(Lnet/minecraft/network/chat/Component;Lnet/minecraft/network/chat/MessageSignature;ILnet/minecraft/client/GuiMessageTag;Z)V", at = @At("HEAD"))
    private void icecore$added(net.minecraft.network.chat.Component text, net.minecraft.network.chat.MessageSignature signature, int time, net.minecraft.client.GuiMessageTag tag, boolean again, CallbackInfo callback) {
        if (again) return;
        IcecoreChat.added();
    }

    @Inject(method = "render(Lnet/minecraft/client/gui/GuiGraphics;III)V", at = @At("HEAD"))
    private void icecore$slide(GuiGraphics graphics, int ticks, int mouseX, int mouseY, CallbackInfo callback) {
        graphics.pose().pushPose();
        graphics.pose().translate(0.0F, IcecoreChat.offset(), 0.0F);
    }

    @Inject(method = "render(Lnet/minecraft/client/gui/GuiGraphics;III)V", at = @At("RETURN"))
    private void icecore$place(GuiGraphics graphics, int ticks, int mouseX, int mouseY, CallbackInfo callback) {
        graphics.pose().popPose();
    }
}
