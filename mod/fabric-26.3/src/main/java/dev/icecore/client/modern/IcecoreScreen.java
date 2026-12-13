package dev.icecore.client.modern;

import com.mojang.blaze3d.platform.InputConstants;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.components.PlayerFaceExtractor;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.input.CharacterEvent;
import net.minecraft.client.input.KeyEvent;
import net.minecraft.client.input.MouseButtonEvent;
import net.minecraft.client.model.Model;
import net.minecraft.client.model.geom.ModelLayers;
import net.minecraft.client.renderer.rendertype.RenderTypes;
import net.minecraft.client.resources.sounds.SimpleSoundInstance;
import net.minecraft.network.chat.Component;
import net.minecraft.resources.Identifier;
import net.minecraft.sounds.SoundEvents;

/** Hosts the shared {@link IcecoreMenu} on Minecraft 26.3: shows its picture and passes mouse and keyboard input on. */
public final class IcecoreScreen extends Screen implements IcecoreMenu.Host {
    /** True while a text field has focus, so typing with the menu key (e.g. Right Shift) doesn't close the menu. */
    public static boolean typing;
    private static IcecoreSurface surface;

    private final IcecoreMenu menu = new IcecoreMenu(this);
    private boolean skinsRequested;
    private Model.Simple wideModel;
    private Model.Simple slimModel;

    public IcecoreScreen() {
        super(Component.literal("ICECORE"));
    }

    @Override
    protected void init() {
        menu.resize(width, height);
        if (!skinsRequested) {
            skinsRequested = true;
            IcecoreSkins.refresh();
        }
        if (wideModel == null) {
            wideModel = new Model.Simple(minecraft.getEntityModels().bakeLayer(ModelLayers.PLAYER), RenderTypes::entityTranslucent);
            slimModel = new Model.Simple(minecraft.getEntityModels().bakeLayer(ModelLayers.PLAYER_SLIM), RenderTypes::entityTranslucent);
        }
    }

    @Override
    public void removed() {
        menu.closed();
        syncTyping();
        super.removed();
    }

    @Override
    public boolean isPauseScreen() {
        return false;
    }

    @Override
    public void extractBackground(GuiGraphicsExtractor graphics, int mouseX, int mouseY, float delta) {
        if (minecraft.level == null) {
            super.extractBackground(graphics, mouseX, mouseY, delta);
            return;
        }
        extractBlurredBackground(graphics);
        int tint = (int) (menu.openProgress() * 0x40);
        graphics.fillGradient(0, 0, width, height, tint << 24 | 0x07111D, tint + tint / 2 << 24 | 0x07111D);
    }

    @Override
    public void extractRenderState(GuiGraphicsExtractor graphics, int mouseX, int mouseY, float delta) {
        float guiScale = (float) minecraft.getWindow().getGuiScale();
        float open = menu.openProgress();
        float[] bounds = menu.bounds();
        // Start on a whole screen pixel so the picture maps 1:1 and stays sharp.
        float left = (float) Math.floor(bounds[0] * guiScale) / guiScale;
        float top = (float) Math.floor(bounds[1] * guiScale) / guiScale;
        if (surface == null) surface = new IcecoreSurface("menu", false);
        surface.update(left, top, bounds[2] - left, bounds[3] - top, guiScale, 20L, "", () -> menu.draw(mouseX, mouseY));
        surface.draw(graphics, left, top, surface.width / guiScale, surface.height / guiScale, open);
        if (open > 0.6F) {
            drawHead(graphics);
            for (IcecoreMenu.ModelSlot slot : menu.models()) drawModel(graphics, slot);
        }
        super.extractRenderState(graphics, mouseX, mouseY, delta);
    }

    private void drawHead(GuiGraphicsExtractor graphics) {
        if (minecraft.player == null) return;
        float[] head = menu.avatar();
        graphics.pose().pushMatrix();
        graphics.pose().translate(head[0], head[1]);
        graphics.pose().scale(head[2] / 16.0F, head[2] / 16.0F);
        PlayerFaceExtractor.extractRenderState(graphics, minecraft.player.getSkin(), 0, 0, 16);
        graphics.pose().popMatrix();
    }

    private void drawModel(GuiGraphicsExtractor graphics, IcecoreMenu.ModelSlot slot) {
        Identifier texture = slot.skin.texture();
        if (texture == null) return;
        float scale = 0.97F * (slot.bottom - slot.top) / 2.125F;
        graphics.skin(slot.skin.slim ? slimModel : wideModel, texture, scale, -5.0F, slot.spin, -1.0625F,
            slot.left, slot.top, slot.right, slot.bottom);
    }

    private void syncTyping() {
        boolean wanted = menu.wantsText();
        // SDL only delivers typed characters while text input is started, so tell the game when a field gains or loses focus.
        if (wanted != typing) minecraft.onTextInputFocusChange(this, wanted);
        typing = wanted;
    }

    @Override
    public boolean mouseClicked(MouseButtonEvent event, boolean doubleClick) {
        if (menu.mouse(IcecoreKeys.button(event.button()))) return true;
        if (event.button() == InputConstants.MOUSE_BUTTON_RIGHT) {
            menu.rightClick((int) event.x(), (int) event.y());
            syncTyping();
            return true;
        }
        if (event.button() != InputConstants.MOUSE_BUTTON_LEFT) return super.mouseClicked(event, doubleClick);
        menu.click((int) event.x(), (int) event.y());
        syncTyping();
        return true;
    }

    @Override
    public boolean mouseScrolled(double mouseX, double mouseY, double scrollX, double scrollY) {
        return menu.scroll(scrollY);
    }

    @Override
    public boolean keyPressed(KeyEvent event) {
        int code = event.key();
        boolean used = menu.key(code, code == InputConstants.KEY_ESCAPE, code == InputConstants.KEY_RETURN || code == InputConstants.KEY_NUMPADENTER, code == InputConstants.KEY_BACKSPACE);
        syncTyping();
        return used || super.keyPressed(event);
    }

    @Override
    public boolean charTyped(CharacterEvent event) {
        return menu.typed(event.codepoint()) || super.charTyped(event);
    }

    @Override
    public String username() {
        return minecraft.getUser().getName();
    }

    @Override
    public String versionLabel() {
        return IcecoreVersion.LABEL;
    }

    @Override
    public void playClick() {
        minecraft.getSoundManager().play(SimpleSoundInstance.forUI(SoundEvents.UI_BUTTON_CLICK, 1.0F));
    }

    @Override
    public void close() {
        onClose();
    }

    @Override
    public void openHudEditor() {
        minecraft.gui.setScreen(new IcecoreHudEditor(this));
    }
}
