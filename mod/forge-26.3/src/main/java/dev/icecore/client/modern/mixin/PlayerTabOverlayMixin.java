package dev.icecore.client.modern.mixin;

import dev.icecore.client.modern.IcecoreBadge;
import dev.icecore.client.mods.IcecoreTags;
import net.minecraft.ChatFormatting;
import net.minecraft.client.gui.components.PlayerTabOverlay;
import net.minecraft.client.multiplayer.PlayerInfo;
import net.minecraft.network.chat.Component;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** Puts the ICEMEDIA logo in front of the names of ICECORE players in the tab list. */
@Mixin(PlayerTabOverlay.class)
public abstract class PlayerTabOverlayMixin {
    @Inject(method = "getNameForDisplay(Lnet/minecraft/client/multiplayer/PlayerInfo;)Lnet/minecraft/network/chat/Component;", at = @At("RETURN"), cancellable = true)
    private void icecore$badge(PlayerInfo info, CallbackInfoReturnable<Component> callback) {
        Component name = callback.getReturnValue();
        if (name == null) return;
        String tag = IcecoreTags.of(info.getProfile().id());
        Component tagged = tag == null ? name : Component.literal(tag).withStyle(ChatFormatting.AQUA).append(Component.empty().withStyle(ChatFormatting.WHITE).append(name));
        if (IcecoreBadge.shows(info.getProfile().id())) callback.setReturnValue(IcecoreBadge.decorate(info.getProfile().id(), tagged));
        else if (tag != null) callback.setReturnValue(tagged);
    }
}