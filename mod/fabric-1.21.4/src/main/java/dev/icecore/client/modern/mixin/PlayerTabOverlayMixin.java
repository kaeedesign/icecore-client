package dev.icecore.client.modern.mixin;

import dev.icecore.client.modern.IcecoreBadge;
import dev.icecore.client.mods.IcecoreTags;
import net.minecraft.ChatFormatting;
import net.minecraft.client.gui.Font;
import net.minecraft.client.gui.GuiGraphics;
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
        Component tagged = tag == null ? name : Component.literal(tag).withStyle(ChatFormatting.AQUA).append(Component.empty().withStyle(ChatFormatting.WHITE).append(name));
        if (IcecoreBadge.shows(info.getProfile().getId())) callback.setReturnValue(IcecoreBadge.decorate(info.getProfile().getId(), tagged));
        else if (tag != null) callback.setReturnValue(tagged);
    }

    // The only Component drawString in render() is the player name (header/footer are FormattedCharSequence lines).
    @Redirect(method = "render(Lnet/minecraft/client/gui/GuiGraphics;ILnet/minecraft/world/scores/Scoreboard;Lnet/minecraft/world/scores/Objective;)V",
        at = @At(value = "INVOKE", target = "Lnet/minecraft/client/gui/GuiGraphics;drawString(Lnet/minecraft/client/gui/Font;Lnet/minecraft/network/chat/Component;III)I"))
    private int icecore$drawBadge(GuiGraphics graphics, Font font, Component text, int x, int y, int color) {
        int result = graphics.drawString(font, text, x, y, color);
        if (IcecoreBadge.isMarked(text)) IcecoreBadge.drawGui(graphics, x, y, color);
        return result;
    }
}
