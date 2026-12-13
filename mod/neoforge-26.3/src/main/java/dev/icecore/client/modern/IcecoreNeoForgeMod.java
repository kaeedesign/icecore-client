package dev.icecore.client.modern;

import net.neoforged.api.distmarker.Dist;
import net.neoforged.fml.common.Mod;

/** NeoForge entry point of the built-in ICECORE client; everything else runs through the mixins. */
@Mod(value = IcecoreNeoForgeMod.MOD_ID, dist = Dist.CLIENT)
public final class IcecoreNeoForgeMod {
    public static final String MOD_ID = "icecore_client";

    public IcecoreNeoForgeMod() {
        IcecoreModernClient.initialize();
    }
}
