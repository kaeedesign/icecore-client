package dev.icecore.client;

import dev.icecore.client.mods.IcecoreWorldMap;
import net.minecraft.client.gui.GuiScreen;
import org.lwjgl.input.Mouse;

import java.io.IOException;

/** The map over the whole screen. */
public final class IcecoreMapScreen extends GuiScreen {
    @Override
    public void drawScreen(int mouseX, int mouseY, float partialTicks) {
        IcecoreWorldMap.draw(IcecoreCanvas.INSTANCE, width, height, mouseX, mouseY);
    }

    @Override
    protected void mouseClicked(int mouseX, int mouseY, int button) {
        IcecoreWorldMap.click(IcecoreCanvas.INSTANCE, mouseX, mouseY, button);
    }

    @Override
    public void handleMouseInput() throws IOException {
        super.handleMouseInput();
        int wheel = Mouse.getEventDWheel();
        if (wheel == 0) return;
        IcecoreWorldMap.scroll(Mouse.getEventX() * (double) width / mc.displayWidth, height - Mouse.getEventY() * (double) height / mc.displayHeight - 1.0, wheel);
    }

    @Override
    public void onGuiClosed() {
        IcecoreWorldMap.closed();
    }

    @Override
    public boolean doesGuiPauseGame() {
        return false;
    }
}
