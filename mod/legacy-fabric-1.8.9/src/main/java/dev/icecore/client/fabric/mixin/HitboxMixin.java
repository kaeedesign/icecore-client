package dev.icecore.client.fabric.mixin;

import dev.icecore.client.fabric.IcecoreHitboxes;
import dev.icecore.client.mods.IcecoreMods;
import dev.icecore.client.ui.IcecoreOutlineBox;
import net.minecraft.client.render.entity.EntityRenderDispatcher;
import net.minecraft.entity.Entity;
import org.objectweb.asm.Opcodes;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.Redirect;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Coloured hitboxes, drawn where the game draws its own (so never through walls). */
@Mixin(EntityRenderDispatcher.class)
public abstract class HitboxMixin {
    @Shadow private boolean renderHitboxes;

    @Redirect(method = "method_6913", at = @At(value = "FIELD", opcode = Opcodes.GETFIELD, target = "Lnet/minecraft/client/render/entity/EntityRenderDispatcher;renderHitboxes:Z"))
    private boolean icecore$shown(EntityRenderDispatcher dispatcher, Entity entity, double x, double y, double z, float yaw, float tickDelta, boolean plain) {
        return renderHitboxes || IcecoreHitboxes.color(entity) != 0;
    }

    @Inject(method = "renderHitbox", at = @At("HEAD"), cancellable = true)
    private void icecore$color(Entity entity, double x, double y, double z, float yaw, float tickDelta, CallbackInfo callback) {
        int color = IcecoreHitboxes.color(entity);
        if (color == 0) return;
        double side = entity.width / 2.0;
        IcecoreOutlineBox.lines(x - side, y, z - side, x + side, y + entity.height, z + side, color, IcecoreMods.HITBOXES.get("width").decimal());
        callback.cancel();
    }
}
