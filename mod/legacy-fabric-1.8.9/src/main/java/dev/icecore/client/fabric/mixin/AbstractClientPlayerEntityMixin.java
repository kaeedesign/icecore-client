package dev.icecore.client.fabric.mixin;

import dev.icecore.client.fabric.IcecoreFabricSkinPreview;
import dev.icecore.client.fabric.IcecoreFabricSkins;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.network.AbstractClientPlayerEntity;
import net.minecraft.util.Identifier;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** Shows a skin applied from the in-game library on the local player without waiting for Mojang's skin cache. */
@Mixin(AbstractClientPlayerEntity.class)
public abstract class AbstractClientPlayerEntityMixin {
    // The mappings have these two names swapped: "getCapeId" is the skin and "getSkinId" is the cape.
    @Inject(method = "getCapeId", at = @At("HEAD"), cancellable = true)
    private void icecore$appliedSkin(CallbackInfoReturnable<Identifier> callback) {
        IcecoreFabricSkins.Skin preview = IcecoreFabricSkinPreview.skinOf(this);
        if (preview != null) {
            callback.setReturnValue(preview.texture());
            return;
        }
        IcecoreFabricSkins.Skin skin = IcecoreFabricSkins.applied();
        if (skin != null && (Object) this == MinecraftClient.getInstance().player) callback.setReturnValue(skin.texture());
    }

    @Inject(method = "getModel", at = @At("HEAD"), cancellable = true)
    private void icecore$appliedModel(CallbackInfoReturnable<String> callback) {
        IcecoreFabricSkins.Skin preview = IcecoreFabricSkinPreview.skinOf(this);
        if (preview != null) {
            callback.setReturnValue(preview.slim ? "slim" : "default");
            return;
        }
        IcecoreFabricSkins.Skin skin = IcecoreFabricSkins.applied();
        if (skin != null && (Object) this == MinecraftClient.getInstance().player) callback.setReturnValue(skin.slim ? "slim" : "default");
    }

    @Inject(method = "getSkinId()Lnet/minecraft/util/Identifier;", at = @At("HEAD"), cancellable = true)
    private void icecore$previewCape(CallbackInfoReturnable<Identifier> callback) {
        if (IcecoreFabricSkinPreview.skinOf(this) != null) callback.setReturnValue(null);
    }
}
