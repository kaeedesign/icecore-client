package dev.icecore.client.modern;

import com.mojang.blaze3d.platform.Lighting;
import com.mojang.blaze3d.vertex.PoseStack;
import com.mojang.blaze3d.vertex.VertexConsumer;
import com.mojang.math.Axis;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.PlayerFaceRenderer;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.model.PlayerModel;
import net.minecraft.client.model.geom.ModelLayers;
import net.minecraft.client.renderer.LightTexture;
import net.minecraft.client.renderer.texture.OverlayTexture;
import net.minecraft.client.resources.sounds.SimpleSoundInstance;
import net.minecraft.network.chat.Component;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.sounds.SoundEvents;

/** Hosts the shared {@link IcecoreMenu} on Minecraft 1.21.1: shows its picture and passes mouse and keyboard input on. */
public final class IcecoreScreen extends Screen implements IcecoreMenu.Host {
    /** True while a text field has focus, so typing with the menu key (e.g. Right Shift) doesn't close the menu. */
    public static boolean typing;
    private static IcecoreSurface surface;

    private final IcecoreMenu menu = new IcecoreMenu(this);
    private boolean skinsRequested;
    private PlayerModel<?> wideModel;
    private PlayerModel<?> slimModel;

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
            wideModel = new PlayerModel<>(minecraft.getEntityModels().bakeLayer(ModelLayers.PLAYER), false);
            slimModel = new PlayerModel<>(minecraft.getEntityModels().bakeLayer(ModelLayers.PLAYER_SLIM), true);
            // New models start as babies, which draws them half size and without the outer skin layer.
            wideModel.young = slimModel.young = false;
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
    public void renderBackground(GuiGraphics graphics, int mouseX, int mouseY, float delta) {
        if (minecraft.level == null) {
            super.renderBackground(graphics, mouseX, mouseY, delta);
            return;
        }
        renderBlurredBackground(delta);
        int tint = (int) (menu.openProgress() * 0x40);
        graphics.fillGradient(0, 0, width, height, tint << 24 | 0x07111D, tint + tint / 2 << 24 | 0x07111D);
    }

    @Override
    public void render(GuiGraphics graphics, int mouseX, int mouseY, float delta) {
        // In 1.21.1 Screen.render draws the background first, so it has to run before the menu.
        super.render(graphics, mouseX, mouseY, delta);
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
    }

    private void drawHead(GuiGraphics graphics) {
        if (minecraft.player == null) return;
        float[] head = menu.avatar();
        graphics.pose().pushPose();
        graphics.pose().translate(head[0], head[1], 0.0F);
        graphics.pose().scale(head[2] / 16.0F, head[2] / 16.0F, 1.0F);
        PlayerFaceRenderer.draw(graphics, minecraft.player.getSkin(), 0, 0, 16);
        graphics.pose().popPose();
    }

    private void drawModel(GuiGraphics graphics, IcecoreMenu.ModelSlot slot) {
        ResourceLocation texture = slot.skin.texture();
        if (texture == null) return;
        float scale = 0.97F * (slot.bottom - slot.top) / 2.125F;
        renderSkinModel(graphics, slot.skin.slim ? slimModel : wideModel, texture, scale, slot.spin, slot.left, slot.top, slot.right, slot.bottom);
    }

    /** Draws a spinning 3D player model like vanilla's PlayerSkinWidget (1.21.1 has no skin render state). */
    private static void renderSkinModel(GuiGraphics graphics, PlayerModel<?> model, ResourceLocation texture, float scale, float spin,
                                        int left, int top, int right, int bottom) {
        graphics.flush();
        graphics.enableScissor(left, top, right, bottom);
        PoseStack pose = graphics.pose();
        pose.pushPose();
        pose.translate((left + right) / 2.0F, bottom, 100.0F);
        pose.scale(scale, scale, scale);
        pose.translate(0.0F, -0.0625F, 0.0F);
        pose.rotateAround(Axis.XP.rotationDegrees(-5.0F), 0.0F, -1.0625F, 0.0F);
        pose.mulPose(Axis.YP.rotationDegrees(spin));
        Lighting.setupForEntityInInventory(Axis.XP.rotationDegrees(-5.0F));
        pose.pushPose();
        pose.scale(1.0F, 1.0F, -1.0F);
        pose.translate(0.0F, -1.5F, 0.0F);
        VertexConsumer consumer = graphics.bufferSource().getBuffer(model.renderType(texture));
        model.renderToBuffer(pose, consumer, LightTexture.FULL_BRIGHT, OverlayTexture.NO_OVERLAY, 1.0F, 1.0F, 1.0F, 1.0F);
        pose.popPose();
        graphics.flush();
        Lighting.setupFor3DItems();
        pose.popPose();
        graphics.disableScissor();
    }

    private void syncTyping() {
        boolean wanted = menu.wantsText();
        typing = wanted;
    }

    @Override
    public boolean mouseClicked(double mouseX, double mouseY, int button) {
        if (menu.mouse(IcecoreKeys.button(button))) return true;
        if (button == 1) {
            menu.rightClick((int) mouseX, (int) mouseY);
            syncTyping();
            return true;
        }
        if (button != 0) return super.mouseClicked(mouseX, mouseY, button);
        menu.click((int) mouseX, (int) mouseY);
        syncTyping();
        return true;
    }

    @Override
    public boolean mouseScrolled(double mouseX, double mouseY, double scrollX, double scrollY) {
        return menu.scroll(scrollY);
    }

    @Override
    public boolean keyPressed(int key, int scanCode, int modifiers) {
        int code = key;
        boolean used = menu.key(code, code == 256, code == 257 || code == 335, code == 259);
        syncTyping();
        return used || super.keyPressed(key, scanCode, modifiers);
    }

    @Override
    public boolean charTyped(char character, int modifiers) {
        return menu.typed(character) || super.charTyped(character, modifiers);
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
        minecraft.setScreen(new IcecoreHudEditor(this));
    }
}
