package dev.icecore.client.modern;

import com.mojang.blaze3d.platform.InputConstants;
import dev.icecore.client.mods.IcecoreWorldMap;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.input.MouseButtonEvent;
import net.minecraft.network.chat.Component;

/** The map over the whole screen. */
public final class IcecoreMapScreen extends Screen {
    private GuiGraphicsExtractor graphics;

    public IcecoreMapScreen() {
        super(Component.literal("ICECORE map"));
    }

    @Override
    public boolean isPauseScreen() {
        return false;
    }

    @Override
    public void removed() {
        IcecoreWorldMap.closed();
    }

    @Override
    public void extractRenderState(GuiGraphicsExtractor graphics, int mouseX, int mouseY, float delta) {
        this.graphics = graphics;
        IcecoreWorldMap.draw(IcecoreCanvas.of(graphics), width, height, mouseX, mouseY);
    }

    @Override
    public boolean mouseClicked(MouseButtonEvent event, boolean doubleClick) {
        int button = event.button() == InputConstants.MOUSE_BUTTON_LEFT ? 0 : event.button() == InputConstants.MOUSE_BUTTON_RIGHT ? 1 : 2;
        if (graphics != null) IcecoreWorldMap.click(IcecoreCanvas.of(graphics), (int) event.x(), (int) event.y(), button);
        return true;
    }

    @Override
    public boolean mouseScrolled(double mouseX, double mouseY, double scrollX, double scrollY) {
        IcecoreWorldMap.scroll(mouseX, mouseY, scrollY);
        return true;
    }
}
