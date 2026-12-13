package dev.icecore.client.fabric.mixin;

import dev.icecore.client.fabric.GlStateManager;
import dev.icecore.client.ui.IcecoreHands;
import net.minecraft.client.render.item.HeldItemRenderer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Moves the first-person hand. Vanilla's own popMatrix undoes it. */
@Mixin(HeldItemRenderer.class)
public abstract class HeldItemRendererMixin {
    @org.spongepowered.asm.mixin.Shadow
    private net.minecraft.item.ItemStack mainHand;

    private int icecore$kind() {
        if (mainHand == null) return IcecoreHands.NOTHING;
        net.minecraft.item.Item item = mainHand.getItem();
        if (item instanceof net.minecraft.item.SwordItem || item instanceof net.minecraft.item.BowItem) return IcecoreHands.WEAPON;
        if (item instanceof net.minecraft.item.ToolItem || item instanceof net.minecraft.item.HoeItem || item instanceof net.minecraft.item.ShearsItem) return IcecoreHands.TOOL;
        if (item instanceof net.minecraft.item.BlockItem) return IcecoreHands.BLOCK;
        return item instanceof net.minecraft.item.FoodItem || item instanceof net.minecraft.item.PotionItem ? IcecoreHands.FOOD : IcecoreHands.OTHER;
    }

    @Inject(method = "renderArmHoldingItem", at = @At("HEAD"), cancellable = true)
    private void icecore$hideHand(float tickDelta, CallbackInfo callback) {
        if (dev.icecore.client.mods.IcecoreHud.handHidden()) callback.cancel();
    }

    @Inject(method = "renderArmHoldingItem", at = {
        @At(value = "INVOKE", target = "Lorg/lwjgl/opengl/GL11;glPushMatrix()V", shift = At.Shift.AFTER, ordinal = 1, remap = false),
        @At(value = "INVOKE", target = "Lorg/lwjgl/opengl/GL11;glPushMatrix()V", shift = At.Shift.AFTER, ordinal = 3, remap = false),
        @At(value = "INVOKE", target = "Lorg/lwjgl/opengl/GL11;glPushMatrix()V", shift = At.Shift.AFTER, ordinal = 4, remap = false)})
    private void icecore$moveHand(float tickDelta, CallbackInfo callback) {
        int hand = IcecoreHands.RIGHT;
        int kind = icecore$kind();
        if (!IcecoreHands.changed(hand, kind)) return;
        float x = IcecoreHands.pivotX(hand);
        float size = IcecoreHands.size(hand, kind);
        GlStateManager.translate(x + IcecoreHands.x(hand), IcecoreHands.PIVOT_Y + IcecoreHands.y(hand), IcecoreHands.PIVOT_Z + IcecoreHands.z(hand));
        GlStateManager.rotate(IcecoreHands.tilt(hand), 0.0F, 0.0F, 1.0F);
        GlStateManager.scale(size, size, size);
        GlStateManager.translate(-x, -IcecoreHands.PIVOT_Y, -IcecoreHands.PIVOT_Z);
    }
}
