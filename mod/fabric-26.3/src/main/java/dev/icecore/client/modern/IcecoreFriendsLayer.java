package dev.icecore.client.modern;

import dev.icecore.client.ui.IcecoreFriendsOverlay;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.Minecraft;

/** Draws the launcher's friends tab and panel over the pause menu (see PauseScreenMixin). */
public final class IcecoreFriendsLayer {
    private static IcecoreSurface surface;

    public static void draw(GuiGraphicsExtractor graphics, int width, int height, int mouseX, int mouseY) {
        IcecoreFriendsOverlay overlay = IcecoreFriendsOverlay.INSTANCE;
        float guiScale = (float) Minecraft.getInstance().getWindow().getGuiScale();
        IcecoreFriendsOverlay.guiScale = guiScale;
        float[] area = overlay.area(width, height);
        float left = (float) Math.floor(area[0] * guiScale) / guiScale;
        if (surface == null) surface = new IcecoreSurface("friends", false);
        // Painted every frame while something moves; otherwise only when the mouse moves over it.
        String key = mouseX >= left ? mouseX + "," + mouseY : "";
        surface.update(left, 0.0F, width - left, height, guiScale, overlay.busy() ? 16L : 500L, key, () -> overlay.paint(width, height, mouseX, mouseY));
        surface.draw(graphics, left, 0.0F, surface.width / guiScale, surface.height / guiScale, 1.0F);
        // Letters only arrive while text input is on (the game uses SDL): on while a field has the keyboard.
        boolean typing = overlay.typing();
        if (typing != textInput) {
            textInput = typing;
            if (typing) Minecraft.getInstance().textInputManager().startTextInput(IcecoreFriendsLayer.class);
            else Minecraft.getInstance().textInputManager().stopTextInput(IcecoreFriendsLayer.class);
        }
    }

    private static boolean textInput;

    /** SDL key codes to the ones the overlay knows (Escape 256, Enter 257, Backspace 259). */
    public static int key(int code) {
        if (code == com.mojang.blaze3d.platform.InputConstants.KEY_ESCAPE) return 256;
        if (code == com.mojang.blaze3d.platform.InputConstants.KEY_RETURN || code == com.mojang.blaze3d.platform.InputConstants.KEY_NUMPADENTER) return 257;
        if (code == com.mojang.blaze3d.platform.InputConstants.KEY_BACKSPACE) return 259;
        if (code == com.mojang.blaze3d.platform.InputConstants.KEY_A) return 65;
        if (code == com.mojang.blaze3d.platform.InputConstants.KEY_C) return 67;
        if (code == com.mojang.blaze3d.platform.InputConstants.KEY_V) return 86;
        if (code == com.mojang.blaze3d.platform.InputConstants.KEY_X) return 88;
        if (code == com.mojang.blaze3d.platform.InputConstants.KEY_Y) return 89;
        if (code == com.mojang.blaze3d.platform.InputConstants.KEY_Z) return 90;
        return code == 256 || code == 257 || code == 259 || code == 335 || code >= 65 && code <= 90 ? -1 : code;
    }

    /** SDL mouse buttons to the usual numbers: left 0, right 1. */
    public static int button(int code) {
        if (code == com.mojang.blaze3d.platform.InputConstants.MOUSE_BUTTON_LEFT) return 0;
        if (code == com.mojang.blaze3d.platform.InputConstants.MOUSE_BUTTON_RIGHT) return 1;
        return 2;
    }

    /** The island on the main menu (see TitleScreenMixin). */
    public static void island(GuiGraphicsExtractor graphics, int width, int height) {
        float guiScale = (float) Minecraft.getInstance().getWindow().getGuiScale();
        IcecoreHudLayer.menuIsland(width, height, guiScale, (surface, x, y, w, h) -> surface.draw(graphics, x, y, w, h, surface.opacity));
    }

    private IcecoreFriendsLayer() {
    }
}
