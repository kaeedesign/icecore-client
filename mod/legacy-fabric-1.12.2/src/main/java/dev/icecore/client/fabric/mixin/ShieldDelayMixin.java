package dev.icecore.client.fabric.mixin;

import dev.icecore.client.mods.IcecoreHud;
import net.minecraft.client.network.AbstractClientPlayerEntity;
import net.minecraft.client.render.entity.PlayerEntityRenderer;
import net.minecraft.client.render.entity.model.BiPedModel;
import net.minecraft.client.render.entity.model.PlayerEntityModel;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Shows a raised shield only once it blocks. */
@Mixin(PlayerEntityRenderer.class)
public abstract class ShieldDelayMixin {
    @Shadow public abstract PlayerEntityModel getModel();

    @Inject(method = "setModelPose", at = @At("RETURN"))
    private void icecore$shield(AbstractClientPlayerEntity player, CallbackInfo callback) {
        if (player.method_13066() >= IcecoreHud.shieldDelay()) return;
        PlayerEntityModel model = getModel();
        if (model.field_13384 == BiPedModel.class_2850.BLOCK) model.field_13384 = BiPedModel.class_2850.ITEM;
        if (model.field_13385 == BiPedModel.class_2850.BLOCK) model.field_13385 = BiPedModel.class_2850.ITEM;
    }
}
