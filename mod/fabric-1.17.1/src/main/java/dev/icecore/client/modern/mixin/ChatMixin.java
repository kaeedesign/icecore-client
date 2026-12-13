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
    @Inject(method = "addMessage(Lnet/minecraft/network/chat/Component;IIZ)V", at = @At("HEAD"))
    private void icecore$added(net.minecraft.network.chat.Component text, int id, int time, boolean again, CallbackInfo callback) {
        if (again) return;
        IcecoreChat.added();
    }

    @Inject(method = "render(Lcom/mojang/blaze3d/vertex/PoseStack;I)V", at = @At("HEAD"))
    private void icecore$slide(PoseStack pose, int ticks, CallbackInfo callback) {
        pose.pushPose();
        pose.translate(0.0F, IcecoreChat.offset(), 0.0F);
    }

    @Inject(method = "render(Lcom/mojang/blaze3d/vertex/PoseStack;I)V", at = @At("RETURN"))
    private void icecore$place(PoseStack pose, int ticks, CallbackInfo callback) {
        pose.popPose();
    }
}
