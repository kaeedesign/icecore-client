package dev.icecore.client.modern.mixin;

import dev.icecore.client.mods.IcecoreHud;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.GameRenderer;
import org.joml.Matrix4f;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** Visual ratio. */
@Mixin(GameRenderer.class)
public abstract class RatioMixin {
    @Inject(method = "getProjectionMatrix(D)Lorg/joml/Matrix4f;", at = @At("RETURN"))
    private void icecore$ratio(double fov, CallbackInfoReturnable<Matrix4f> callback) {
        Matrix4f matrix = callback.getReturnValue();
        matrix.m00(matrix.m00() * IcecoreHud.stretch((float) Minecraft.getInstance().getWindow().getWidth() / Minecraft.getInstance().getWindow().getHeight()));
    }
}
