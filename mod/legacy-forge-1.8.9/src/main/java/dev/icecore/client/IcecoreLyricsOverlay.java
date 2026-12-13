package dev.icecore.client;

import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.GlStateManager;
import net.minecraft.client.renderer.entity.RenderManager;
import net.minecraft.entity.player.EntityPlayer;

public final class IcecoreLyricsOverlay {
    public static void render(float partialTicks) {
        String line = IcecoreLyrics.currentLine();
        Minecraft minecraft = Minecraft.getMinecraft();
        EntityPlayer player = minecraft.thePlayer;
        if (line.isEmpty() || player == null || minecraft.gameSettings.hideGUI) return;
        RenderManager renderManager = minecraft.getRenderManager();
        double x = player.lastTickPosX + (player.posX - player.lastTickPosX) * partialTicks - renderManager.viewerPosX;
        double y = player.lastTickPosY + (player.posY - player.lastTickPosY) * partialTicks + player.height + IcecoreSettings.lyricsHeightOffset - renderManager.viewerPosY;
        double z = player.lastTickPosZ + (player.posZ - player.lastTickPosZ) * partialTicks - renderManager.viewerPosZ;

        GlStateManager.pushMatrix();
        GlStateManager.translate(x, y, z);
        GlStateManager.rotate(-renderManager.playerViewY, 0.0F, 1.0F, 0.0F);
        GlStateManager.rotate(renderManager.playerViewX, 1.0F, 0.0F, 0.0F);
        float scale = 0.02F * IcecoreSettings.lyricsScale;
        GlStateManager.scale(-scale, -scale, scale);
        GlStateManager.disableLighting();
        GlStateManager.depthMask(false);
        int width = minecraft.fontRendererObj.getStringWidth(line);
        minecraft.fontRendererObj.drawStringWithShadow(line, -width / 2.0F, 0.0F, 0xFFFFFFFF);
        GlStateManager.depthMask(true);
        GlStateManager.enableLighting();
        GlStateManager.popMatrix();
    }

    private IcecoreLyricsOverlay() {
    }
}