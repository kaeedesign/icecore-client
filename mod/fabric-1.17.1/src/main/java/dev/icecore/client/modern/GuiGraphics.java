package dev.icecore.client.modern;

import com.mojang.blaze3d.systems.RenderSystem;
import com.mojang.blaze3d.vertex.PoseStack;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.Font;
import net.minecraft.client.gui.GuiComponent;
import net.minecraft.client.renderer.GameRenderer;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.network.chat.Component;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.world.item.ItemStack;

/** What later versions of the game offer for drawing on the screen. */
public final class GuiGraphics extends GuiComponent {
    private final PoseStack pose;

    public GuiGraphics(PoseStack pose) {
        this.pose = pose;
    }

    public PoseStack pose() {
        return pose;
    }

    public int guiWidth() {
        return Minecraft.getInstance().getWindow().getGuiScaledWidth();
    }

    public int guiHeight() {
        return Minecraft.getInstance().getWindow().getGuiScaledHeight();
    }

    public MultiBufferSource.BufferSource bufferSource() {
        return Minecraft.getInstance().renderBuffers().bufferSource();
    }

    public void flush() {
        bufferSource().endBatch();
    }

    public void setColor(float red, float green, float blue, float alpha) {
        RenderSystem.setShaderColor(red, green, blue, alpha);
    }

    public void blit(ResourceLocation texture, int x, int y, int width, int height, float u, float v, int partWidth, int partHeight, int textureWidth, int textureHeight) {
        RenderSystem.setShader(GameRenderer::getPositionTexShader);
        RenderSystem.setShaderTexture(0, texture);
        blit(pose, x, y, width, height, u, v, partWidth, partHeight, textureWidth, textureHeight);
    }

    /** The head of the skin that was bound before. */
    public void face(int x, int y, int size) {
        RenderSystem.setShader(GameRenderer::getPositionTexShader);
        blit(pose, x, y, size, size, 8.0F, 8.0F, 8, 8, 64, 64);
        RenderSystem.enableBlend();
        blit(pose, x, y, size, size, 40.0F, 8.0F, 8, 8, 64, 64);
        RenderSystem.disableBlend();
    }

    public void enableScissor(int left, int top, int right, int bottom) {
        com.mojang.blaze3d.platform.Window window = Minecraft.getInstance().getWindow();
        double scale = window.getGuiScale();
        RenderSystem.enableScissor((int) (left * scale), (int) (window.getHeight() - bottom * scale), Math.max(0, (int) ((right - left) * scale)), Math.max(0, (int) ((bottom - top) * scale)));
    }

    public void disableScissor() {
        RenderSystem.disableScissor();
    }

    public void fill(int left, int top, int right, int bottom, int color) {
        fill(pose, left, top, right, bottom, color);
    }

    public void fillGradient(int left, int top, int right, int bottom, int from, int to) {
        fillGradient(pose, left, top, right, bottom, from, to);
    }

    public int drawString(Font font, String text, int x, int y, int color, boolean shadow) {
        return shadow ? font.drawShadow(pose, text, x, y, color) : font.draw(pose, text, x, y, color);
    }

    public int drawString(Font font, Component text, int x, int y, int color) {
        return font.drawShadow(pose, text, x, y, color);
    }

    public void renderItem(ItemStack stack, int x, int y) {
        place();
        Minecraft.getInstance().getItemRenderer().renderAndDecorateItem(stack, x, y);
        done();
    }

    public void renderItemDecorations(Font font, ItemStack stack, int x, int y, String text) {
        place();
        Minecraft.getInstance().getItemRenderer().renderGuiItemDecorations(font, stack, x, y, text);
        done();
    }

    /** Items do not know about the pose here. */
    private void place() {
        RenderSystem.getModelViewStack().pushPose();
        RenderSystem.getModelViewStack().mulPoseMatrix(pose.last().pose());
        RenderSystem.applyModelViewMatrix();
    }

    private void done() {
        RenderSystem.getModelViewStack().popPose();
        RenderSystem.applyModelViewMatrix();
    }
}
