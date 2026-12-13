package dev.icecore.client.modern.mixin;

import dev.icecore.client.modern.IcecoreCanvas;
import dev.icecore.client.mods.IcecoreHud;
import dev.icecore.client.mods.IcecoreMods;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.Gui;
import dev.icecore.client.modern.GuiGraphics;
import com.mojang.blaze3d.vertex.PoseStack;
import net.minecraft.world.scores.Objective;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Own crosshair and hidden scoreboard. */
@Mixin(Gui.class)
public abstract class HudElementsMixin {
    @Inject(method = "renderCrosshair(Lcom/mojang/blaze3d/vertex/PoseStack;)V", at = @At("HEAD"), cancellable = true)
    private void icecore$crosshair(PoseStack pose, CallbackInfo callback) {
        Minecraft client = Minecraft.getInstance();
        if (!IcecoreHud.customCrosshair() || !client.options.getCameraType().isFirstPerson() && !IcecoreHud.thirdPersonCrosshair() || client.options.renderDebug) return;
        callback.cancel();
        GuiGraphics graphics = new GuiGraphics(pose);
        IcecoreHud.crosshair(IcecoreCanvas.of(graphics), graphics.guiWidth(), graphics.guiHeight());
    }

    @Inject(method = "displayScoreboardSidebar(Lcom/mojang/blaze3d/vertex/PoseStack;Lnet/minecraft/world/scores/Objective;)V", at = @At("HEAD"), cancellable = true)
    private void icecore$scoreboard(PoseStack pose, Objective objective, CallbackInfo callback) {
        if (IcecoreMods.SCOREBOARD.enabled) callback.cancel();
    }
}
