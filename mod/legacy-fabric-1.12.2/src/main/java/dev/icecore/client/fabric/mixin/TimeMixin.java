package dev.icecore.client.fabric.mixin;

import dev.icecore.client.mods.IcecoreTime;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.render.GameRenderer;
import net.minecraft.client.world.ClientWorld;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Unique;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Shows another time of day while a frame is drawn. */
@Mixin(GameRenderer.class)
public abstract class TimeMixin {
    @Unique private ClientWorld icecore$world;
    @Unique private long icecore$real;

    @Inject(method = "render(FJ)V", at = @At("HEAD"))
    private void icecore$timeStart(float tickDelta, long limitTime, CallbackInfo callback) {
        ClientWorld world = MinecraftClient.getInstance().world;
        icecore$world = null;
        if (world == null) return;
        long real = world.getLevelProperties().getTimeOfDay();
        long shown = IcecoreTime.time(real);
        if (shown == real) return;
        icecore$world = world;
        icecore$real = real;
        world.getLevelProperties().setDayTime(shown);
    }

    @Inject(method = "render(FJ)V", at = @At("RETURN"))
    private void icecore$timeEnd(float tickDelta, long limitTime, CallbackInfo callback) {
        if (icecore$world != null) icecore$world.getLevelProperties().setDayTime(icecore$real);
        icecore$world = null;
    }
}
