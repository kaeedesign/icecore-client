package dev.icecore.client.modern.mixin;

import dev.icecore.client.modern.IcecoreHitboxes;
import dev.icecore.client.mods.IcecoreMods;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.culling.Frustum;
import net.minecraft.client.renderer.debug.DebugRenderer;
import net.minecraft.gizmos.GizmoStyle;
import net.minecraft.gizmos.Gizmos;
import net.minecraft.world.entity.Entity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Coloured hitboxes (never through walls). */
@Mixin(DebugRenderer.class)
public abstract class HitboxMixin {
    @Inject(method = "emitGizmos(Lnet/minecraft/client/renderer/culling/Frustum;DDDF)V", at = @At("TAIL"))
    private void icecore$hitboxes(Frustum frustum, double x, double y, double z, float partialTicks, CallbackInfo callback) {
        Minecraft client = Minecraft.getInstance();
        if (!IcecoreMods.HITBOXES.enabled || client.level == null) return;
        float width = IcecoreMods.HITBOXES.get("width").number();
        for (Entity entity : client.level.entitiesForRendering()) {
            if (entity == client.getCameraEntity() && client.options.getCameraType().isFirstPerson()) continue;
            int color = IcecoreHitboxes.color(entity);
            if (color == 0 || !frustum.isVisible(entity.getBoundingBox())) continue;
            Gizmos.cuboid(entity.getBoundingBox().move(entity.getPosition(partialTicks).subtract(entity.position())), GizmoStyle.stroke(color, width));
        }
    }
}
