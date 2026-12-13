package dev.icecore.client.modern.mixin;

import dev.icecore.client.modern.IcecoreBadge;
import net.minecraft.client.gui.components.ChatComponent;
import net.minecraft.network.chat.Component;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.ModifyVariable;

/** The ICECORE logo in front of chat messages of players who have it. */
@Mixin(ChatComponent.class)
public abstract class ChatBadgeMixin {
    @ModifyVariable(method = "addMessage(Lnet/minecraft/network/chat/Component;Lnet/minecraft/network/chat/MessageSignature;Lnet/minecraft/client/multiplayer/chat/GuiMessageSource;Lnet/minecraft/client/multiplayer/chat/GuiMessageTag;)V", at = @At("HEAD"), argsOnly = true)
    private Component icecore$badge(Component message) {
        return IcecoreBadge.chat(message);
    }
}
