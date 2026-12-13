package dev.icecore.client.modern.mixin;

import com.mojang.blaze3d.vertex.PoseStack;
import dev.icecore.client.ui.IcecoreHands;
import net.minecraft.client.renderer.FirstPersonHandsAndItemsRenderer;
import net.minecraft.client.renderer.SubmitNodeCollector;
import net.minecraft.client.renderer.state.level.FirstPersonHandsAndItemsRenderState;
import net.minecraft.client.renderer.state.level.PlayerRenderState;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.entity.HumanoidArm;
import net.minecraft.world.item.ItemStack;
import org.joml.Matrix4f;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Moves each first-person hand. Vanilla's own popPose undoes it. */
@Mixin(FirstPersonHandsAndItemsRenderer.class)
public abstract class FirstPersonHandsAndItemsRendererMixin {
    @Inject(method = "submitArmWithItem", at = @At("HEAD"), cancellable = true)
    private void icecore$hideHand(PlayerRenderState player, FirstPersonHandsAndItemsRenderState state, float partialTicks, float xRot, InteractionHand side, float attack, ItemStack item, float armHeight, PoseStack pose, SubmitNodeCollector output, int light, CallbackInfo callback) {
        if (dev.icecore.client.mods.IcecoreHud.handHidden()) callback.cancel();
    }

    @Inject(method = "submitArmWithItem", at = @At(value = "INVOKE", target = "Lcom/mojang/blaze3d/vertex/PoseStack;pushPose()V", shift = At.Shift.AFTER, ordinal = 0))
    private void icecore$moveHand(PlayerRenderState player, FirstPersonHandsAndItemsRenderState state, float partialTicks, float xRot, InteractionHand side, float attack, ItemStack item, float armHeight,
                                  PoseStack pose, SubmitNodeCollector output, int light, CallbackInfo callback) {
        boolean right = (player.avatarRenderState.mainArm == HumanoidArm.RIGHT) == (side == InteractionHand.MAIN_HAND);
        int hand = right ? IcecoreHands.RIGHT : IcecoreHands.LEFT;
        int kind = icecore$kind(item);
        if (!IcecoreHands.changed(hand, kind)) return;
        float x = IcecoreHands.pivotX(hand);
        pose.mulPose(new Matrix4f()
            .translation(x + IcecoreHands.x(hand), IcecoreHands.PIVOT_Y + IcecoreHands.y(hand), IcecoreHands.PIVOT_Z + IcecoreHands.z(hand))
            .rotateZ((float) Math.toRadians(IcecoreHands.tilt(hand)))
            .scale(IcecoreHands.size(hand, kind))
            .translate(-x, -IcecoreHands.PIVOT_Y, -IcecoreHands.PIVOT_Z));
    }

    private static int icecore$kind(ItemStack item) {
        if (item.isEmpty()) return IcecoreHands.NOTHING;
        if (item.getItem() instanceof net.minecraft.world.item.ShieldItem) return IcecoreHands.SHIELD;
        if (item.is(net.minecraft.tags.ItemTags.SWORDS) || item.getItem() instanceof net.minecraft.world.item.ProjectileWeaponItem
            || item.getItem() instanceof net.minecraft.world.item.TridentItem || item.getItem() instanceof net.minecraft.world.item.MaceItem) return IcecoreHands.WEAPON;
        if (item.has(net.minecraft.core.component.DataComponents.TOOL) || item.is(net.minecraft.tags.ItemTags.HOES)) return IcecoreHands.TOOL;
        if (item.getItem() instanceof net.minecraft.world.item.BlockItem) return IcecoreHands.BLOCK;
        if (item.has(net.minecraft.core.component.DataComponents.FOOD) || item.getItem() instanceof net.minecraft.world.item.PotionItem) return IcecoreHands.FOOD;
        return IcecoreHands.OTHER;
    }
}
