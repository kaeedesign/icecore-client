package dev.icecore.client.modern;

import com.mojang.blaze3d.platform.NativeImage;
import com.mojang.blaze3d.systems.RenderSystem;
import dev.icecore.client.modern.mixin.NativeImageAccessor;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.texture.DynamicTexture;
import net.minecraft.resources.ResourceLocation;
import org.lwjgl.system.MemoryUtil;

/** An {@link IcecoreRaster} shown as a Minecraft 1.21.1 texture. */
public final class IcecoreSurface extends IcecoreRaster {
    private final ResourceLocation id;
    private final boolean smooth;
    private NativeImage pixels;
    private DynamicTexture texture;

    public IcecoreSurface(String name, boolean smooth) {
        this.id = new ResourceLocation("icecore", "ui/" + name);
        this.smooth = smooth;
    }

    @Override
    protected void upload(int[] abgr, boolean resized) {
        if (texture == null || resized) {
            pixels = new NativeImage(width, height, true);
            texture = new DynamicTexture(pixels);
            // Registering under the same name closes the previous texture.
            Minecraft.getInstance().getTextureManager().register(id, texture);
            texture.setFilter(smooth, false);
        }
        MemoryUtil.memIntBuffer(((NativeImageAccessor) (Object) pixels).icecore$pixels(), width * height).put(abgr, 0, width * height);
        texture.upload();
    }

    /** Shows the picture over a rectangle given in GUI pixels. */
    public void draw(GuiGraphics graphics, float x, float y, float w, float h, float alpha) {
        if (texture == null || alpha <= 0.0F) return;
        graphics.pose().pushPose();
        graphics.pose().translate(x, y, 0.0F);
        graphics.pose().scale(w / width, h / height, 1.0F);
        RenderSystem.disableAlphaTest();
        RenderSystem.enableBlend();
        RenderSystem.defaultBlendFunc();
        graphics.setColor(1.0F, 1.0F, 1.0F, Math.min(1.0F, alpha));
        graphics.blit(id, 0, 0, width, height, 0.0F, 0.0F, width, height, width, height);
        graphics.setColor(1.0F, 1.0F, 1.0F, 1.0F);
        RenderSystem.disableBlend();
        RenderSystem.enableAlphaTest();
        graphics.pose().popPose();
    }
}
