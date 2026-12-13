package dev.icecore.client;

import dev.icecore.client.mods.IcecoreHud;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.Gui;
import net.minecraft.client.renderer.GlStateManager;
import net.minecraft.client.renderer.RenderHelper;
import net.minecraft.item.ItemStack;

/** Lets the built-in mods draw with the game's own text, rectangles and item icons. */
public final class IcecoreCanvas implements IcecoreHud.Canvas {
    public static final IcecoreCanvas INSTANCE = new IcecoreCanvas();

    @Override
    public void begin(float x, float y, float scale) {
        GlStateManager.pushMatrix();
        GlStateManager.translate(x, y, 0.0F);
        GlStateManager.scale(scale, scale, 1.0F);
    }

    @Override
    public void end() {
        GlStateManager.popMatrix();
        GlStateManager.color(1.0F, 1.0F, 1.0F, 1.0F);
    }

    @Override
    public void rect(int left, int top, int right, int bottom, int color) {
        Gui.drawRect(left, top, right, bottom, color);
    }

    @Override
    public void text(String text, int x, int y, int color, boolean shadow) {
        Minecraft.getMinecraft().fontRendererObj.drawString(text, x, y, color, shadow);
    }

    @Override
    public int textWidth(String text) {
        return Minecraft.getMinecraft().fontRendererObj.getStringWidth(text);
    }

    @Override
    public void picture(dev.icecore.client.mods.IcecoreMap.Picture picture, float x, float y, float width, float height, float alpha) {
        dev.icecore.client.ui.IcecorePictures.draw(picture, x, y, width, height, alpha);
    }

    @Override
    public boolean head(String player, int x, int y, int size) {
        net.minecraft.client.network.NetHandlerPlayClient connection = Minecraft.getMinecraft().getNetHandler();
        net.minecraft.client.network.NetworkPlayerInfo info = connection == null ? null : connection.getPlayerInfo(player);
        if (info == null) return false;
        Minecraft.getMinecraft().getTextureManager().bindTexture(info.getLocationSkin());
        GlStateManager.color(1.0F, 1.0F, 1.0F, 1.0F);
        GlStateManager.enableBlend();
        // The face, and the hat on top of it.
        Gui.drawScaledCustomSizeModalRect(x, y, 8.0F, 8.0F, 8, 8, size, size, 64.0F, 64.0F);
        Gui.drawScaledCustomSizeModalRect(x, y, 40.0F, 8.0F, 8, 8, size, size, 64.0F, 64.0F);
        return true;
    }

    @Override
    public void item(int slot, int x, int y) {
        ItemStack stack = IcecoreGame.STACKS[slot];
        if (stack == null) return;
        GlStateManager.enableRescaleNormal();
        RenderHelper.enableGUIStandardItemLighting();
        Minecraft.getMinecraft().getRenderItem().renderItemAndEffectIntoGUI(stack, x, y);
        Minecraft.getMinecraft().getRenderItem().renderItemOverlayIntoGUI(Minecraft.getMinecraft().fontRendererObj, stack, x, y, "");
        RenderHelper.disableStandardItemLighting();
        GlStateManager.disableRescaleNormal();
        GlStateManager.disableLighting();
        GlStateManager.disableDepth();
        GlStateManager.enableBlend();
    }
}
