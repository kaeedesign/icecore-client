package dev.icecore.client.modern.mixin;

import dev.icecore.client.mods.IcecoreHud;
import net.minecraft.client.model.HumanoidModel;
import net.minecraft.client.renderer.entity.player.PlayerRenderer;
import net.minecraft.world.InteractionHand;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** Shows a raised shield only once it blocks. */
@Mixin(PlayerRenderer.class)
public abstract class ShieldDelayMixin {
    @Inject(method = "getArmPose(Lnet/minecraft/world/entity/player/Player;Lnet/minecraft/world/item/ItemStack;Lnet/minecraft/world/InteractionHand;)Lnet/minecraft/client/model/HumanoidModel$ArmPose;", at = @At("RETURN"), cancellable = true)
    private static void icecore$shield(net.minecraft.world.entity.player.Player player, net.minecraft.world.item.ItemStack item, InteractionHand hand, CallbackInfoReturnable<HumanoidModel.ArmPose> callback) {
        if (callback.getReturnValue() == HumanoidModel.ArmPose.BLOCK && player.getTicksUsingItem() < IcecoreHud.shieldDelay()) callback.setReturnValue(HumanoidModel.ArmPose.ITEM);
    }
}
