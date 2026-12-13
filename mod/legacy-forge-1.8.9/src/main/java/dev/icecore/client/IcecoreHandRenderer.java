package dev.icecore.client;

import dev.icecore.client.ui.IcecoreHands;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.EntityRenderer;
import net.minecraft.client.renderer.GlStateManager;
import net.minecraft.client.renderer.ItemRenderer;
import net.minecraftforge.fml.relauncher.ReflectionHelper;

/** Draws the first-person hand where the player put it. Forge's hand event fires before the game resets the position. */
public final class IcecoreHandRenderer extends ItemRenderer {
    private static boolean installed;

    private IcecoreHandRenderer(Minecraft minecraft) {
        super(minecraft);
    }

    public static void install() {
        Minecraft minecraft = Minecraft.getMinecraft();
        if (installed || minecraft.entityRenderer == null) return;
        installed = true;
        // Another mod's own hand renderer stays in charge.
        if (minecraft.entityRenderer.itemRenderer.getClass() != ItemRenderer.class) return;
        try {
            ItemRenderer renderer = new IcecoreHandRenderer(minecraft);
            ReflectionHelper.setPrivateValue(EntityRenderer.class, minecraft.entityRenderer, renderer, "itemRenderer", "field_78516_c");
            ReflectionHelper.setPrivateValue(Minecraft.class, minecraft, renderer, "itemRenderer", "field_175620_Y");
        } catch (RuntimeException exception) {
            System.out.println("[ICECORE] hand position is unavailable: " + exception);
        }
    }

    private static int kind() {
        net.minecraft.item.ItemStack held = Minecraft.getMinecraft().thePlayer == null ? null : Minecraft.getMinecraft().thePlayer.getHeldItem();
        if (held == null) return IcecoreHands.NOTHING;
        net.minecraft.item.Item item = held.getItem();
        if (item instanceof net.minecraft.item.ItemSword || item instanceof net.minecraft.item.ItemBow) return IcecoreHands.WEAPON;
        if (item instanceof net.minecraft.item.ItemTool || item instanceof net.minecraft.item.ItemHoe || item instanceof net.minecraft.item.ItemShears) return IcecoreHands.TOOL;
        if (item instanceof net.minecraft.item.ItemBlock) return IcecoreHands.BLOCK;
        return item instanceof net.minecraft.item.ItemFood || item instanceof net.minecraft.item.ItemPotion ? IcecoreHands.FOOD : IcecoreHands.OTHER;
    }

    @Override
    public void renderItemInFirstPerson(float partialTicks) {
        int hand = IcecoreHands.RIGHT;
        int kind = kind();
        if (!IcecoreHands.changed(hand, kind)) {
            super.renderItemInFirstPerson(partialTicks);
            return;
        }
        float x = IcecoreHands.pivotX(hand);
        float size = IcecoreHands.size(hand, kind);
        GlStateManager.pushMatrix();
        GlStateManager.translate(x + IcecoreHands.x(hand), IcecoreHands.PIVOT_Y + IcecoreHands.y(hand), IcecoreHands.PIVOT_Z + IcecoreHands.z(hand));
        GlStateManager.rotate(IcecoreHands.tilt(hand), 0.0F, 0.0F, 1.0F);
        GlStateManager.scale(size, size, size);
        GlStateManager.translate(-x, -IcecoreHands.PIVOT_Y, -IcecoreHands.PIVOT_Z);
        super.renderItemInFirstPerson(partialTicks);
        GlStateManager.popMatrix();
    }
}
