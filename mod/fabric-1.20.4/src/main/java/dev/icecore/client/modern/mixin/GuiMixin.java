package dev.icecore.client.modern.mixin;

import dev.icecore.client.modern.IcecoreMusicHud;
import net.minecraft.client.gui.Gui;
import net.minecraft.client.gui.GuiGraphics;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Draws the music HUD on top of the vanilla HUD. */
@Mixin(Gui.class)
public abstract class GuiMixin {
    @Inject(method = "render(Lnet/minecraft/client/gui/GuiGraphics;F)V", at = @At("TAIL"))
    private void icecore$renderMusicHud(GuiGraphics graphics, float partialTick, CallbackInfo callback) {
        IcecoreMusicHud.render(graphics);
    }
}