package dev.icecore.client.fabric.mixin;

import dev.icecore.client.mods.IcecoreHud;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.option.KeyBinding;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Counts clicks exactly, however many happen within one tick. */
@Mixin(KeyBinding.class)
public abstract class KeyBindingMixin {
    @Inject(method = "onKeyPressed", at = @At("HEAD"))
    private static void icecore$click(int code, CallbackInfo callback) {
        MinecraftClient client = MinecraftClient.getInstance();
        if (code == 0 || client.field_3805 == null) return;
        if (code == client.options.attackKey.getCode()) IcecoreHud.clicked(true);
        else if (code == client.options.useKey.getCode()) IcecoreHud.clicked(false);
    }
}
