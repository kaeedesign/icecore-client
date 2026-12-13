package dev.icecore.client.modern.mixin;

import dev.icecore.client.modern.IcecoreMusicHud;
import net.minecraft.client.DeltaTracker;
import net.minecraft.client.gui.Gui;
import net.minecraft.client.gui.GuiGraphics;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Draws the music HUD on top of the vanilla HUD. */
// Forge returns early right after ForgeLayeredDraw, so TAIL (the last return) is never reached.
@Mixin(Gui.class)
public abstract class GuiMixin {
    @Inject(method = "render(Lnet/minecraft/client/gui/GuiGraphics;Lnet/minecraft/client/DeltaTracker;)V", at = @At("RETURN"))
    private void icecore$renderMusicHud(GuiGraphics graphics, DeltaTracker deltaTracker, CallbackInfo callback) {
        IcecoreMusicHud.render(graphics);
    }
}