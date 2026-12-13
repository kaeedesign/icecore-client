package dev.icecore.client.fabric.mixin;

import dev.icecore.client.fabric.IcecoreFabricBadge;
import net.minecraft.client.font.TextRenderer;
import net.minecraft.client.gui.hud.ChatHud;
import net.minecraft.text.Text;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.ModifyVariable;
import org.spongepowered.asm.mixin.injection.Redirect;

/** The ICECORE logo in front of chat messages of players who have it. */
@Mixin(ChatHud.class)
public abstract class ChatBadgeMixin {
    @ModifyVariable(method = "addMessage(Lnet/minecraft/text/Text;I)V", at = @At("HEAD"), argsOnly = true)
    private Text icecore$badge(Text message) {
        return IcecoreFabricBadge.chat(message);
    }

    @Redirect(method = "render(I)V", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/font/TextRenderer;method_956(Ljava/lang/String;III)I"))
    private int icecore$drawBadge(TextRenderer renderer, String text, int x, int y, int color) {
        if (text != null && IcecoreFabricBadge.marked(text)) IcecoreFabricBadge.draw(x, y, (color >>> 24) / 255.0F);
        return renderer.method_956(text, x, y, color);
    }
}
