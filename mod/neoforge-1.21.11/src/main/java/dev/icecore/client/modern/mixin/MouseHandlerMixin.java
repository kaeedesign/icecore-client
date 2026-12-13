package dev.icecore.client.modern.mixin;

import dev.icecore.client.modern.IcecoreFreelook;
import dev.icecore.client.modern.IcecoreKeys;
import net.minecraft.client.MouseHandler;
import net.minecraft.client.player.LocalPlayer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.Redirect;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** While the 360° view is active, mouse movement turns the camera instead of the player. */
@Mixin(MouseHandler.class)
public abstract class MouseHandlerMixin {
    @Inject(method = "onButton(JLnet/minecraft/client/input/MouseButtonInfo;I)V", at = @At("HEAD"))
    private void icecore$button(long window, net.minecraft.client.input.MouseButtonInfo info, int action, CallbackInfo callback) {
        IcecoreKeys.mouse(info.button(), action == 1);
    }

    @Redirect(method = "turnPlayer(D)V", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/player/LocalPlayer;turn(DD)V"))
    private void icecore$turn(LocalPlayer player, double deltaX, double deltaY) {
        if (IcecoreFreelook.active()) IcecoreFreelook.turn(deltaX, deltaY);
        else player.turn(deltaX, deltaY);
    }
}