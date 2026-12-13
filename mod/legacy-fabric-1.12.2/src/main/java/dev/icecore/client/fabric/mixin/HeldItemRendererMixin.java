package dev.icecore.client.fabric.mixin;

import com.mojang.blaze3d.platform.GlStateManager;
import dev.icecore.client.ui.IcecoreHands;
import net.minecraft.client.render.item.HeldItemRenderer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Moves the first-person hand. Vanilla's own popMatrix undoes it. */
@Mixin(HeldItemRenderer.class)
public abstract class HeldItemRendererMixin {
    private static int icecore$kind(net.minecraft.item.ItemStack stack) {
        if (stack.isEmpty()) return IcecoreHands.NOTHING;
        net.minecraft.item.Item item = stack.getItem();
        if (item instanceof net.minecraft.item.ShieldItem) return IcecoreHands.SHIELD;
        if (item instanceof net.minecraft.item.SwordItem || item instanceof net.minecraft.item.BowItem) return IcecoreHands.WEAPON;
        if (item instanceof net.minecraft.item.ToolItem || item instanceof net.minecraft.item.HoeItem || item instanceof net.minecraft.item.ShearsItem) return IcecoreHands.TOOL;
        if (item instanceof net.minecraft.item.BlockItem) return IcecoreHands.BLOCK;
        return item instanceof net.minecraft.item.FoodItem || item instanceof net.minecraft.item.PotionItem ? IcecoreHands.FOOD : IcecoreHands.OTHER;
    }

    @Inject(method = "method_12329", at = @At("HEAD"), cancellable = true)
    private void icecore$hideHand(net.minecraft.client.network.AbstractClientPlayerEntity player, float tickDelta, float pitch, net.minecraft.util.Hand side, float swing, net.minecraft.item.ItemStack stack, float equip, CallbackInfo callback) {
        if (dev.icecore.client.mods.IcecoreHud.handHidden()) callback.cancel();
    }

    @Inject(method = "method_12329", at = @At(value = "INVOKE", target = "Lcom/mojang/blaze3d/platform/GlStateManager;pushMatrix()V", shift = At.Shift.AFTER, ordinal = 0))
    private void icecore$moveHand(net.minecraft.client.network.AbstractClientPlayerEntity player, float tickDelta, float pitch, net.minecraft.util.Hand side, float swing, net.minecraft.item.ItemStack stack, float equip, CallbackInfo callback) {
        boolean right = (player.getDurability() == net.minecraft.client.gui.screen.options.HandOption.RIGHT) == (side == net.minecraft.util.Hand.MAIN_HAND);
        int hand = right ? IcecoreHands.RIGHT : IcecoreHands.LEFT;
        int kind = icecore$kind(stack);
        if (!IcecoreHands.changed(hand, kind)) return;
        float x = IcecoreHands.pivotX(hand);
        float size = IcecoreHands.size(hand, kind);
        GlStateManager.translate(x + IcecoreHands.x(hand), IcecoreHands.PIVOT_Y + IcecoreHands.y(hand), IcecoreHands.PIVOT_Z + IcecoreHands.z(hand));
        GlStateManager.rotate(IcecoreHands.tilt(hand), 0.0F, 0.0F, 1.0F);
        GlStateManager.scale(size, size, size);
        GlStateManager.translate(-x, -IcecoreHands.PIVOT_Y, -IcecoreHands.PIVOT_Z);
    }
}
