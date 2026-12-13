package dev.icecore.client.modern.mixin;

import dev.icecore.client.modern.IcecoreCanvas;
import dev.icecore.client.mods.IcecoreHud;
import dev.icecore.client.mods.IcecoreMods;
import net.minecraft.client.DeltaTracker;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.Hud;
import net.minecraft.world.scores.Objective;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Own crosshair and hidden scoreboard. */
@Mixin(Hud.class)
public abstract class HudElementsMixin {
    @Inject(method = "extractCrosshair(Lnet/minecraft/client/gui/GuiGraphicsExtractor;Lnet/minecraft/client/DeltaTracker;)V", at = @At("HEAD"), cancellable = true)
    private void icecore$crosshair(GuiGraphicsExtractor graphics, DeltaTracker deltaTracker, CallbackInfo callback) {
        Minecraft client = Minecraft.getInstance();
        if (!IcecoreHud.customCrosshair() || !client.options.getCameraType().isFirstPerson() && !IcecoreHud.thirdPersonCrosshair() || client.debugEntries.isOverlayVisible()) return;
        callback.cancel();
        IcecoreHud.crosshair(IcecoreCanvas.of(graphics), graphics.guiWidth(), graphics.guiHeight());
    }

    @Inject(method = "displayScoreboardSidebar(Lnet/minecraft/client/gui/GuiGraphicsExtractor;Lnet/minecraft/world/scores/Objective;)V", at = @At("HEAD"), cancellable = true)
    private void icecore$scoreboard(GuiGraphicsExtractor graphics, Objective objective, CallbackInfo callback) {
        if (IcecoreMods.SCOREBOARD.enabled) callback.cancel();
    }
}
