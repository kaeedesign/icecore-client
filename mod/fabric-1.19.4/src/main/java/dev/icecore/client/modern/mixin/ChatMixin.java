package dev.icecore.client.modern.mixin;

import dev.icecore.client.mods.IcecoreChat;
import com.mojang.blaze3d.vertex.PoseStack;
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

    @Inject(method = "render(Lcom/mojang/blaze3d/vertex/PoseStack;III)V", at = @At("HEAD"))
    private void icecore$slide(PoseStack pose, int ticks, int mouseX, int mouseY, CallbackInfo callback) {
        pose.pushPose();
        pose.translate(0.0F, IcecoreChat.offset(), 0.0F);
    }

    @Inject(method = "render(Lcom/mojang/blaze3d/vertex/PoseStack;III)V", at = @At("RETURN"))
    private void icecore$place(PoseStack pose, int ticks, int mouseX, int mouseY, CallbackInfo callback) {
        pose.popPose();
    }
}
