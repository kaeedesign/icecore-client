package dev.icecore.client.fabric.mixin;

import com.mojang.blaze3d.platform.GlStateManager;
import dev.icecore.client.fabric.IcecoreFabricCanvas;
import dev.icecore.client.mods.IcecoreLoading;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.texture.TextureManager;
import net.minecraft.client.util.Window;
import org.lwjgl.opengl.GL11;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** The ICECORE loading screen. The game draws it once and then works, so it does not move here. */
@Mixin(MinecraftClient.class)
public abstract class LoadingMixin {
    @Inject(method = "loadLogo", at = @At("HEAD"), cancellable = true)
    private void icecore$logo(TextureManager textures, CallbackInfo callback) {
        callback.cancel();
        MinecraftClient client = (MinecraftClient) (Object) this;
        Window window = new Window(client);
        GlStateManager.viewport(0, 0, client.width, client.height);
        GlStateManager.matrixMode(GL11.GL_PROJECTION);
        GlStateManager.loadIdentity();
        GlStateManager.ortho(0.0, window.getWidth(), window.getHeight(), 0.0, 1000.0, 3000.0);
        GlStateManager.matrixMode(GL11.GL_MODELVIEW);
        GlStateManager.loadIdentity();
        GlStateManager.translate(0.0F, 0.0F, -2000.0F);
        GlStateManager.disableLighting();
        GlStateManager.disableFog();
        GlStateManager.disableDepthTest();
        int color = IcecoreLoading.BACKGROUND;
        GlStateManager.clearColor((color >> 16 & 255) / 255.0F, (color >> 8 & 255) / 255.0F, (color & 255) / 255.0F, 1.0F);
        GlStateManager.clear(GL11.GL_COLOR_BUFFER_BIT | GL11.GL_DEPTH_BUFFER_BIT);
        IcecoreLoading.draw(IcecoreFabricCanvas.INSTANCE, window.getWidth(), window.getHeight(), -1.0F, 1.0F, true);
        GlStateManager.enableAlphaTest();
        GlStateManager.alphaFunc(516, 0.1F);
        client.updateDisplay();
    }
}
