package dev.icecore.client.modern.mixin;

import com.mojang.blaze3d.platform.InputConstants;
import dev.icecore.client.mods.IcecoreHud;
import net.minecraft.client.KeyMapping;
import net.minecraft.client.Minecraft;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Counts clicks exactly, however many happen within one tick. */
@Mixin(KeyMapping.class)
public abstract class KeyMappingMixin {
    @Inject(method = "click(Lcom/mojang/blaze3d/platform/InputConstants$Key;)V", at = @At("HEAD"))
    private static void icecore$click(InputConstants.Key key, CallbackInfo callback) {
        Minecraft client = Minecraft.getInstance();
        if (client.player == null) return;
        if (client.options.keyAttack.saveString().equals(key.getName())) IcecoreHud.clicked(true);
        else if (client.options.keyUse.saveString().equals(key.getName())) IcecoreHud.clicked(false);
    }
}
