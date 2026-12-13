package dev.icecore.client.modern.mixin;

import com.mojang.blaze3d.platform.InputConstants;
import dev.icecore.client.modern.IcecoreBadge;
import dev.icecore.client.modern.IcecoreFreelook;
import dev.icecore.client.media.IcecoreMedia;
import dev.icecore.client.modern.IcecoreKeys;
import dev.icecore.client.modern.IcecoreMenu;
import dev.icecore.client.modern.IcecoreModernClient;
import dev.icecore.client.modern.IcecoreScreen;
import net.minecraft.client.Minecraft;
import net.minecraft.client.resources.sounds.SimpleSoundInstance;
import net.minecraft.sounds.SoundEvents;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Unique;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Polls the media bridge, follows the 360° view key and opens/closes the client menu with the menu key. */
@Mixin(Minecraft.class)
public abstract class MinecraftMixin {
    @Unique private boolean icecore$menuKeyDown;

    @Inject(method = "tick()V", at = @At("TAIL"))
    private void icecore$tick(CallbackInfo callback) {
        Minecraft client = (Minecraft) (Object) this;
        IcecoreMedia.tick();
        if (client.level != null) IcecoreBadge.tick();
        IcecoreFreelook.tick(client);
        boolean menuKeyDown = IcecoreKeys.down(IcecoreModernClient.menuKeyCode());
        boolean controlDown = InputConstants.isKeyDown(InputConstants.KEY_LCONTROL) || InputConstants.isKeyDown(InputConstants.KEY_RCONTROL);
        // While a key is being bound or a text field is focused (and until the key is released) the press isn't the menu shortcut.
        boolean busy = IcecoreMenu.capturingKey || IcecoreMenu.justBound() || IcecoreScreen.typing;
        boolean shortcutDown = menuKeyDown && (IcecoreModernClient.clientMenuEnabled || controlDown);
        if (shortcutDown && !icecore$menuKeyDown && !busy) {
            if (client.gui.screen() instanceof IcecoreScreen) {
                client.gui.setScreen(null);
            } else if (client.gui.screen() == null && client.level != null && client.player != null) {
                client.gui.setScreen(new IcecoreScreen());
                client.getSoundManager().play(SimpleSoundInstance.forUI(SoundEvents.UI_BUTTON_CLICK.value(), 1.15F, 0.65F));
            }
        }
        icecore$menuKeyDown = shortcutDown || busy && menuKeyDown || icecore$menuKeyDown && menuKeyDown;
    }
}