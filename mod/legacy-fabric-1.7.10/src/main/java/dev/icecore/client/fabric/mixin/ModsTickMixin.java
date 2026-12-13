package dev.icecore.client.fabric.mixin;

import dev.icecore.client.mods.IcecoreHud;
import net.minecraft.client.MinecraftClient;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Runs the built-in mods before the game reads the movement keys. */
@Mixin(MinecraftClient.class)
public abstract class ModsTickMixin {
    @Inject(method = "tick", at = @At("HEAD"))
    private void icecore$mods(CallbackInfo callback) {
        MinecraftClient client = (MinecraftClient) (Object) this;
        dev.icecore.client.fabric.IcecoreFabricBadge.tick();
        IcecoreHud.tick(client.world != null && client.field_3805 != null);
    }
}
