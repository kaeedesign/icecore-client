package dev.icecore.client.modern.mixin;

import dev.icecore.client.modern.IcecoreMusicHud;
import net.minecraft.client.DeltaTracker;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.Hud;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Draws the music HUD on top of the vanilla HUD (26.x moved the in-game HUD from Gui into Hud). */
// Forge returns early right after ForgeLayeredDraw, so TAIL (the last return) is never reached.
@Mixin(Hud.class)
public abstract class HudMixin {
    @Inject(method = "extractRenderState(Lnet/minecraft/client/gui/GuiGraphicsExtractor;Lnet/minecraft/client/DeltaTracker;)V", at = @At("RETURN"))
    private void icecore$renderMusicHud(GuiGraphicsExtractor graphics, DeltaTracker deltaTracker, CallbackInfo callback) {
        IcecoreMusicHud.render(graphics);
    }
}