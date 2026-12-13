package dev.icecore.client.fabric.mixin;

import com.mojang.blaze3d.platform.GlStateManager;
import dev.icecore.client.fabric.IcecoreFabricCanvas;
import dev.icecore.client.mods.IcecoreHud;
import dev.icecore.client.mods.IcecoreMods;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.hud.InGameHud;
import net.minecraft.client.util.Window;
import net.minecraft.scoreboard.ScoreboardObjective;
import org.lwjgl.opengl.GL11;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** Own crosshair and hidden scoreboard. */
@Mixin(InGameHud.class)
public abstract class HudElementsMixin {
    @Inject(method = "showCrosshair", at = @At("RETURN"), cancellable = true)
    private void icecore$crosshair(CallbackInfoReturnable<Boolean> callback) {
        MinecraftClient client = MinecraftClient.getInstance();
        if (!callback.getReturnValue() || !IcecoreHud.customCrosshair() || client.options.perspective != 0 && !IcecoreHud.thirdPersonCrosshair()) return;
        Window window = new Window(client);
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
        callback.setReturnValue(false);
    }

    @Inject(method = "renderScoreboardObjective", at = @At("HEAD"), cancellable = true)
    private void icecore$scoreboard(ScoreboardObjective objective, Window window, CallbackInfo callback) {
        if (IcecoreMods.SCOREBOARD.enabled) callback.cancel();
    }
}
