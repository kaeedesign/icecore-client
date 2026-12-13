package dev.icecore.client.modern.mixin;

import dev.icecore.client.mods.IcecoreTime;
import net.minecraft.client.multiplayer.ClientLevel;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** Shows another time of day. */
@Mixin(ClientLevel.ClientLevelData.class)
public abstract class TimeMixin {
    @Inject(method = "getDayTime()J", at = @At("RETURN"), cancellable = true)
    private void icecore$time(CallbackInfoReturnable<Long> callback) {
        callback.setReturnValue(IcecoreTime.time(callback.getReturnValue()));
    }
}
