package dev.icecore.client.fabric.mixin;

import dev.icecore.client.fabric.IcecoreFabricScreen;
import dev.icecore.client.fabric.IcecoreFabricClient;
import dev.icecore.client.media.IcecoreMedia;
import dev.icecore.client.mods.IcecoreLegacyKeys;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.screen.Screen;
import org.lwjgl.input.Keyboard;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(MinecraftClient.class)
public abstract class MinecraftClientMixin {
    @Shadow public Screen currentScreen;
    private boolean icecore$menuKeyDown;

    /** Vanilla asks the graphics driver for errors several times per frame, which makes it wait each time. */
    @Inject(method = "setGlErrorMessage", at = @At("HEAD"), cancellable = true)
    private void icecore$skipErrorCheck(String stage, CallbackInfo callbackInfo) {
        callbackInfo.cancel();
    }

    @Inject(method = "tick", at = @At("TAIL"))
    private void icecore$openMenu(CallbackInfo callbackInfo) {
        IcecoreMedia.tick();
        dev.icecore.client.fabric.IcecoreFreelook.tick((MinecraftClient) (Object) this);
        boolean menuKeyDown = IcecoreLegacyKeys.down(IcecoreFabricClient.menuKeyCode());
        boolean controlDown = Keyboard.isKeyDown(Keyboard.KEY_LCONTROL) || Keyboard.isKeyDown(Keyboard.KEY_RCONTROL);
        // While a key is being bound (and until it's released) the press belongs to the binding, not the menu.
        if (IcecoreFabricScreen.capturingKey || currentScreen instanceof IcecoreFabricScreen && ((IcecoreFabricScreen) currentScreen).wantsText()) icecore$menuKeyDown = true;
        boolean menuShortcutDown = menuKeyDown && (IcecoreFabricClient.clientMenuEnabled || controlDown);
        if (menuShortcutDown && !icecore$menuKeyDown) {
            MinecraftClient client = (MinecraftClient) (Object) this;
            if (currentScreen instanceof IcecoreFabricScreen) {
                client.setScreen(null);
            } else if (currentScreen == null && client.world != null && client.player != null) {
                client.setScreen(new IcecoreFabricScreen());
                client.player.playSound(net.minecraft.sound.Sounds.UI_BUTTON_CLICK, 0.65F, 1.15F);
            }
        }
        icecore$menuKeyDown = menuShortcutDown || IcecoreFabricScreen.capturingKey || icecore$menuKeyDown && menuKeyDown;
    }
}