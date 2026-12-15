package dev.icecore.client.modern.mixin;

import com.mojang.blaze3d.vertex.PoseStack;
import dev.icecore.client.modern.IcecoreFriendsLayer;
import dev.icecore.client.modern.GuiGraphics;
import dev.icecore.client.ui.IcecoreFriendsOverlay;
import net.minecraft.client.gui.screens.PauseScreen;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Friends under Escape, like in the launcher: a tab at the right edge that opens the friends panel and chats. */
@Mixin(PauseScreen.class)
public abstract class PauseScreenMixin extends Screen {
    protected PauseScreenMixin(Component title) {
        super(title);
    }

    @Inject(method = "init", at = @At("TAIL"))
    private void icecore$friendsOpened(CallbackInfo callback) {
        IcecoreFriendsOverlay.INSTANCE.opened();
    }

    @Inject(method = "render", at = @At("TAIL"))
    private void icecore$drawFriends(PoseStack pose, int mouseX, int mouseY, float delta, CallbackInfo callback) {
        IcecoreFriendsLayer.draw(new GuiGraphics(pose), width, height, mouseX, mouseY);
    }

    @Override
    public boolean mouseClicked(double mouseX, double mouseY, int button) {
        return IcecoreFriendsOverlay.INSTANCE.click(mouseX, mouseY, button) || super.mouseClicked(mouseX, mouseY, button);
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
