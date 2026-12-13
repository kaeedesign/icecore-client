package dev.icecore.client.modern.mixin;

import dev.icecore.client.mods.IcecoreHud;
import net.minecraft.client.Camera;
import net.minecraft.client.Minecraft;
import org.joml.Matrix4f;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.ModifyVariable;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** Visual ratio. */
@Mixin(Camera.class)
public abstract class RatioMixin {
    @ModifyVariable(method = "setupPerspective(FFFFF)V", at = @At("HEAD"), argsOnly = true, ordinal = 3)
    private float icecore$width(float width) {
        return width / IcecoreHud.stretch((float) Minecraft.getInstance().getWindow().getWidth() / Minecraft.getInstance().getWindow().getHeight());
    }

    @Inject(method = "createProjectionMatrixForCulling()Lorg/joml/Matrix4f;", at = @At("RETURN"))
    private void icecore$culling(CallbackInfoReturnable<Matrix4f> callback) {
        Matrix4f matrix = callback.getReturnValue();
        matrix.m00(matrix.m00() * IcecoreHud.stretch((float) Minecraft.getInstance().getWindow().getWidth() / Minecraft.getInstance().getWindow().getHeight()));
    }
}
