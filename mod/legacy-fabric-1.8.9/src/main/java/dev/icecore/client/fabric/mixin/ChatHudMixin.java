package dev.icecore.client.fabric.mixin;

import com.mojang.blaze3d.platform.GlStateManager;
import dev.icecore.client.mods.IcecoreChat;
import net.minecraft.client.gui.hud.ChatHud;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Smooth Chat. */
@Mixin(ChatHud.class)
public abstract class ChatHudMixin {
    @Inject(method = "addMessage(Lnet/minecraft/text/Text;I)V", at = @At("HEAD"))
    private void icecore$added(net.minecraft.text.Text text, int id, CallbackInfo callback) {
        IcecoreChat.added();
    }

    @Inject(method = "render(I)V", at = @At("HEAD"))
    private void icecore$slide(int ticks, CallbackInfo callback) {
        GlStateManager.pushMatrix();
        GlStateManager.translate(0.0F, IcecoreChat.offset(), 0.0F);
    }

    @Inject(method = "render(I)V", at = @At("RETURN"))
    private void icecore$place(int ticks, CallbackInfo callback) {
        GlStateManager.popMatrix();
    }
}
