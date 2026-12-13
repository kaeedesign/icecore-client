package dev.icecore.client.modern.mixin;

import dev.icecore.client.modern.IcecoreBadge;
import dev.icecore.client.mods.IcecoreTags;
import net.minecraft.ChatFormatting;
import net.minecraft.client.gui.Font;
import dev.icecore.client.modern.GuiGraphics;
import com.mojang.blaze3d.vertex.PoseStack;
import net.minecraft.client.gui.components.PlayerTabOverlay;
import net.minecraft.client.multiplayer.PlayerInfo;
import net.minecraft.network.chat.Component;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.Redirect;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** Puts the ICEMEDIA logo in front of the names of ICECORE players in the tab list. */
@Mixin(PlayerTabOverlay.class)
public abstract class PlayerTabOverlayMixin {
    @Inject(method = "getNameForDisplay(Lnet/minecraft/client/multiplayer/PlayerInfo;)Lnet/minecraft/network/chat/Component;", at = @At("RETURN"), cancellable = true)
    private void icecore$badge(PlayerInfo info, CallbackInfoReturnable<Component> callback) {
        Component name = callback.getReturnValue();
        if (name == null) return;
        String tag = IcecoreTags.of(info.getProfile().getId());
        Component tagged = tag == null ? name : new net.minecraft.network.chat.TextComponent(tag).withStyle(ChatFormatting.AQUA).append(new net.minecraft.network.chat.TextComponent("").withStyle(ChatFormatting.WHITE).append(name));
        if (IcecoreBadge.shows(info.getProfile().getId())) callback.setReturnValue(IcecoreBadge.decorate(info.getProfile().getId(), tagged));
        else if (tag != null) callback.setReturnValue(tagged);
    }

    // The only Component drawString in render() is the player name (header/footer are FormattedCharSequence lines).
    @Redirect(method = "render(Lcom/mojang/blaze3d/vertex/PoseStack;ILnet/minecraft/world/scores/Scoreboard;Lnet/minecraft/world/scores/Objective;)V",
        at = @At(value = "INVOKE", target = "Lnet/minecraft/client/gui/Font;drawShadow(Lcom/mojang/blaze3d/vertex/PoseStack;Lnet/minecraft/network/chat/Component;FFI)I"))
    private int icecore$drawBadge(Font font, PoseStack pose, Component text, float x, float y, int color) {
        int result = font.drawShadow(pose, text, x, y, color);
        if (IcecoreBadge.isMarked(text)) IcecoreBadge.drawGui(new GuiGraphics(pose), (int) x, (int) y, color);
        return result;
    }
}
