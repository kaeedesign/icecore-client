package dev.icecore.client.modern.mixin;

import dev.icecore.client.modern.IcecoreFreelook;
import net.minecraft.client.Camera;
import net.minecraft.client.Minecraft;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.level.BlockGetter;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.Unique;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.Redirect;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Points the camera with the 360\u00b0 view angles; the third-person orbit then follows from vanilla's zoom-out. */
@Mixin(Camera.class)
public abstract class CameraMixin {
    @Unique private boolean icecore$freelook;

    @Shadow protected abstract void setRotation(float yaw, float pitch, float roll);

    @Inject(method = "setup(Lnet/minecraft/world/level/BlockGetter;Lnet/minecraft/world/entity/Entity;ZZF)V", at = @At("HEAD"))
    private void icecore$beginSetup(BlockGetter level, Entity entity, boolean detached, boolean mirrored, float partialTick, CallbackInfo callback) {
        icecore$freelook = IcecoreFreelook.active() && entity != null && entity == Minecraft.getInstance().player;
    }

    // NeoForge's Camera.setup feeds the regular branch from ViewportEvent.ComputeCameraAngles through setRotation(FFF)
    // ordinal 0; ordinal 1 (the mirrored front view) is derived from it and setRotation(FF) is only the sleeping view.
    @Redirect(method = "setup(Lnet/minecraft/world/level/BlockGetter;Lnet/minecraft/world/entity/Entity;ZZF)V",
        at = @At(value = "INVOKE", target = "Lnet/minecraft/client/Camera;setRotation(FFF)V", ordinal = 0))
    private void icecore$rotation(Camera camera, float yaw, float pitch, float roll) {
        if (icecore$freelook) setRotation(IcecoreFreelook.yaw(), IcecoreFreelook.pitch(), roll);
        else setRotation(yaw, pitch, roll);
    }
}