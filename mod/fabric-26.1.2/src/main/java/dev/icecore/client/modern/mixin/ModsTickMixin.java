package dev.icecore.client.modern.mixin;

import dev.icecore.client.mods.IcecoreHud;
import net.minecraft.client.Minecraft;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Runs the built-in mods before the game reads the movement keys. */
@Mixin(Minecraft.class)
public abstract class ModsTickMixin {
    @Inject(method = "tick()V", at = @At("HEAD"))
    private void icecore$mods(CallbackInfo callback) {
        Minecraft client = (Minecraft) (Object) this;
        IcecoreHud.tick(client.level != null && client.player != null);
    }
}
