package dev.icecore.client.fabric.mixin;

import dev.icecore.client.media.IcecoreLyricsRenderer;
import dev.icecore.client.fabric.IcecoreFabricCanvas;
import dev.icecore.client.fabric.IcecoreFabricHudEditor;
import dev.icecore.client.fabric.IcecoreFabricScreen;
import dev.icecore.client.mods.IcecoreHud;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.hud.InGameHud;
import net.minecraft.client.util.Window;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(InGameHud.class)
public abstract class InGameHudMixin {
    @Inject(method = "render(FZII)V", at = @At("TAIL"))
    private void icecore$renderMusicHud(float tickDelta, boolean inScreen, int mouseX, int mouseY, CallbackInfo callbackInfo) {
        MinecraftClient client = MinecraftClient.getInstance();
        if (client.options.hudHidden || client.options.debugEnabled) return;
        Window window = new Window(client, client.width, client.height);
        if (!(client.currentScreen instanceof IcecoreFabricScreen) && !(client.currentScreen instanceof IcecoreFabricHudEditor) && !(client.currentScreen instanceof dev.icecore.client.fabric.IcecoreFabricMapScreen)) {
            dev.icecore.client.mods.IcecoreWaypoints.renderCaptured(IcecoreFabricCanvas.INSTANCE, (int) window.getScaledWidth(), (int) window.getScaledHeight());
            IcecoreHud.render(IcecoreFabricCanvas.INSTANCE, (int) window.getScaledWidth(), (int) window.getScaledHeight());
        }
        if (client.currentScreen != null) return;
        IcecoreLyricsRenderer.renderHud((int) window.getScaledWidth(), (int) window.getScaledHeight());
    }
}