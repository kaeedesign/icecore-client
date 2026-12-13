package dev.icecore.client.modern;

import dev.icecore.client.mods.IcecoreWorldMap;
import com.mojang.blaze3d.vertex.PoseStack;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;

/** The map over the whole screen. */
public final class IcecoreMapScreen extends Screen {
    private GuiGraphics graphics;

    public IcecoreMapScreen() {
        super(new net.minecraft.network.chat.TextComponent("ICECORE map"));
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
    public void render(PoseStack pose, int mouseX, int mouseY, float delta) {
        GuiGraphics graphics = this.graphics = new GuiGraphics(pose);
        IcecoreWorldMap.draw(IcecoreCanvas.of(graphics), width, height, mouseX, mouseY);
    }

    @Override
    public boolean mouseClicked(double mouseX, double mouseY, int button) {
        if (graphics != null) IcecoreWorldMap.click(IcecoreCanvas.of(graphics), (int) mouseX, (int) mouseY, button);
        return true;
    }

    @Override
    public boolean mouseScrolled(double mouseX, double mouseY, double scrollY) {
        IcecoreWorldMap.scroll(mouseX, mouseY, scrollY);
        return true;
    }
}
