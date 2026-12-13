package dev.icecore.client.fabric;

import dev.icecore.client.mods.IcecoreWorldMap;
import net.minecraft.client.gui.screen.Screen;
import org.lwjgl.input.Mouse;

/** The map over the whole screen. */
public final class IcecoreFabricMapScreen extends Screen {
    @Override
    public void render(int mouseX, int mouseY, float delta) {
        IcecoreWorldMap.draw(IcecoreFabricCanvas.INSTANCE, width, height, mouseX, mouseY);
    }

    @Override
    protected void mouseClicked(int mouseX, int mouseY, int button) {
        IcecoreWorldMap.click(IcecoreFabricCanvas.INSTANCE, mouseX, mouseY, button);
    }

    @Override
    public void handleMouse() {
        super.handleMouse();
        int wheel = Mouse.getEventDWheel();
        if (wheel == 0) return;
        IcecoreWorldMap.scroll(Mouse.getEventX() * (double) width / client.width, height - Mouse.getEventY() * (double) height / client.height - 1.0, wheel);
    }

    @Override
    public void removed() {
        IcecoreWorldMap.closed();
    }

    @Override
    public boolean shouldPauseGame() {
        return false;
    }
}
