package dev.icecore.client.modern.mixin;

import dev.icecore.client.modern.IcecoreBadge;
import net.minecraft.client.gui.components.ChatComponent;
import net.minecraft.network.chat.Component;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.ModifyVariable;
import net.minecraft.client.gui.Font;
import net.minecraft.util.FormattedCharSequence;
import org.spongepowered.asm.mixin.injection.Redirect;
import com.mojang.blaze3d.vertex.PoseStack;
import dev.icecore.client.modern.GuiGraphics;

/** The ICECORE logo in front of chat messages of players who have it. */
@Mixin(ChatComponent.class)
public abstract class ChatBadgeMixin {
    @ModifyVariable(method = "addMessage(Lnet/minecraft/network/chat/Component;Lnet/minecraft/network/chat/MessageSignature;Lnet/minecraft/client/GuiMessageTag;)V", at = @At("HEAD"), argsOnly = true)
    private Component icecore$badge(Component message) {
        return IcecoreBadge.chat(message);
    }

    @Redirect(method = "render", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/gui/Font;drawShadow(Lcom/mojang/blaze3d/vertex/PoseStack;Lnet/minecraft/util/FormattedCharSequence;FFI)I"))
    private int icecore$drawBadge(Font font, PoseStack pose, FormattedCharSequence line, float x, float y, int color) {
        int result = font.drawShadow(pose, line, x, y, color);
        if (IcecoreBadge.isMarked(line)) IcecoreBadge.drawGui(new GuiGraphics(pose), (int) x, (int) y, color);
        return result;
    }
}
