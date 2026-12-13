package dev.icecore.client.modern.mixin;

import dev.icecore.client.mods.IcecoreTime;
import net.minecraft.client.ClientClockManager;
import net.minecraft.core.Holder;
import net.minecraft.world.clock.WorldClock;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** Shows another time of day. */
@Mixin(ClientClockManager.class)
public abstract class TimeMixin {
    @Inject(method = "getTotalTicks", at = @At("RETURN"), cancellable = true)
    private void icecore$time(Holder<WorldClock> clock, CallbackInfoReturnable<Long> callback) {
        callback.setReturnValue(IcecoreTime.time(callback.getReturnValue()));
    }
}
