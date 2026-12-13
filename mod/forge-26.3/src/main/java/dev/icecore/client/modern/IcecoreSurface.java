package dev.icecore.client.modern;

import com.mojang.blaze3d.platform.NativeImage;
import com.mojang.blaze3d.systems.RenderSystem;
import com.mojang.renderpearl.api.textures.FilterMode;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.renderer.RenderPipelines;
import net.minecraft.client.renderer.texture.DynamicTexture;
import net.minecraft.resources.Identifier;
import org.lwjgl.system.MemoryUtil;

/** An {@link IcecoreRaster} shown as a Minecraft 26.3 texture. */
public final class IcecoreSurface extends IcecoreRaster {
    private final Identifier id;
    private final boolean smooth;
    private NativeImage pixels;
    private DynamicTexture texture;

    public IcecoreSurface(String name, boolean smooth) {
        this.id = Identifier.fromNamespaceAndPath("icecore", "ui/" + name);
        this.smooth = smooth;
    }

    @Override
    protected void upload(int[] abgr, boolean resized) {
        if (texture == null || resized) {
            pixels = new NativeImage(width, height, true);
            boolean linear = smooth;
            texture = new DynamicTexture(() -> "ICECORE " + id, pixels) {
                {
                    if (linear) sampler = RenderSystem.getSamplerCache().getClampToEdge(FilterMode.LINEAR);
                }
            };
            // Registering under the same name closes the previous texture.
            Minecraft.getInstance().getTextureManager().register(id, texture);
        }
        MemoryUtil.memIntBuffer(pixels.getPointer(), width * height).put(abgr, 0, width * height);
        texture.upload();
    }

    /** Shows the picture over a rectangle given in GUI pixels. */
    public void draw(GuiGraphicsExtractor graphics, float x, float y, float w, float h, float alpha) {
        if (texture == null || alpha <= 0.0F) return;
        graphics.pose().pushMatrix();
        graphics.pose().translate(x, y);
        graphics.pose().scale(w / width, h / height);
        graphics.blit(RenderPipelines.GUI_TEXTURED, id, 0, 0, 0.0F, 0.0F, width, height, width, height, width, height,
            Math.round(Math.min(1.0F, alpha) * 255.0F) << 24 | 0xFFFFFF);
        graphics.pose().popMatrix();
    }
}
