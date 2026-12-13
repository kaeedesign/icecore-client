package dev.icecore.client.modern.mixin;

import dev.icecore.client.mods.IcecoreHud;
import net.minecraft.client.Camera;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.ModifyVariable;

/** Brings the third-person camera closer in a fight, never further than the game does. */
@Mixin(Camera.class)
public abstract class FightCamMixin {
    @ModifyVariable(method = "getMaxZoom(F)F", at = @At("HEAD"), argsOnly = true)
    private float icecore$distance(float distance) {
        return IcecoreHud.cameraDistance(distance);
    }
}
