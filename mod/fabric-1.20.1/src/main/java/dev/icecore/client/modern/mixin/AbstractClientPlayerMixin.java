package dev.icecore.client.modern.mixin;

import dev.icecore.client.modern.IcecoreSkins;
import net.minecraft.client.Minecraft;
import net.minecraft.client.player.AbstractClientPlayer;
import net.minecraft.resources.ResourceLocation;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** Shows a skin applied from the in-game library on the local player right away, without waiting for Mojang's skin cache. */
@Mixin(AbstractClientPlayer.class)
public abstract class AbstractClientPlayerMixin {
    @Inject(method = "getSkinTextureLocation()Lnet/minecraft/resources/ResourceLocation;", at = @At("RETURN"), cancellable = true)
    private void icecore$appliedSkin(CallbackInfoReturnable<ResourceLocation> callback) {
        IcecoreSkins.Skin skin = IcecoreSkins.applied();
        if (skin == null || (Object) this != Minecraft.getInstance().player) return;
        ResourceLocation texture = skin.loadedTexture();
        if (texture != null) callback.setReturnValue(texture);
    }

    @Inject(method = "getModelName()Ljava/lang/String;", at = @At("RETURN"), cancellable = true)
    private void icecore$appliedModel(CallbackInfoReturnable<String> callback) {
        IcecoreSkins.Skin skin = IcecoreSkins.applied();
        if (skin != null && skin.loadedTexture() != null && (Object) this == Minecraft.getInstance().player) callback.setReturnValue(skin.slim ? "slim" : "default");
    }
}
