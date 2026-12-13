package dev.icecore.client.modern.mixin;

import dev.icecore.client.mods.IcecoreHud;
import net.minecraft.client.model.HumanoidModel;
import net.minecraft.client.renderer.entity.player.AvatarRenderer;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.entity.Avatar;
import net.minecraft.world.item.ItemStack;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** Shows a raised shield only once it blocks. */
@Mixin(AvatarRenderer.class)
public abstract class ShieldDelayMixin {
    @Inject(method = "getArmPose(Lnet/minecraft/world/entity/Avatar;Lnet/minecraft/world/item/ItemStack;Lnet/minecraft/world/InteractionHand;)Lnet/minecraft/client/model/HumanoidModel$ArmPose;", at = @At("RETURN"), cancellable = true)
    private static void icecore$shield(Avatar player, ItemStack item, InteractionHand hand, CallbackInfoReturnable<HumanoidModel.ArmPose> callback) {
        if (callback.getReturnValue() == HumanoidModel.ArmPose.BLOCK && player.getTicksUsingItem() < IcecoreHud.shieldDelay()) callback.setReturnValue(HumanoidModel.ArmPose.ITEM);
    }
}
