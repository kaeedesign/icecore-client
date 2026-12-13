package dev.icecore.client.modern.mixin;

import dev.icecore.client.mods.IcecoreTime;
import net.minecraft.client.multiplayer.ClientLevel;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Lets the game count its own time as usual. */
@Mixin(ClientLevel.class)
public abstract class TimeCountMixin {
    @Inject(method = "tickTime()V", at = @At("HEAD"))
    private void icecore$start(CallbackInfo callback) {
        IcecoreTime.counting(true);
    }

    @Inject(method = "tickTime()V", at = @At("RETURN"))
    private void icecore$end(CallbackInfo callback) {
        IcecoreTime.counting(false);
    }
}
