package dev.icecore.client.modern.mixin;

import com.google.common.collect.Ordering;
import dev.icecore.client.modern.IcecoreCanvas;
import dev.icecore.client.mods.IcecoreHud;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.Gui;
import dev.icecore.client.modern.GuiGraphics;
import com.mojang.blaze3d.vertex.PoseStack;
import net.minecraft.world.effect.MobEffectInstance;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Time and level on the game's effect icons, placed in the same order as the game does. */
@Mixin(Gui.class)
public abstract class EffectIconsMixin {
    @Inject(method = "renderEffects(Lcom/mojang/blaze3d/vertex/PoseStack;)V", at = @At("HEAD"), cancellable = true)
    private void icecore$hide(PoseStack pose, CallbackInfo callback) {
        if (IcecoreHud.hideEffects()) callback.cancel();
    }

    @Inject(method = "renderEffects(Lcom/mojang/blaze3d/vertex/PoseStack;)V", at = @At("TAIL"))
    private void icecore$effects(PoseStack pose, CallbackInfo callback) {
        Minecraft client = Minecraft.getInstance();
        if (!IcecoreHud.effectIcons() || client.player == null) return;
        GuiGraphics graphics = new GuiGraphics(pose);
        int good = 0;
        int bad = 0;
        for (MobEffectInstance effect : Ordering.natural().reverse().sortedCopy(client.player.getActiveEffects())) {
            if (!effect.showIcon()) continue;
            boolean beneficial = effect.getEffect().isBeneficial();
            int x = graphics.guiWidth() - 25 * (beneficial ? ++good : ++bad);
            IcecoreHud.effectIcon(IcecoreCanvas.of(graphics), x, (client.isDemo() ? 16 : 1) + (beneficial ? 0 : 26), effect.isInfiniteDuration() ? -1 : effect.getDuration(), effect.getAmplifier());
        }
    }
}
