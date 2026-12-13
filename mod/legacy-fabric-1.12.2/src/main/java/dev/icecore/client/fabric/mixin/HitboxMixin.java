package dev.icecore.client.fabric.mixin;

import dev.icecore.client.fabric.IcecoreHitboxes;
import net.minecraft.client.render.WorldRenderer;
import net.minecraft.client.render.entity.EntityRenderDispatcher;
import net.minecraft.entity.Entity;
import org.objectweb.asm.Opcodes;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Redirect;

/** Coloured hitboxes, drawn by the game's own hitbox code (so never through walls). */
@Mixin(EntityRenderDispatcher.class)
public abstract class HitboxMixin {
    @Shadow private boolean renderHitboxes;

    @Redirect(method = "method_12446", at = @At(value = "FIELD", opcode = Opcodes.GETFIELD, target = "Lnet/minecraft/client/render/entity/EntityRenderDispatcher;renderHitboxes:Z"))
    private boolean icecore$shown(EntityRenderDispatcher dispatcher, Entity entity, double x, double y, double z, float yaw, float tickDelta, boolean plain) {
        return renderHitboxes || IcecoreHitboxes.color(entity) != 0;
    }

    @Redirect(method = "renderHitbox", at = @At(value = "INVOKE", ordinal = 0, target = "Lnet/minecraft/client/render/WorldRenderer;method_13429(DDDDDDFFFF)V"))
    private void icecore$color(double x0, double y0, double z0, double x1, double y1, double z1, float red, float green, float blue, float alpha, Entity entity, double x, double y, double z, float yaw, float tickDelta) {
        int color = IcecoreHitboxes.color(entity);
        if (color == 0) WorldRenderer.method_13429(x0, y0, z0, x1, y1, z1, red, green, blue, alpha);
        else WorldRenderer.method_13429(x0, y0, z0, x1, y1, z1, (color >> 16 & 255) / 255.0F, (color >> 8 & 255) / 255.0F, (color & 255) / 255.0F, 1.0F);
    }
}
