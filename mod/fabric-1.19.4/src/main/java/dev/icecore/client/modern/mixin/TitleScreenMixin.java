package dev.icecore.client.modern.mixin;

import com.mojang.blaze3d.vertex.PoseStack;
import dev.icecore.client.modern.IcecoreFriendsLayer;
import dev.icecore.client.modern.GuiGraphics;
import dev.icecore.client.ui.IcecoreFriendsOverlay;
import net.minecraft.client.gui.screens.TitleScreen;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** The main menu, like under Escape: the friends tab at the right edge, and the island at the top when it has something to say. */
@Mixin(TitleScreen.class)
public abstract class TitleScreenMixin extends Screen {
    protected TitleScreenMixin(Component title) {
        super(title);
    }

    @Inject(method = "init", at = @At("TAIL"))
    private void icecore$friendsOpened(CallbackInfo callback) {
        IcecoreFriendsOverlay.INSTANCE.opened();
    }

    @Inject(method = "render", at = @At("TAIL"))
    private void icecore$drawFriends(PoseStack pose, int mouseX, int mouseY, float delta, CallbackInfo callback) {
        IcecoreFriendsLayer.island(new GuiGraphics(pose), width, height);
        IcecoreFriendsLayer.draw(new GuiGraphics(pose), width, height, mouseX, mouseY);
    }

    @Inject(method = "mouseClicked", at = @At("HEAD"), cancellable = true)
    private void icecore$clickFriends(double mouseX, double mouseY, int button, CallbackInfoReturnable<Boolean> callback) {
        if (IcecoreFriendsOverlay.INSTANCE.click(mouseX, mouseY, button)) callback.setReturnValue(true);
    }

    @Override
    public boolean keyPressed(int key, int scanCode, int modifiers) {
        return IcecoreFriendsOverlay.INSTANCE.key(key, (modifiers & 10) != 0) || super.keyPressed(key, scanCode, modifiers);
    }

    @Override
    public boolean charTyped(char character, int modifiers) {
        return IcecoreFriendsOverlay.INSTANCE.typed(character) || super.charTyped(character, modifiers);
    }

    @Override
    public boolean mouseScrolled(double mouseX, double mouseY, double scrollY) {
        return IcecoreFriendsOverlay.INSTANCE.scroll(mouseX, mouseY, scrollY) || super.mouseScrolled(mouseX, mouseY, scrollY);
    }
}
