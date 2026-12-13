package dev.icecore.client.modern.mixin;

import dev.icecore.client.modern.IcecoreFreelook;
import net.minecraft.client.Camera;
import net.minecraft.client.Minecraft;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.level.Level;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.Unique;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.Redirect;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Points the camera with the 360° view angles; the third-person orbit then follows from vanilla's zoom-out. */
@Mixin(Camera.class)
public abstract class CameraMixin {
    @Unique private boolean icecore$freelook;

    @Shadow protected abstract void setRotation(float yaw, float pitch);

    @Shadow protected abstract void setRotation(float yaw, float pitch, float roll);

    @Inject(method = "setup(Lnet/minecraft/world/level/Level;Lnet/minecraft/world/entity/Entity;ZZF)V", at = @At("HEAD"))
    private void icecore$beginSetup(Level level, Entity entity, boolean detached, boolean mirrored, float partialTick, CallbackInfo callback) {
        icecore$freelook = IcecoreFreelook.active() && entity != null && entity == Minecraft.getInstance().player;
    }

    // NeoForge's Camera.setup: setRotation(FF) ordinal 0 is the minecart-riding branch (ordinal 1 is the sleeping one);
    // the regular branch is setRotation(FFF) ordinal 0, fed by ViewportEvent.ComputeCameraAngles. The mirrored front view
    // (setRotation(FFF) ordinal 1) is derived from the rotation set before it.
    @Redirect(method = "setup(Lnet/minecraft/world/level/Level;Lnet/minecraft/world/entity/Entity;ZZF)V",
        at = @At(value = "INVOKE", target = "Lnet/minecraft/client/Camera;setRotation(FF)V", ordinal = 0))
    private void icecore$riddenRotation(Camera camera, float yaw, float pitch) {
        if (icecore$freelook) setRotation(IcecoreFreelook.yaw(), IcecoreFreelook.pitch());
        else setRotation(yaw, pitch);
    }

    @Redirect(method = "setup(Lnet/minecraft/world/level/Level;Lnet/minecraft/world/entity/Entity;ZZF)V",
        at = @At(value = "INVOKE", target = "Lnet/minecraft/client/Camera;setRotation(FFF)V", ordinal = 0))
    private void icecore$rotation(Camera camera, float yaw, float pitch, float roll) {
        if (icecore$freelook) setRotation(IcecoreFreelook.yaw(), IcecoreFreelook.pitch(), roll);
        else setRotation(yaw, pitch, roll);
    }
}