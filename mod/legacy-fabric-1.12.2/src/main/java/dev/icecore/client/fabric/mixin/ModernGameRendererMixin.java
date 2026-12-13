package dev.icecore.client.fabric.mixin;

import dev.icecore.client.mods.IcecoreHud;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.render.GameRenderer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.ModifyArg;
import org.spongepowered.asm.mixin.injection.ModifyVariable;

/** Visual ratio, and the closer third-person camera in a fight. */
@Mixin(GameRenderer.class)
public abstract class ModernGameRendererMixin {
    @ModifyArg(method = {"setupCamera", "renderHand", "renderWorld(IFJ)V", "method_9777"}, index = 1, at = @At(value = "INVOKE", target = "Lorg/lwjgl/util/glu/Project;gluPerspective(FFFF)V", remap = false))
    private float icecore$ratio(float aspect) {
        MinecraftClient client = MinecraftClient.getInstance();
        return aspect / IcecoreHud.stretch((float) client.width / Math.max(1, client.height));
    }

    @ModifyVariable(method = "transformCamera", at = @At("STORE"), index = 10)
    private double icecore$distance(double distance) {
        return IcecoreHud.cameraDistance((float) distance);
    }
}
