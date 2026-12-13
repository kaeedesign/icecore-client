package dev.icecore.client.modern.mixin;

import dev.icecore.client.mods.IcecoreMods;
import net.minecraft.client.Minecraft;
import net.minecraft.client.Options;
import net.minecraft.client.renderer.LightTexture;
import org.objectweb.asm.Opcodes;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Redirect;

/** Fullbright: the world sees a brighter value while the saved setting stays the same. */
@Mixin(LightTexture.class)
public abstract class OptionsMixin {
    @Redirect(method = "updateLightTexture(F)V", at = @At(value = "FIELD", target = "Lnet/minecraft/client/Options;gamma:D", opcode = Opcodes.GETFIELD))
    private double icecore$gamma(Options options) {
        return IcecoreMods.FULLBRIGHT.enabled && Minecraft.getInstance().level != null ? 16.0 : options.gamma;
    }
}
