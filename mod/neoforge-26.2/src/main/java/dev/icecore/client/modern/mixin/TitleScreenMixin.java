package dev.icecore.client.modern.mixin;

import dev.icecore.client.modern.IcecoreFriendsLayer;
import dev.icecore.client.ui.IcecoreFriendsOverlay;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.screens.TitleScreen;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.input.CharacterEvent;
import net.minecraft.client.input.KeyEvent;
import net.minecraft.client.input.MouseButtonEvent;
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

    @Inject(method = "extractRenderState", at = @At("TAIL"))
    private void icecore$drawFriends(GuiGraphicsExtractor graphics, int mouseX, int mouseY, float delta, CallbackInfo callback) {
        IcecoreFriendsLayer.island(graphics, width, height);
        IcecoreFriendsLayer.draw(graphics, width, height, mouseX, mouseY);
    }

    @Inject(method = "mouseClicked", at = @At("HEAD"), cancellable = true)
    private void icecore$clickFriends(MouseButtonEvent event, boolean doubleClick, CallbackInfoReturnable<Boolean> callback) {
        if (IcecoreFriendsOverlay.INSTANCE.click(event.x(), event.y(), IcecoreFriendsLayer.button(event.button()))) callback.setReturnValue(true);
    }

    @Override
    public boolean keyPressed(KeyEvent event) {
        return IcecoreFriendsOverlay.INSTANCE.key(IcecoreFriendsLayer.key(event.key()), event.hasControlDownWithQuirk()) || super.keyPressed(event);
    }

    @Override
    public boolean charTyped(CharacterEvent event) {
        int point = event.codepoint();
        if (Character.isBmpCodePoint(point) && IcecoreFriendsOverlay.INSTANCE.typed((char) point)) return true;
        return super.charTyped(event);
    }

    @Override
    public boolean mouseScrolled(double mouseX, double mouseY, double scrollX, double scrollY) {
        return IcecoreFriendsOverlay.INSTANCE.scroll(mouseX, mouseY, scrollY) || super.mouseScrolled(mouseX, mouseY, scrollX, scrollY);
    }
}
