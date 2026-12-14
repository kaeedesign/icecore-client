package dev.icecore.client.modern;

import com.mojang.blaze3d.platform.InputConstants;
import dev.icecore.client.media.IcecoreLyricsRenderer;
import dev.icecore.client.media.IcecoreLyricsStyle;
import dev.icecore.client.mods.IcecoreHud;
import dev.icecore.client.ui.IcecoreMenuTheme;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.input.MouseButtonEvent;
import net.minecraft.network.chat.Component;

/** Drag the now-playing widget to a corner and scroll to resize it. */
public final class IcecoreHudEditor extends Screen {
    private static IcecoreSurface hint;
    private final Screen parent;
    private GuiGraphicsExtractor canvasGraphics;
    private boolean dragging;
    private float dragOffsetX;
    private float dragOffsetY;

    public IcecoreHudEditor(Screen parent) {
        super(Component.literal("ICECORE HUD"));
        this.parent = parent;
    }

    @Override
    public boolean isPauseScreen() {
        return false;
    }

    @Override
    public void onClose() {
        minecraft.gui.setScreen(parent);
    }

    @Override
    public void extractRenderState(GuiGraphicsExtractor graphics, int mouseX, int mouseY, float delta) {
        super.extractRenderState(graphics, mouseX, mouseY, delta);
        canvasGraphics = graphics;
        IcecoreHud.renderEditor(IcecoreCanvas.of(graphics), width, height, mouseX, mouseY);
        float guiScale = (float) minecraft.getWindow().getGuiScale();
        float scale = IcecoreLyricsStyle.widgetScale;
        float[] position = dragging ? IcecoreHud.snap(mouseX - dragOffsetX, mouseY - dragOffsetY, IcecoreLyricsRenderer.widgetWidth() * scale, IcecoreLyricsRenderer.widgetHeight() * scale, width, height) : IcecoreLyricsRenderer.widgetPosition(width, height);
        if (IcecoreLyricsStyle.widget != 0) {
            IcecoreHudLayer.widget(position[0], position[1], guiScale, (surface, x, y, w, h) -> surface.draw(graphics, x, y, w, h, 1.0F));
            if (!dragging) IcecoreHud.cross(IcecoreCanvas.of(graphics), mouseX, mouseY, position[0], position[1], IcecoreLyricsRenderer.widgetWidth() * scale, width);
        }
        if (hint == null) hint = new IcecoreSurface("hud_hint", false);
        float left = width / 2.0F - 140.0F;
        float top = height / 2.0F - 16.0F;
        hint.update(-140.0F, -16.0F, 280.0F, 32.0F, guiScale, 1000L, Float.toString(scale), () -> {
            IcecoreMenuTheme.drawCenteredStyled("Drag mods and the music card anywhere", 0.0F, -12.0F, 0xFFEDF6FF, 1.0F, 9.0F, IcecoreMenuTheme.FONT_SEMIBOLD);
            IcecoreMenuTheme.drawCenteredStyled("Scroll over something to resize it  \u00b7  X removes it  \u00b7  Esc to go back", 0.0F, 2.0F, 0xFF92A7B9, 1.0F, 7.0F, IcecoreMenuTheme.FONT_MEDIUM);
        });
        hint.draw(graphics, left, top, hint.width / guiScale, hint.height / guiScale, 1.0F);
    }

    @Override
    public boolean mouseClicked(MouseButtonEvent event, boolean doubleClick) {
        if (event.button() != InputConstants.MOUSE_BUTTON_LEFT) return super.mouseClicked(event, doubleClick);
        if (canvasGraphics != null && IcecoreHud.press(IcecoreCanvas.of(canvasGraphics), event.x(), event.y(), width, height)) return true;
        float scale = IcecoreLyricsStyle.widgetScale;
        float[] position = IcecoreLyricsRenderer.widgetPosition(width, height);
        if (IcecoreLyricsStyle.widget == 0) return true;
        if (IcecoreHud.crossHit(event.x(), event.y(), position[0], position[1], IcecoreLyricsRenderer.widgetWidth() * scale, width)) {
            IcecoreLyricsStyle.widget = 0;
            IcecoreLyricsStyle.save();
            return true;
        }
        float x = (float) event.x() - position[0];
        float y = (float) event.y() - position[1];
        if (x >= 0.0F && x <= IcecoreLyricsRenderer.widgetWidth() * scale && y >= 0.0F && y <= IcecoreLyricsRenderer.widgetHeight() * scale) {
            dragging = true;
            dragOffsetX = x;
            dragOffsetY = y;
        }
        return true;
    }

    @Override
    public boolean mouseReleased(MouseButtonEvent event) {
        if (IcecoreHud.release()) return true;
        if (!dragging) return super.mouseReleased(event);
        dragging = false;
        float scale = IcecoreLyricsStyle.widgetScale;
        float[] at = IcecoreHud.snap((float) (event.x() - dragOffsetX), (float) (event.y() - dragOffsetY), IcecoreLyricsRenderer.widgetWidth() * scale, IcecoreLyricsRenderer.widgetHeight() * scale, width, height);
        IcecoreLyricsStyle.place(at[0], at[1], IcecoreLyricsRenderer.widgetWidth() * scale, IcecoreLyricsRenderer.widgetHeight() * scale, width, height);
        IcecoreLyricsStyle.save();
        return true;
    }

    @Override
    public boolean mouseScrolled(double mouseX, double mouseY, double scrollX, double scrollY) {
        if (scrollY == 0.0) return false;
        if (canvasGraphics != null && IcecoreHud.scroll(IcecoreCanvas.of(canvasGraphics), mouseX, mouseY, width, height, scrollY)) return true;
        float next = IcecoreLyricsStyle.widgetScale + (scrollY > 0 ? 0.1F : -0.1F);
        IcecoreLyricsStyle.widgetScale = Math.round(Math.max(0.5F, Math.min(2.0F, next)) * 10.0F) / 10.0F;
        IcecoreLyricsStyle.save();
        return true;
    }
}
