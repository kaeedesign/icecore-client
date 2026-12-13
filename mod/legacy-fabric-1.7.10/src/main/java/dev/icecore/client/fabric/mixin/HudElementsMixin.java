package dev.icecore.client.fabric.mixin;

import dev.icecore.client.fabric.IcecoreFabricBadge;
import dev.icecore.client.fabric.IcecoreFabricCanvas;
import dev.icecore.client.mods.IcecoreHud;
import dev.icecore.client.mods.IcecoreMods;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.font.TextRenderer;
import net.minecraft.client.gui.hud.InGameHud;
import net.minecraft.client.util.Window;
import net.minecraft.scoreboard.ScoreboardObjective;
import org.lwjgl.opengl.GL11;
import org.lwjgl.opengl.GL14;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import org.spongepowered.asm.mixin.injection.Redirect;

/** Own crosshair, hidden scoreboard and the logo in the player list. */
@Mixin(InGameHud.class)
public abstract class HudElementsMixin {
    @Redirect(method = "render(FZII)V", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/gui/hud/InGameHud;drawTexture(IIIIII)V", ordinal = 2))
    private void icecore$crosshair(InGameHud hud, int x, int y, int u, int v, int width, int height) {
        MinecraftClient client = MinecraftClient.getInstance();
        if (!IcecoreHud.customCrosshair() || client.options.perspective != 0 && !IcecoreHud.thirdPersonCrosshair()) {
            hud.drawTexture(x, y, u, v, width, height);
            return;
        }
        // The game inverts colours here.
        GL14.glBlendFuncSeparate(GL11.GL_SRC_ALPHA, GL11.GL_ONE_MINUS_SRC_ALPHA, GL11.GL_ONE, GL11.GL_ZERO);
        Window window = new Window(client, client.width, client.height);
        IcecoreHud.crosshair(IcecoreFabricCanvas.INSTANCE, (int) window.getScaledWidth(), (int) window.getScaledHeight());
        GL11.glColor4f(1.0F, 1.0F, 1.0F, 1.0F);
        client.getTextureManager().bindTexture(InGameHud.GUI_ICONS_TEXTURE);
        GL11.glEnable(GL11.GL_BLEND);
    }

    @Inject(method = "method_4943", at = @At("HEAD"), cancellable = true)
    private void icecore$scoreboard(ScoreboardObjective objective, int height, int width, TextRenderer renderer, CallbackInfo callback) {
        if (IcecoreMods.SCOREBOARD.enabled) callback.cancel();
    }

    @Redirect(method = "render(FZII)V", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/font/TextRenderer;method_956(Ljava/lang/String;III)I"))
    private int icecore$listName(TextRenderer renderer, String text, int x, int y, int color) {
        MinecraftClient client = MinecraftClient.getInstance();
        if (color != 0xFFFFFF || !client.options.playerListKey.isPressed() || client.field_3805 == null) return renderer.method_956(text, x, y, color);
        String name = net.minecraft.util.Formatting.strip(text);
        // The player list of this version knows names only.
        for (Object entry : client.world.playerEntities) {
            net.minecraft.entity.player.PlayerEntity player = (net.minecraft.entity.player.PlayerEntity) entry;
            if (name == null || !name.contains(player.getGameProfile().getName())) continue;
            String tag = dev.icecore.client.mods.IcecoreTags.of(player.getGameProfile().getId());
            if (tag != null) text = "\u00a7b" + tag + "\u00a7r" + text;
            if (IcecoreFabricBadge.shows(player.getGameProfile().getId())) {
                IcecoreFabricBadge.draw(x, y, 1.0F, IcecoreFabricBadge.variant(player.getGameProfile().getId()));
                text = IcecoreFabricBadge.prefix(player.getGameProfile().getId()) + text;
            }
            break;
        }
        return renderer.method_956(text, x, y, color);
    }
}
