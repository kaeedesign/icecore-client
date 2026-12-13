package dev.icecore.client.fabric;

import dev.icecore.client.mods.IcecoreHud;
import dev.icecore.client.fabric.GlStateManager;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.DrawableHelper;
import net.minecraft.client.render.DiffuseLighting;
import net.minecraft.item.ItemStack;

/** Lets the built-in mods draw with the game's own text, rectangles and item icons. */
public final class IcecoreFabricCanvas implements IcecoreHud.Canvas {
    private static final net.minecraft.client.render.item.ItemRenderer ITEMS = new net.minecraft.client.render.item.ItemRenderer();
    public static final IcecoreFabricCanvas INSTANCE = new IcecoreFabricCanvas();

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
        DrawableHelper.fill(left, top, right, bottom, color);
    }

    @Override
    public void text(String text, int x, int y, int color, boolean shadow) {
        MinecraftClient.getInstance().textRenderer.draw(text, x, y, color, shadow);
    }

    @Override
    public int textWidth(String text) {
        return MinecraftClient.getInstance().textRenderer.getStringWidth(text);
    }

    @Override
    public void picture(dev.icecore.client.mods.IcecoreMap.Picture picture, float x, float y, float width, float height, float alpha) {
        dev.icecore.client.ui.IcecorePictures.draw(picture, x, y, width, height, alpha);
    }

    @Override
    public boolean head(String player, int x, int y, int size) {
        net.minecraft.client.network.ClientPlayNetworkHandler connection = MinecraftClient.getInstance().getNetworkHandler();
        if (connection == null || MinecraftClient.getInstance().world == null) return false;
        net.minecraft.client.network.AbstractClientPlayerEntity found = null;
        for (Object entry : MinecraftClient.getInstance().world.playerEntities) {
            if (entry instanceof net.minecraft.client.network.AbstractClientPlayerEntity && ((net.minecraft.client.network.AbstractClientPlayerEntity) entry).getGameProfile().getName().equals(player)) found = (net.minecraft.client.network.AbstractClientPlayerEntity) entry;
        }
        if (found == null) return false;
        // The mappings have these names swapped: "getCapeId" is the skin.
        MinecraftClient.getInstance().getTextureManager().bindTexture(found.getCapeId());
        GlStateManager.color(1.0F, 1.0F, 1.0F, 1.0F);
        GlStateManager.enableBlend();
        // The face, and the hat on top of it.
        DrawableHelper.drawTexture(x, y, 8.0F, 8.0F, 8, 8, size, size, 64.0F, 32.0F);
        DrawableHelper.drawTexture(x, y, 40.0F, 8.0F, 8, 8, size, size, 64.0F, 32.0F);
        return true;
    }

    @Override
    public void item(int slot, int x, int y) {
        ItemStack stack = IcecoreFabricGame.STACKS[slot];
        if (stack == null) return;
        GlStateManager.enableRescaleNormal();
        DiffuseLighting.enable();
        ITEMS.method_6920(MinecraftClient.getInstance().textRenderer, MinecraftClient.getInstance().getTextureManager(), stack, x, y);
        ITEMS.method_5178(MinecraftClient.getInstance().textRenderer, MinecraftClient.getInstance().getTextureManager(), stack, x, y, "");
        DiffuseLighting.disable();
        GlStateManager.disableRescaleNormal();
        GlStateManager.disableLighting();
        GlStateManager.disableDepthTest();
        GlStateManager.enableBlend();
    }
}
