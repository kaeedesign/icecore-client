package dev.icecore.client.modern.mixin;

import dev.icecore.client.modern.IcecoreSkins;
import net.minecraft.client.Minecraft;
import net.minecraft.client.player.AbstractClientPlayer;
import net.minecraft.client.resources.PlayerSkin;
import net.minecraft.resources.ResourceLocation;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** Shows a skin applied from the in-game library on the local player right away, without waiting for Mojang's skin cache. */
@Mixin(AbstractClientPlayer.class)
public abstract class AbstractClientPlayerMixin {
    @Inject(method = "getSkin()Lnet/minecraft/client/resources/PlayerSkin;", at = @At("RETURN"), cancellable = true)
    private void icecore$appliedSkin(CallbackInfoReturnable<PlayerSkin> callback) {
        IcecoreSkins.Skin skin = IcecoreSkins.applied();
        if (skin == null || (Object) this != Minecraft.getInstance().player) return;
        ResourceLocation texture = skin.loadedTexture();
        PlayerSkin original = callback.getReturnValue();
        if (texture == null || original == null) return;
        callback.setReturnValue(new PlayerSkin(texture, original.textureUrl(), original.capeTexture(), original.elytraTexture(),
            skin.slim ? PlayerSkin.Model.SLIM : PlayerSkin.Model.WIDE, original.secure()));
    }
}
