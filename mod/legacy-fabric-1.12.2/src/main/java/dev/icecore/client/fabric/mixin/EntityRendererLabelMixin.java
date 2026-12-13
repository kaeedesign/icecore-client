package dev.icecore.client.fabric.mixin;

import dev.icecore.client.fabric.IcecoreFabricBadge;
import net.minecraft.client.font.TextRenderer;
import net.minecraft.client.render.entity.EntityRenderer;
import net.minecraft.entity.Entity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Unique;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.Redirect;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Widens the name tag of ICECORE players and draws the ICEMEDIA logo in front of the name. */
@Mixin(EntityRenderer.class)
public abstract class EntityRendererLabelMixin {
    @Unique private static boolean icecore$badgeLabel;
    @Unique private static int icecore$variant;

    @Inject(method = "renderLabelIfPresent", at = @At("HEAD"))
    private void icecore$beginLabel(Entity entity, String text, double x, double y, double z, int maxDistance, CallbackInfo callback) {
        icecore$badgeLabel = false;
        if (!(entity instanceof net.minecraft.entity.player.PlayerEntity) || text == null) return;
        // The line with the health is a label too; the logo belongs to the name only.
        com.mojang.authlib.GameProfile profile = ((net.minecraft.entity.player.PlayerEntity) entity).getGameProfile();
        icecore$badgeLabel = text.replaceAll("\u00a7.", "").contains(profile.getName()) && IcecoreFabricBadge.shows(profile.getId());
        icecore$variant = IcecoreFabricBadge.variant(profile.getId());
    }

    @Inject(method = "renderLabelIfPresent", at = @At("RETURN"))
    private void icecore$endLabel(Entity entity, String text, double x, double y, double z, int maxDistance, CallbackInfo callback) {
        icecore$badgeLabel = false;
    }

    @Redirect(method = "renderLabelIfPresent", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/font/TextRenderer;getStringWidth(Ljava/lang/String;)I"))
    private int icecore$labelWidth(TextRenderer renderer, String text) {
        return renderer.getStringWidth(text) + (icecore$badgeLabel ? IcecoreFabricBadge.SPACE : 0);
    }

    @Redirect(method = "renderLabelIfPresent", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/font/TextRenderer;draw(Ljava/lang/String;III)I"))
    private int icecore$labelText(TextRenderer renderer, String text, int x, int y, int color) {
        if (!icecore$badgeLabel) return renderer.draw(text, x, y, color);
        IcecoreFabricBadge.draw(x, y, ((color >>> 24) & 255) / 255.0F, icecore$variant);
        return renderer.draw(text, x + IcecoreFabricBadge.SPACE, y, color);
    }
}
