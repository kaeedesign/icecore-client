package dev.icecore.client.mods;

import dev.icecore.client.ui.IcecoreMenuLayout;
import dev.icecore.client.ui.IcecoreMenuTheme;
import dev.icecore.client.ui.IcecoreValueInput;

import java.awt.Color;
import java.util.ArrayList;
import java.util.List;
import java.util.function.IntConsumer;
import java.util.function.IntSupplier;

import static dev.icecore.client.ui.IcecoreMenuLayout.*;

/** One big palette for any colour. The new colour is used right away, Cancel brings the old one back. */
public final class IcecoreColorEditor {
    private static final float X = CONTENT_X, Y = 58.0F, W = 300.0F, H = 222.0F, HUE_Y = 290.0F, HUE_H = 16.0F;
    private static final float RIGHT = X + W + 20.0F, RIGHT_W = CONTENT_RIGHT - RIGHT;
    private static final float SWATCH_Y = 148.0F, SWATCH = RIGHT_W / 7.0F, RECENT_Y = 248.0F, BUTTON_Y = 297.0F;
    private static final List<Integer> RECENT = new ArrayList<Integer>();
    private static final String[] PARTS = {"R", "G", "B"};

    public final String title;
    private final IntSupplier get;
    private final IntConsumer set;
    private final Runnable done;
    private final int before;
    private final float[] hsb = new float[3];
    /** What is being dragged: 1 the field, 2 the hue. */
    private int dragged;

    public IcecoreColorEditor(String title, IntSupplier get, IntConsumer set, Runnable done) {
        this.title = title;
        this.get = get;
        this.set = set;
        this.done = done;
        before = get.getAsInt();
        read(before);
    }

    private void read(int color) {
        float hue = hsb[0];
        Color.RGBtoHSB(color >> 16 & 255, color >> 8 & 255, color & 255, hsb);
        // Grey has no hue of its own; keep the one that was chosen.
        if (hsb[1] == 0.0F || hsb[2] == 0.0F) hsb[0] = hue;
    }

    private void choose(int color) {
        set.accept(0xFF000000 | color);
        read(color);
    }

    private static float share(float value) {
        return Math.max(0.0F, Math.min(1.0F, value));
    }

    private void drag(IcecoreMenuLayout layout, int mouseX, int mouseY) {
        float x = share((mouseX - layout.x(X)) / layout.s(W));
        if (dragged == 1) {
            hsb[1] = x;
            hsb[2] = 1.0F - share((mouseY - layout.y(Y)) / layout.s(H));
        } else {
            hsb[0] = Math.min(0.9999F, x);
        }
        set.accept(0xFF000000 | Color.HSBtoRGB(hsb[0], hsb[1], hsb[2]));
    }

    public void draw(IcecoreMenuLayout layout, int mouseX, int mouseY, int alpha) {
        if (dragged != 0) {
            if (IcecoreHud.mouseDown(1)) drag(layout, mouseX, mouseY);
            else {
                dragged = 0;
                done.run();
            }
        }
        int color = 0xFF000000 | get.getAsInt();
        layout.rect(X - 1.5F, Y - 1.5F, W + 3.0F, H + 3.0F, 4.0F, alpha(OUTLINE_HOVER, alpha));
        fill(layout, X, Y, W, H, 0xFFFFFFFF, 0xFF000000 | Color.HSBtoRGB(hsb[0], 1.0F, 1.0F), false, alpha);
        fill(layout, X, Y, W, H, 0x00000000, 0xFF000000, true, alpha);
        float knobX = layout.x(X + hsb[1] * W), knobY = layout.y(Y + (1.0F - hsb[2]) * H);
        IcecoreMenuTheme.circle(knobX, knobY, layout.s(6.0F), alpha(BASE, alpha));
        IcecoreMenuTheme.circle(knobX, knobY, layout.s(5.0F), alpha(0xFFFFFFFF, alpha));
        IcecoreMenuTheme.circle(knobX, knobY, layout.s(3.6F), alpha(color, alpha));
        layout.rect(X - 1.5F, HUE_Y - 1.5F, W + 3.0F, HUE_H + 3.0F, 4.0F, alpha(OUTLINE_HOVER, alpha));
        for (int part = 0; part < 12; part++) {
            fill(layout, X + part * W / 12.0F, HUE_Y, W / 12.0F + (part < 11 ? 0.3F : 0.0F), HUE_H, 0xFF000000 | Color.HSBtoRGB(part / 12.0F, 1.0F, 1.0F), 0xFF000000 | Color.HSBtoRGB((part + 1) / 12.0F, 1.0F, 1.0F), false, alpha);
        }
        layout.rect(X + hsb[0] * W - 3.5F, HUE_Y - 3.0F, 7.0F, HUE_H + 6.0F, 3.0F, alpha(BASE, alpha));
        layout.rect(X + hsb[0] * W - 2.5F, HUE_Y - 2.0F, 5.0F, HUE_H + 4.0F, 2.5F, alpha(0xFFFFFFFF, alpha));

        layout.rect(RIGHT, Y, RIGHT_W / 2.0F, 34.0F, 6.0F, alpha(0xFF000000 | before, alpha));
        layout.rect(RIGHT + RIGHT_W / 2.0F, Y, RIGHT_W / 2.0F, 34.0F, 6.0F, alpha(color, alpha));
        layout.centeredText("Before", RIGHT + RIGHT_W / 4.0F, Y + 17.0F, 6.5F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(IcecoreWaypoints.ink(before), alpha));
        layout.centeredText("Now", RIGHT + RIGHT_W * 0.75F, Y + 17.0F, 6.5F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(IcecoreWaypoints.ink(color), alpha));
        for (int which = 0; which < 4; which++) {
            float x = fieldX(which);
            boolean over = layout.hit(mouseX, mouseY, x, Y + 42.0F, fieldW(which), 22.0F);
            layout.rect(x, Y + 42.0F, fieldW(which), 22.0F, 5.0F, alpha(IcecoreValueInput.editing(this.key(which)) ? ICE_DEEP : over ? OUTLINE_HOVER : OUTLINE, alpha));
            layout.rect(x + 0.7F, Y + 42.7F, fieldW(which) - 1.4F, 20.6F, 4.3F, alpha(FIELD, alpha));
            String value = which == 0 ? String.format("#%06X", color & 0xFFFFFF) : PARTS[which - 1] + " " + (color >> 24 - which * 8 & 255);
            layout.centeredText(IcecoreValueInput.show(key(which), value), x + fieldW(which) / 2.0F, Y + 53.0F, 7.0F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(TEXT, alpha));
        }
        layout.text("Ready colours", RIGHT, SWATCH_Y - 9.0F, 6.5F, IcecoreMenuTheme.FONT_MEDIUM, alpha(SECTION, alpha));
        for (int index = 0; index < IcecoreWaypointEditor.PALETTE.length; index++) swatch(layout, mouseX, mouseY, RIGHT + index % 7 * SWATCH, SWATCH_Y + index / 7 * 20.0F, IcecoreWaypointEditor.PALETTE[index], color, alpha);
        if (!RECENT.isEmpty()) layout.text("Your last colours", RIGHT, RECENT_Y - 9.0F, 6.5F, IcecoreMenuTheme.FONT_MEDIUM, alpha(SECTION, alpha));
        for (int index = 0; index < RECENT.size(); index++) swatch(layout, mouseX, mouseY, RIGHT + index * SWATCH, RECENT_Y, RECENT.get(index), color, alpha);
        IcecoreWaypointEditor.button(layout, mouseX, mouseY, "Done", RIGHT, BUTTON_Y, RIGHT_W / 2.0F - 3.0F, 22.0F, ICE_DEEP, INK, 7.5F, alpha);
        IcecoreWaypointEditor.button(layout, mouseX, mouseY, "Cancel", RIGHT + RIGHT_W / 2.0F + 3.0F, BUTTON_Y, RIGHT_W / 2.0F - 3.0F, 22.0F, 0, TEXT, 7.5F, alpha);
    }

    /** In the same order as everything else, so that the knobs stay on top. */
    private static void fill(IcecoreMenuLayout layout, float x, float y, float width, float height, int from, int to, boolean vertical, int alpha) {
        IcecoreMenuTheme.layeredGradientRect(layout.x(x), layout.y(y), layout.x(x + width), layout.y(y + height), 0.0F, alpha(from, alpha), alpha(to, alpha), vertical);
    }

    private static void swatch(IcecoreMenuLayout layout, int mouseX, int mouseY, float x, float y, int swatch, int color, int alpha) {
        boolean over = layout.hit(mouseX, mouseY, x, y, SWATCH - 3.0F, 17.0F);
        boolean same = (swatch & 0xFFFFFF) == (color & 0xFFFFFF);
        if (over || same) layout.rect(x - 1.2F, y - 1.2F, SWATCH - 0.6F, 19.4F, 5.2F, alpha(same ? 0xFFFFFFFF : OUTLINE_HOVER, alpha));
        layout.rect(x, y, SWATCH - 3.0F, 17.0F, 4.0F, alpha(swatch, alpha));
    }

    private static float fieldX(int which) {
        return which == 0 ? RIGHT : RIGHT + 72.0F + (which - 1) * (RIGHT_W - 72.0F) / 3.0F + 4.0F;
    }

    private static float fieldW(int which) {
        return which == 0 ? 72.0F : (RIGHT_W - 72.0F) / 3.0F - 4.0F;
    }

    private static String key(int which) {
        return "palette" + which;
    }

    /** True when the palette should close. */
    public boolean click(IcecoreMenuLayout layout, int mouseX, int mouseY) {
        if (layout.hit(mouseX, mouseY, X, Y, W, H)) dragged = 1;
        else if (layout.hit(mouseX, mouseY, X, HUE_Y - 3.0F, W, HUE_H + 6.0F)) dragged = 2;
        if (dragged != 0) {
            drag(layout, mouseX, mouseY);
            return false;
        }
        for (int which = 0; which < 4; which++) {
            if (!layout.hit(mouseX, mouseY, fieldX(which), Y + 42.0F, fieldW(which), 22.0F)) continue;
            final int part = which;
            int color = get.getAsInt();
            IcecoreValueInput.start(key(which), which == 0 ? String.format("%06X", color & 0xFFFFFF) : Integer.toString(color >> 24 - which * 8 & 255), text -> {
                int now = get.getAsInt();
                if (part == 0) choose(IcecoreValueInput.color(text, now));
                else {
                    int shift = 24 - part * 8;
                    choose(now & ~(255 << shift) | Math.round(IcecoreValueInput.number(text, now >> shift & 255, 0.0F, 255.0F)) << shift);
                }
                done.run();
            });
            return false;
        }
        for (int index = 0; index < IcecoreWaypointEditor.PALETTE.length; index++) {
            if (layout.hit(mouseX, mouseY, RIGHT + index % 7 * SWATCH, SWATCH_Y + index / 7 * 20.0F, SWATCH - 3.0F, 17.0F)) choose(IcecoreWaypointEditor.PALETTE[index]);
        }
        for (int index = 0; index < RECENT.size(); index++) {
            if (layout.hit(mouseX, mouseY, RIGHT + index * SWATCH, RECENT_Y, SWATCH - 3.0F, 17.0F)) {
                choose(RECENT.get(index));
                break;
            }
        }
        if (layout.hit(mouseX, mouseY, RIGHT, BUTTON_Y - 11.0F, RIGHT_W / 2.0F - 3.0F, 22.0F)) {
            close();
            return true;
        }
        if (layout.hit(mouseX, mouseY, RIGHT + RIGHT_W / 2.0F + 3.0F, BUTTON_Y - 11.0F, RIGHT_W / 2.0F - 3.0F, 22.0F)) {
            set.accept(0xFF000000 | before);
            done.run();
            return true;
        }
        done.run();
        return false;
    }

    public void close() {
        int color = 0xFF000000 | get.getAsInt();
        if (color != (0xFF000000 | before)) {
            RECENT.remove((Integer) color);
            RECENT.add(0, color);
            while (RECENT.size() > 7) RECENT.remove(RECENT.size() - 1);
        }
        done.run();
    }
}
