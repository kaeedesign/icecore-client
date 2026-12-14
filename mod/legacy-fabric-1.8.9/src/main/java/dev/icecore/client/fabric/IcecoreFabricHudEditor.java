package dev.icecore.client.fabric;

import dev.icecore.client.media.IcecoreLyricsRenderer;
import dev.icecore.client.media.IcecoreLyricsStyle;
import dev.icecore.client.mods.IcecoreHud;
import dev.icecore.client.ui.IcecoreMenuTheme;
import net.minecraft.client.gui.screen.Screen;
import org.lwjgl.input.Mouse;

public final class IcecoreFabricHudEditor extends Screen {
    private final Screen parent;
    private boolean dragging;
    private float dragOffsetX;
    private float dragOffsetY;

    public IcecoreFabricHudEditor(Screen parent) {
        this.parent = parent;
    }

    @Override
    public void render(int mouseX, int mouseY, float delta) {
        renderBackground();
        IcecoreHud.renderEditor(IcecoreFabricCanvas.INSTANCE, width, height, mouseX, mouseY);
        if (!Mouse.isButtonDown(0)) IcecoreHud.release();
        float scale = IcecoreLyricsStyle.widgetScale;
        float widgetWidth = IcecoreLyricsRenderer.widgetWidth() * scale;
        float widgetHeight = IcecoreLyricsRenderer.widgetHeight() * scale;
        float[] position = IcecoreLyricsRenderer.widgetPosition(width, height);
        if (dragging && Mouse.isButtonDown(0)) {
            position = IcecoreHud.snap(mouseX - dragOffsetX, mouseY - dragOffsetY, widgetWidth, widgetHeight, width, height);
        } else if (dragging) {
            dragging = false;
            float[] at = IcecoreHud.snap(mouseX - dragOffsetX, mouseY - dragOffsetY, widgetWidth, widgetHeight, width, height);
            IcecoreLyricsStyle.place(at[0], at[1], widgetWidth, widgetHeight, width, height);
            IcecoreLyricsStyle.save();
            position = IcecoreLyricsRenderer.widgetPosition(width, height);
        }
        if (IcecoreLyricsStyle.widget != 0) IcecoreMenuTheme.roundedRect(position[0] - 2.0F, position[1] - 2.0F, position[0] + widgetWidth + 2.0F,
            position[1] + widgetHeight + 2.0F, 12.0F * scale, 0x3355C8EF);
        if (IcecoreLyricsStyle.widget != 0) {
            IcecoreLyricsRenderer.renderWidget(position[0], position[1], scale, 1.0F);
            if (!dragging) IcecoreHud.cross(IcecoreFabricCanvas.INSTANCE, mouseX, mouseY, position[0], position[1], widgetWidth, width);
        }
        IcecoreMenuTheme.drawCenteredStyled("Drag mods and the music card anywhere", width / 2.0F, height / 2.0F - 12.0F, 0xFFEDF6FF, 1.0F, 9.0F, IcecoreMenuTheme.FONT_SEMIBOLD);
        IcecoreMenuTheme.drawCenteredStyled("Scroll over something to resize it  \u00b7  X removes it  \u00b7  Esc to go back", width / 2.0F, height / 2.0F + 2.0F,
            0xFF92A7B9, 1.0F, 7.0F, IcecoreMenuTheme.FONT_MEDIUM);
        super.render(mouseX, mouseY, delta);
    }

    @Override
    public void handleMouse() {
        super.handleMouse();
        int wheel = Mouse.getEventDWheel();
        if (wheel == 0) return;
        double mouseX = Mouse.getEventX() * (double) width / client.width;
        double mouseY = height - Mouse.getEventY() * (double) height / client.height - 1.0;
        if (IcecoreHud.scroll(IcecoreFabricCanvas.INSTANCE, mouseX, mouseY, width, height, wheel)) return;
        float next = IcecoreLyricsStyle.widgetScale + (wheel > 0 ? 0.1F : -0.1F);
        IcecoreLyricsStyle.widgetScale = Math.round(Math.max(0.5F, Math.min(2.0F, next)) * 10.0F) / 10.0F;
        IcecoreLyricsStyle.save();
    }

    @Override
    protected void mouseClicked(int mouseX, int mouseY, int button) {
        if (button != 0 || IcecoreHud.press(IcecoreFabricCanvas.INSTANCE, mouseX, mouseY, width, height)) return;
        float scale = IcecoreLyricsStyle.widgetScale;
        float[] position = IcecoreLyricsRenderer.widgetPosition(width, height);
        if (IcecoreLyricsStyle.widget == 0) return;
        if (IcecoreHud.crossHit(mouseX, mouseY, position[0], position[1], IcecoreLyricsRenderer.widgetWidth() * scale, width)) {
            IcecoreLyricsStyle.widget = 0;
            IcecoreLyricsStyle.save();
            return;
        }
        if (mouseX >= position[0] && mouseX <= position[0] + IcecoreLyricsRenderer.widgetWidth() * scale
            && mouseY >= position[1] && mouseY <= position[1] + IcecoreLyricsRenderer.widgetHeight() * scale) {
            dragging = true;
            dragOffsetX = mouseX - position[0];
            dragOffsetY = mouseY - position[1];
        }
    }

    @Override
    protected void keyPressed(char typedChar, int keyCode) {
        if (keyCode == 1) {
            client.setScreen(parent);
            return;
        }
        super.keyPressed(typedChar, keyCode);
    }
}
