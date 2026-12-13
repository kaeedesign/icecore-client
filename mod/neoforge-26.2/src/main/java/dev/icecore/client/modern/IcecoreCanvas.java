package dev.icecore.client.modern;

import dev.icecore.client.mods.IcecoreHud;
import dev.icecore.client.mods.IcecoreMap;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.Font;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.world.item.ItemStack;

/** Lets the built-in mods draw with the game's own batched text, rectangles and item icons. */
public final class IcecoreCanvas implements IcecoreHud.Canvas {
    private static final IcecoreCanvas INSTANCE = new IcecoreCanvas();
    private GuiGraphicsExtractor graphics;
    private Font font;

    public static IcecoreCanvas of(GuiGraphicsExtractor graphics) {
        INSTANCE.graphics = graphics;
        INSTANCE.font = Minecraft.getInstance().font;
        return INSTANCE;
    }

    @Override
    public void begin(float x, float y, float scale) {
        graphics.pose().pushMatrix();
        graphics.pose().translate(x, y);
        graphics.pose().scale(scale, scale);
    }

    @Override
    public void end() {
        graphics.pose().popMatrix();
    }

    @Override
    public void rect(int left, int top, int right, int bottom, int color) {
        graphics.fill(left, top, right, bottom, color);
    }

    @Override
    public void text(String text, int x, int y, int color, boolean shadow) {
        graphics.text(font, text, x, y, color, shadow);
    }

    @Override
    public int textWidth(String text) {
        return font.width(text);
    }

    @Override
    public void picture(IcecoreMap.Picture picture, float x, float y, float width, float height, float alpha) {
        if (!(picture.texture instanceof IcecoreSurface)) picture.texture = new IcecoreSurface("map_" + picture.name, picture.smooth);
        IcecoreSurface surface = (IcecoreSurface) picture.texture;
        if (picture.dirty) {
            picture.dirty = false;
            surface.pixels(picture.argb, picture.width, picture.height);
        }
        surface.draw(graphics, x, y, width, height, alpha);
    }

    @Override
    public boolean head(String player, int x, int y, int size) {
        net.minecraft.client.multiplayer.ClientPacketListener connection = Minecraft.getInstance().getConnection();
        net.minecraft.client.multiplayer.PlayerInfo info = connection == null ? null : connection.getPlayerInfo(player);
        if (info == null) return false;
        net.minecraft.client.gui.components.PlayerFaceExtractor.extractRenderState(graphics, info.getSkin(), x, y, size);
        return true;
    }

    @Override
    public void item(int slot, int x, int y) {
        ItemStack stack = IcecoreGame.STACKS[slot];
        if (stack == null || stack.isEmpty()) return;
        graphics.item(stack, x, y);
        graphics.itemDecorations(font, stack, x, y, "");
    }
}
