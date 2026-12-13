package dev.icecore.client.fabric.mixin;

import com.google.common.collect.Ordering;
import com.mojang.blaze3d.platform.GlStateManager;
import dev.icecore.client.fabric.IcecoreFabricCanvas;
import dev.icecore.client.mods.IcecoreHud;
import dev.icecore.client.mods.IcecoreMods;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.hud.InGameHud;
import net.minecraft.client.util.Window;
import net.minecraft.entity.effect.StatusEffectInstance;
import net.minecraft.scoreboard.ScoreboardObjective;
import org.lwjgl.opengl.GL11;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Own crosshair and hidden scoreboard. */
@Mixin(InGameHud.class)
public abstract class HudElementsMixin {
    @Inject(method = "method_12164", at = @At("HEAD"), cancellable = true)
    private void icecore$crosshair(float tickDelta, Window window, CallbackInfo callback) {
        MinecraftClient client = MinecraftClient.getInstance();
        if (!IcecoreHud.customCrosshair() || client.options.debugEnabled || client.options.perspective != 0 && !IcecoreHud.thirdPersonCrosshair()) return;
        IcecoreHud.crosshair(IcecoreFabricCanvas.INSTANCE, (int) window.getScaledWidth(), (int) window.getScaledHeight());
        // The bars drawn next expect the game's icon texture and blending. A picture may have bound its own texture behind the game's back.
        GlStateManager.enableTexture();
        GlStateManager.enableBlend();
        GlStateManager.enableAlphaTest();
        GlStateManager.blendFuncSeparate(770, 771, 1, 0);
        GlStateManager.color(1.0F, 1.0F, 1.0F, 1.0F);
        net.minecraft.util.Identifier icons = net.minecraft.client.gui.DrawableHelper.GUI_ICONS_TEXTURE;
        client.getTextureManager().bindTexture(icons);
        GL11.glBindTexture(GL11.GL_TEXTURE_2D, client.getTextureManager().getTexture(icons).getGlId());
        callback.cancel();
    }

    @Inject(method = "method_12165", at = @At("HEAD"), cancellable = true)
    private void icecore$hideEffects(Window window, CallbackInfo callback) {
        if (IcecoreHud.hideEffects()) callback.cancel();
    }

    @Inject(method = "method_12165", at = @At("TAIL"))
    private void icecore$effects(Window window, CallbackInfo callback) {
        MinecraftClient client = MinecraftClient.getInstance();
        if (!IcecoreHud.effectIcons() || client.player == null) return;
        int good = 0;
        int bad = 0;
        for (StatusEffectInstance effect : Ordering.natural().reverse().sortedCopy(client.player.getStatusEffectInstances())) {
            if (!effect.getStatusEffect().hasIcon() || !effect.shouldShowParticles()) continue;
            boolean beneficial = effect.getStatusEffect().method_2448();
            int x = window.getWidth() - 25 * (beneficial ? ++good : ++bad);
            IcecoreHud.effectIcon(IcecoreFabricCanvas.INSTANCE, x, (client.isDemo() ? 16 : 1) + (beneficial ? 0 : 26), effect.isPermanent() ? -1 : effect.getDuration(), effect.getAmplifier());
        }
    }

    @Inject(method = "renderScoreboardObjective", at = @At("HEAD"), cancellable = true)
    private void icecore$scoreboard(ScoreboardObjective objective, Window window, CallbackInfo callback) {
        if (IcecoreMods.SCOREBOARD.enabled) callback.cancel();
    }
}
