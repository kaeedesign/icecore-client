package dev.icecore.client.modern.mixin;

import dev.icecore.client.modern.IcecoreBadge;
import net.minecraft.client.gui.Font;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.client.renderer.entity.EntityRenderer;
import net.minecraft.network.chat.Component;
import net.minecraft.world.entity.Entity;
import org.joml.Matrix4f;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Redirect;

/** Puts the ICEMEDIA logo in front of the name tag of ICECORE players. */
@Mixin(EntityRenderer.class)
public abstract class EntityRendererMixin {
    @Redirect(method = "render(Lnet/minecraft/world/entity/Entity;FFLcom/mojang/blaze3d/vertex/PoseStack;Lnet/minecraft/client/renderer/MultiBufferSource;I)V",
        at = @At(value = "INVOKE", target = "Lnet/minecraft/world/entity/Entity;getDisplayName()Lnet/minecraft/network/chat/Component;"))
    private Component icecore$badgeName(Entity entity) {
        Component name = entity.getDisplayName();
        if (name != null && entity instanceof net.minecraft.world.entity.player.Player && IcecoreBadge.shows(entity.getUUID())) return IcecoreBadge.decorate(entity.getUUID(), name);
        return name;
    }

    // Both passes (see-through and normal) draw the name; the logo goes over the marked gap in each of them.
    @Redirect(method = "renderNameTag(Lnet/minecraft/world/entity/Entity;Lnet/minecraft/network/chat/Component;Lcom/mojang/blaze3d/vertex/PoseStack;Lnet/minecraft/client/renderer/MultiBufferSource;I)V",
        at = @At(value = "INVOKE", target = "Lnet/minecraft/client/gui/Font;drawInBatch(Lnet/minecraft/network/chat/Component;FFIZLorg/joml/Matrix4f;Lnet/minecraft/client/renderer/MultiBufferSource;Lnet/minecraft/client/gui/Font$DisplayMode;II)I"))
    private int icecore$drawBadge(Font font, Component text, float x, float y, int color, boolean shadow, Matrix4f pose,
                                  MultiBufferSource buffers, Font.DisplayMode mode, int background, int light) {
        int result = font.drawInBatch(text, x, y, color, shadow, pose, buffers, mode, background, light);
        if (IcecoreBadge.isMarked(text)) IcecoreBadge.drawWorld(pose, buffers, mode, x, y, color, light);
        return result;
    }
}
