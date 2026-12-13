package dev.icecore.client.fabric.mixin;

import dev.icecore.client.fabric.IcecoreFabricBadge;
import net.minecraft.client.font.TextRenderer;
import net.minecraft.client.gui.hud.PlayerListHud;
import net.minecraft.client.network.PlayerListEntry;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Redirect;

/** Puts the ICEMEDIA logo in front of the names of ICECORE players in the tab list. */
@Mixin(PlayerListHud.class)
public abstract class PlayerListHudMixin {
    @Redirect(method = "render", at = @At(value = "INVOKE",
        target = "Lnet/minecraft/client/gui/hud/PlayerListHud;getPlayerName(Lnet/minecraft/client/network/PlayerListEntry;)Ljava/lang/String;"))
    private String icecore$reserveBadge(PlayerListHud hud, PlayerListEntry entry) {
        String name = hud.getPlayerName(entry);
        String tag = dev.icecore.client.mods.IcecoreTags.of(entry.getProfile().getId());
        if (tag != null) name = "\u00a7b" + tag + "\u00a7r" + name;
        return IcecoreFabricBadge.shows(entry.getProfile().getId()) ? IcecoreFabricBadge.prefix(entry.getProfile().getId()) + name : name;
    }

    @Redirect(method = "render", at = @At(value = "INVOKE",
        target = "Lnet/minecraft/client/font/TextRenderer;drawWithShadow(Ljava/lang/String;FFI)I"))
    private int icecore$drawBadge(TextRenderer renderer, String text, float x, float y, int color) {
        if (IcecoreFabricBadge.startsMarked(text)) IcecoreFabricBadge.draw(x, y, 1.0F);
        return renderer.drawWithShadow(text, x, y, color);
    }
}
