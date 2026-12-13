package dev.icecore.client.mods;

import dev.icecore.client.ui.IcecoreLook;
import dev.icecore.client.ui.IcecoreMenuLayout;
import dev.icecore.client.ui.IcecoreMenuTheme;
import dev.icecore.client.ui.IcecorePage;
import dev.icecore.client.ui.IcecoreSound;

import static dev.icecore.client.ui.IcecoreMenuLayout.*;

/** The launcher's themes for the menu, the player's own colours, and how much glow and glass there is. */
public final class IcecoreThemesPage extends IcecorePage {
    private static final float TOP = 46.0F, GAP = 9.0F, TILE_H = 60.0F, STEP = TILE_H + 8.0F;
    private static final int WIDE = 4;
    private static final float TILE_W = (WIDTH_ALL - GAP * (WIDE - 1)) / WIDE;
    private static final float PANEL_Y = TOP + 3 * STEP + 2.0F, PANEL_H = 94.0F;
    private static final float HALF = (WIDTH_ALL - GAP) / 2.0F, RIGHT_X = CONTENT_X + HALF + GAP;
    private static final float SWATCH_Y = PANEL_Y + 49.0F, SWATCH_R = 13.0F, SWATCH_STEP = HALF / 4.0F;
    private static final float TRACK_X = RIGHT_X + 62.0F, TRACK_W = HALF - 62.0F - 46.0F;
    private static final String[] PARTS = {"Main", "Left glow", "Right glow", "Window"};
    private static final String[] SLIDERS = {"Glow", "Glass", "Sounds"};
    private static final int[] LIMITS = {200, 100, 200};

    private final float[] tileHover = new float[IcecoreLook.NAMES.length + 1];
    private final float[] swatchHover = new float[PARTS.length];
    private IcecoreColorEditor editor;
    private int dragged = -1;
    /** What was in use before a colour was opened, to go back to when it is cancelled. */
    private int themeBefore, colorBefore, partOpen;

    @Override
    public String title() {
        return editor == null ? "Themes" : editor.title;
    }

    @Override
    public void opened() {
        super.opened();
        editor = null;
        dragged = -1;
        IcecoreLook.refresh();
    }

    @Override
    public boolean canGoBack() {
        return editor != null;
    }

    @Override
    public boolean back() {
        if (editor == null) return false;
        editor.close();
        editor = null;
        return true;
    }

    @Override
    public void finish() {
        super.finish();
        if (editor != null) editor.close();
        if (dragged >= 0) IcecoreLook.save();
        dragged = -1;
    }

    private static float tileX(int index) {
        return CONTENT_X + index % WIDE * (TILE_W + GAP);
    }

    private static float tileY(int index) {
        return TOP + index / WIDE * STEP;
    }

    private static float swatchX(int index) {
        return CONTENT_X + (index + 0.5F) * SWATCH_STEP;
    }

    private static float sliderY(int index) {
        return PANEL_Y + 35.0F + index * 21.0F;
    }

    @Override
    public void draw(IcecoreMenuLayout layout, int mouseX, int mouseY, float step, int alpha) {
        if (editor != null) {
            editor.draw(layout, mouseX, mouseY, alpha);
            return;
        }
        if (dragged >= 0) {
            if (IcecoreHud.mouseDown(1)) slide(layout, mouseX);
            else {
                // Lets the new loudness be heard.
                if (dragged == 2) IcecoreSound.click();
                dragged = -1;
                IcecoreLook.save();
            }
        }
        for (int index = 0; index < tileHover.length; index++) drawTile(layout, index, mouseX, mouseY, step, alpha);

        layout.glass(CONTENT_X, PANEL_Y, HALF, PANEL_H, 11.0F, 0.0F, 0, alpha);
        layout.text("Your own colours", CONTENT_X + 12.0F, PANEL_Y + 14.0F, 7.5F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(TEXT, alpha));
        if (!IcecoreLook.follows() && IcecoreLook.CUSTOM.equals(IcecoreLook.name())) {
            layout.text("In use", CONTENT_X + HALF - 12.0F - layout.textWidth("In use", 6.0F, IcecoreMenuTheme.FONT_SEMIBOLD), PANEL_Y + 14.0F, 6.0F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(ICE, alpha));
        }
        for (int index = 0; index < PARTS.length; index++) {
            float x = swatchX(index);
            float over = swatchHover[index] = approach(swatchHover[index], swatchHit(layout, mouseX, mouseY, index), step);
            float radius = SWATCH_R + over * 1.2F;
            IcecoreMenuTheme.circle(layout.x(x), layout.y(SWATCH_Y), layout.s(radius + 1.6F), alpha(mix(0x40FFFFFF, 0xE6FFFFFF, over), alpha));
            IcecoreMenuTheme.circle(layout.x(x), layout.y(SWATCH_Y), layout.s(radius), alpha(IcecoreLook.color(index), alpha));
            layout.centeredText(PARTS[index], x, PANEL_Y + 78.0F, 6.5F, IcecoreMenuTheme.FONT_MEDIUM, alpha(mix(MUTED, TEXT, over), alpha));
        }

        layout.glass(RIGHT_X, PANEL_Y, HALF, PANEL_H, 11.0F, 0.0F, 0, alpha);
        layout.text("Light, glass and sound", RIGHT_X + 12.0F, PANEL_Y + 14.0F, 7.5F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(TEXT, alpha));
        for (int index = 0; index < SLIDERS.length; index++) {
            float y = sliderY(index);
            int value = index == 0 ? IcecoreLook.glow() : index == 1 ? IcecoreLook.glass() : IcecoreLook.sound();
            float share = value / (float) LIMITS[index];
            layout.text(SLIDERS[index], RIGHT_X + 12.0F, y, 7.0F, IcecoreMenuTheme.FONT_MEDIUM, alpha(ICON, alpha));
            layout.rect(TRACK_X, y - 2.0F, TRACK_W, 4.0F, 2.0F, alpha(TRACK, alpha));
            if (share > 0.01F) layout.accent(TRACK_X, y - 2.0F, TRACK_W * share, 4.0F, 2.0F, 0.0F, alpha);
            IcecoreMenuTheme.circle(layout.x(TRACK_X + TRACK_W * share), layout.y(y), layout.s(dragged == index ? 5.8F : 5.0F), alpha(0xFFFFFFFF, alpha));
            String text = index == 2 && value == 0 ? "Off" : value + "%";
            layout.text(text, RIGHT_X + HALF - 12.0F - layout.textWidth(text, 6.5F, IcecoreMenuTheme.FONT_SEMIBOLD), y, 6.5F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(ICE, alpha));
        }
    }

    /** The theme's lights flowing into each other, with its name in the corner. */
    private void drawTile(IcecoreMenuLayout layout, int index, int mouseX, int mouseY, float step, int alpha) {
        float x = tileX(index), y = tileY(index);
        float over = tileHover[index] = approach(tileHover[index], layout.hit(mouseX, mouseY, x, y, TILE_W, TILE_H), step);
        if (over > 0.0F || alpha < 255) {
            paintTile(layout, index, over, alpha);
            return;
        }
        // At rest all of them together cost no more than twelve pictures.
        int[] colors = IcecoreLook.theme(index - 1);
        IcecoreMenuTheme.cached("theme" + index, java.util.Arrays.toString(colors) + chosen(index), layout.x(x - 5.0F), layout.y(y - 5.0F), layout.x(x + TILE_W + 5.0F), layout.y(y + TILE_H + 5.0F),
            () -> paintTile(layout, index, 0.0F, 255));
    }

    private static boolean chosen(int index) {
        return index == 0 ? IcecoreLook.follows() : !IcecoreLook.follows() && IcecoreLook.NAMES[index - 1].equals(IcecoreLook.name());
    }

    private static void paintTile(IcecoreMenuLayout layout, int index, float over, int alpha) {
        int[] colors = IcecoreLook.theme(index - 1);
        boolean chosen = chosen(index);
        float x = tileX(index), y = tileY(index);
        float grow = over * 1.5F;
        float left = layout.x(x - grow), top = layout.y(y - grow), right = layout.x(x + TILE_W + grow), bottom = layout.y(y + TILE_H + grow), radius = layout.s(12.0F);
        int accent = colors[IcecoreLook.ACCENT], from = colors[IcecoreLook.LEFT], to = colors[IcecoreLook.RIGHT];
        if (chosen) IcecoreMenuTheme.outline(left - layout.s(2.6F), top - layout.s(2.6F), right + layout.s(2.6F), bottom + layout.s(2.6F), radius + layout.s(2.6F), layout.s(1.4F), alpha(accent, alpha), alpha(accent, alpha));
        IcecoreMenuTheme.layeredGradientRect(left, top, right, bottom, radius, alpha(from, alpha), alpha(to, alpha), false);
        IcecoreMenuTheme.glow(left, top, right, bottom, radius, layout.x(x + TILE_W * 0.62F), layout.y(y - 4.0F), layout.s(TILE_W * (0.62F + 0.12F * over)), alpha(alpha(accent, 0xF0), alpha));
        IcecoreMenuTheme.glow(left, top, right, bottom, radius, layout.x(x + TILE_W * 0.08F), layout.y(y + TILE_H * 0.1F), layout.s(TILE_W * 0.5F), alpha(alpha(mix(from, 0xFFFFFFFF, 0.25F), 0xA0), alpha));
        // Darker towards the name, so it reads on every colour.
        IcecoreMenuTheme.layeredGradientRect(left, top, right, bottom, radius, alpha(see(colors[IcecoreLook.BACKGROUND], 0x00), alpha), alpha(see(colors[IcecoreLook.BACKGROUND], 0xB8), alpha), true);
        IcecoreMenuTheme.outline(left, top, right, bottom, radius, layout.s(0.8F), alpha(mix(0x70FFFFFF, 0xD0FFFFFF, over), alpha), alpha(mix(0x1CFFFFFF, 0x60FFFFFF, over), alpha));
        layout.text(index == 0 ? "Same as launcher" : IcecoreLook.NAMES[index - 1], x + 11.0F, y + TILE_H - 12.5F, 8.5F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(0xFFFFFFFF, alpha));
        if (chosen) layout.tick(x + TILE_W - 13.0F, y + 13.0F, 0xFFFFFFFF, alpha);
    }

    private static boolean swatchHit(IcecoreMenuLayout layout, int mouseX, int mouseY, int index) {
        return layout.hit(mouseX, mouseY, swatchX(index) - SWATCH_STEP / 2.0F + 4.0F, PANEL_Y + 28.0F, SWATCH_STEP - 8.0F, 58.0F);
    }

    private void slide(IcecoreMenuLayout layout, int mouseX) {
        float share = Math.max(0.0F, Math.min(1.0F, (mouseX - layout.x(TRACK_X)) / layout.s(TRACK_W)));
        int value = Math.round(share * LIMITS[dragged] / 5.0F) * 5;
        if (dragged == 0) IcecoreLook.glow(value);
        else if (dragged == 1) IcecoreLook.glass(value);
        else IcecoreLook.sound(value);
    }

    @Override
    public boolean click(IcecoreMenuLayout layout, int mouseX, int mouseY, boolean rightButton) {
        if (rightButton) return false;
        if (editor != null) {
            if (!editor.click(layout, mouseX, mouseY)) return false;
            editor = null;
            if (themeBefore >= -1 && IcecoreLook.color(partOpen) == colorBefore) IcecoreLook.choose(themeBefore);
            return true;
        }
        for (int index = 0; index < tileHover.length; index++) {
            if (!layout.hit(mouseX, mouseY, tileX(index), tileY(index), TILE_W, TILE_H)) continue;
            IcecoreLook.choose(index - 1);
            return true;
        }
        for (int index = 0; index < PARTS.length; index++) {
            if (!swatchHit(layout, mouseX, mouseY, index)) continue;
            final int part = partOpen = index;
            colorBefore = IcecoreLook.color(index);
            themeBefore = IcecoreLook.follows() ? -1 : java.util.Arrays.asList(IcecoreLook.NAMES).indexOf(IcecoreLook.name());
            if (themeBefore < 0 && !IcecoreLook.follows()) themeBefore = -2;
            editor = new IcecoreColorEditor(PARTS[index] + " colour", () -> IcecoreLook.color(part), value -> IcecoreLook.color(part, value), IcecoreLook::save);
            return true;
        }
        for (int index = 0; index < SLIDERS.length; index++) {
            if (!layout.hit(mouseX, mouseY, TRACK_X - 6.0F, sliderY(index) - 9.0F, TRACK_W + 12.0F, 18.5F)) continue;
            dragged = index;
            slide(layout, mouseX);
            return false;
        }
        return false;
    }

    @Override
    public boolean scroll(double amount) {
        return false;
    }

    @Override
    protected int rows() {
        return 0;
    }

    @Override
    protected void commit(String text) {
    }

    @Override
    protected boolean allowed(char character) {
        return false;
    }
}
