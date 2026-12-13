package dev.icecore.client;

import dev.icecore.client.mods.IcecoreHud;
import net.minecraft.client.gui.GuiScreen;
import org.lwjgl.input.Mouse;

import java.io.IOException;

/** Drag the built-in mods anywhere and scroll over one to resize it. */
public final class IcecoreHudEditorScreen extends GuiScreen {
    private final GuiScreen parent;

    public IcecoreHudEditorScreen(GuiScreen parent) {
        this.parent = parent;
    }

    @Override
    public void drawScreen(int mouseX, int mouseY, float partialTicks) {
        drawDefaultBackground();
        IcecoreHud.renderEditor(IcecoreCanvas.INSTANCE, width, height, mouseX, mouseY);
        drawCenteredString(fontRendererObj, "Drag mods anywhere. Scroll over one to resize it, X removes it. Esc to go back.", width / 2, height / 2 - 4, 0xFFEDF6FF);
        super.drawScreen(mouseX, mouseY, partialTicks);
    }

    @Override
    protected void mouseClicked(int mouseX, int mouseY, int button) {
        if (button == 0) IcecoreHud.press(IcecoreCanvas.INSTANCE, mouseX, mouseY, width, height);
    }

    @Override
    protected void mouseReleased(int mouseX, int mouseY, int button) {
        IcecoreHud.release();
    }

    @Override
    public void handleMouseInput() throws IOException {
        super.handleMouseInput();
        int wheel = Mouse.getEventDWheel();
        if (wheel == 0) return;
        double mouseX = Mouse.getEventX() * (double) width / mc.displayWidth;
        double mouseY = height - Mouse.getEventY() * (double) height / mc.displayHeight - 1.0;
        IcecoreHud.scroll(IcecoreCanvas.INSTANCE, mouseX, mouseY, width, height, wheel);
    }

    @Override
    protected void keyTyped(char typedChar, int keyCode) {
        if (keyCode == 1) mc.displayGuiScreen(parent);
    }

    @Override
    public void onGuiClosed() {
        IcecoreHud.release();
    }

    @Override
    public boolean doesGuiPauseGame() {
        return false;
    }
}
