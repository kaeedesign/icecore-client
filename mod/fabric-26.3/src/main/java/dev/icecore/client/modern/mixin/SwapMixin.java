package dev.icecore.client.modern.mixin;

import dev.icecore.client.modern.IcecoreSwap;
import net.minecraft.client.Minecraft;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** Lets the Swap Helper act around an attack click. */
@Mixin(Minecraft.class)
public abstract class SwapMixin {
    @Inject(method = "startAttack()Z", at = @At("HEAD"))
    private void icecore$before(CallbackInfoReturnable<Boolean> callback) {
        IcecoreSwap.before((Minecraft) (Object) this);
    }

    @Inject(method = "startAttack()Z", at = @At("RETURN"))
    private void icecore$after(CallbackInfoReturnable<Boolean> callback) {
        IcecoreSwap.after((Minecraft) (Object) this);
    }
}
