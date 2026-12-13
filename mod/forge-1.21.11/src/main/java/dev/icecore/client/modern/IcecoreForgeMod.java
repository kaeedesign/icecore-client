package dev.icecore.client.modern;

import net.minecraftforge.api.distmarker.Dist;
import net.minecraftforge.fml.common.Mod;
import net.minecraftforge.fml.javafmlmod.FMLJavaModLoadingContext;
import net.minecraftforge.fml.loading.FMLEnvironment;

/** Forge entry point of the built-in ICECORE client; everything else runs through the mixins. */
@Mod(IcecoreForgeMod.MOD_ID)
public final class IcecoreForgeMod {
    public static final String MOD_ID = "icecore_client";

    public IcecoreForgeMod(FMLJavaModLoadingContext context) {
        if (FMLEnvironment.dist == Dist.CLIENT) IcecoreModernClient.initialize();
    }
}
