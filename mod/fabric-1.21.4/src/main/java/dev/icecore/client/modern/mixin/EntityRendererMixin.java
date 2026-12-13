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
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.Redirect;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** Puts the ICEMEDIA logo in front of the name tag of ICECORE players. */
@Mixin(EntityRenderer.class)
public abstract class EntityRendererMixin {
    @Inject(method = "getNameTag(Lnet/minecraft/world/entity/Entity;)Lnet/minecraft/network/chat/Component;", at = @At("RETURN"), cancellable = true)
    private void icecore$badgeName(Entity entity, CallbackInfoReturnable<Component> callback) {
        Component name = callback.getReturnValue();
        if (name != null && entity instanceof net.minecraft.world.entity.player.Player && IcecoreBadge.shows(entity.getUUID())) callback.setReturnValue(IcecoreBadge.decorate(entity.getUUID(), name));
    }

    // Both passes (see-through and normal) draw the name; the logo goes over the marked gap in each of them.
    @Redirect(method = "renderNameTag(Lnet/minecraft/client/renderer/entity/state/EntityRenderState;Lnet/minecraft/network/chat/Component;Lcom/mojang/blaze3d/vertex/PoseStack;Lnet/minecraft/client/renderer/MultiBufferSource;I)V",
        at = @At(value = "INVOKE", target = "Lnet/minecraft/client/gui/Font;drawInBatch(Lnet/minecraft/network/chat/Component;FFIZLorg/joml/Matrix4f;Lnet/minecraft/client/renderer/MultiBufferSource;Lnet/minecraft/client/gui/Font$DisplayMode;II)I"))
    private int icecore$drawBadge(Font font, Component text, float x, float y, int color, boolean shadow, Matrix4f pose,
                                  MultiBufferSource buffers, Font.DisplayMode mode, int background, int light) {
        int result = font.drawInBatch(text, x, y, color, shadow, pose, buffers, mode, background, light);
        if (IcecoreBadge.isMarked(text)) IcecoreBadge.drawWorld(pose, buffers, mode, x, y, color, light);
        return result;
    }
}
