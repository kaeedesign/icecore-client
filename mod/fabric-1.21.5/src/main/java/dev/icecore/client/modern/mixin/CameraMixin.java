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

    @Shadow protected abstract void setRotation(float yaw, float pitch);

    @Inject(method = "setup(Lnet/minecraft/world/level/BlockGetter;Lnet/minecraft/world/entity/Entity;ZZF)V", at = @At("HEAD"))
    private void icecore$beginSetup(BlockGetter level, Entity entity, boolean detached, boolean mirrored, float partialTick, CallbackInfo callback) {
        icecore$freelook = IcecoreFreelook.active() && entity != null && entity == Minecraft.getInstance().player;
    }

    // 1.21.1 has no minecart branch: ordinal 0 is the regular rotation; ordinal 1 (the mirrored front view) is derived
    // from it and ordinal 2 is the sleeping view.
    @Redirect(method = "setup(Lnet/minecraft/world/level/BlockGetter;Lnet/minecraft/world/entity/Entity;ZZF)V",
        at = @At(value = "INVOKE", target = "Lnet/minecraft/client/Camera;setRotation(FF)V", ordinal = 0))
    private void icecore$rotation(Camera camera, float yaw, float pitch) {
        if (icecore$freelook) setRotation(IcecoreFreelook.yaw(), IcecoreFreelook.pitch());
        else setRotation(yaw, pitch);
    }
}
