package dev.icecore.client.modern.mixin;

import dev.icecore.client.modern.IcecoreBadge;
import net.minecraft.client.gui.GlyphSource;
import net.minecraft.client.gui.font.PlayerGlyphProvider;
import net.minecraft.network.chat.FontDescription;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** Draws the ICEMEDIA logo for the badge's marker profile instead of looking up a player head. */
@Mixin(PlayerGlyphProvider.class)
public abstract class PlayerGlyphProviderMixin {
    @Inject(method = "sourceForPlayer(Lnet/minecraft/network/chat/FontDescription$PlayerSprite;)Lnet/minecraft/client/gui/GlyphSource;", at = @At("HEAD"), cancellable = true)
    private void icecore$badge(FontDescription.PlayerSprite sprite, CallbackInfoReturnable<GlyphSource> callback) {
        if (!IcecoreBadge.isMarker(sprite)) return;
        GlyphSource source = IcecoreBadge.glyphSource();
        if (source != null) callback.setReturnValue(source);
    }
}