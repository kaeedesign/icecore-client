package dev.icecore.client.modern.mixin;

import dev.icecore.client.mods.IcecoreHud;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.GameRenderer;
import com.mojang.math.Matrix4f;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** Visual ratio. */
@Mixin(GameRenderer.class)
public abstract class RatioMixin {
    @Inject(method = "getProjectionMatrix(Lnet/minecraft/client/Camera;FZ)Lcom/mojang/math/Matrix4f;", at = @At("RETURN"))
    private void icecore$ratio(net.minecraft.client.Camera camera, float partialTick, boolean useSetting, CallbackInfoReturnable<Matrix4f> callback) {
        Matrix4f matrix = callback.getReturnValue();
        matrix.multiply(Matrix4f.createScaleMatrix(IcecoreHud.stretch((float) Minecraft.getInstance().getWindow().getWidth() / Minecraft.getInstance().getWindow().getHeight()), 1.0F, 1.0F));
    }
}
