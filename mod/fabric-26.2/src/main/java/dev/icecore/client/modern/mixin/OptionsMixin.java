package dev.icecore.client.modern.mixin;

import dev.icecore.client.modern.IcecoreGame;
import dev.icecore.client.mods.IcecoreMods;
import net.minecraft.client.Minecraft;
import net.minecraft.client.OptionInstance;
import net.minecraft.client.Options;
import net.minecraft.client.gui.screens.options.OptionsSubScreen;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** Fullbright: the world sees a brighter value while the settings screen and the saved file keep the real one. */
@Mixin(Options.class)
public abstract class OptionsMixin {
    @Inject(method = "gamma()Lnet/minecraft/client/OptionInstance;", at = @At("HEAD"), cancellable = true)
    private void icecore$gamma(CallbackInfoReturnable<OptionInstance<Double>> callback) {
        if (!IcecoreMods.FULLBRIGHT.enabled) return;
        Minecraft client = Minecraft.getInstance();
        if (client != null && client.level != null && !(client.gui.screen() instanceof OptionsSubScreen)) callback.setReturnValue(IcecoreGame.BRIGHT);
    }
}
