package dev.icecore.client.ui;

import static dev.icecore.client.ui.IcecoreMenuLayout.*;

/** "Hand position" page shown inside the config window on every loader. */
public final class IcecoreHandsPage {
    private static final String[] TITLES = {"Right hand", "Left hand"};
    private static final String[] LABELS = {"Side", "Height", "Distance", "Tilt", "Size"};
    private static final float COLUMN_W = 271.0F;
    private static final float COLUMN_STEP = 283.0F;
    private static final float TITLE_Y = 80.0F;
    private static final float ROWS_Y = 91.0F;
    private static final float ROW_H = 20.0F;
    private static final float ROW_STEP = 23.5F;
    private static final float BUTTON = 14.0F;
    private static final float MINUS_X = 62.0F;
    private static final float TRACK_X = 84.0F;
    private static final float TRACK_W = 96.0F;
    private static final float PLUS_X = 188.0F;
    private static final float PREVIEW_W = 271.0F;
    private static final float PREVIEW_H = 124.0F;
    private static final float PREVIEW_X = CONTENT_X;
    private static final float ITEMS_X = CONTENT_X + COLUMN_STEP;
    private static final float ITEMS_Y = 227.0F;
    private static final float ITEMS_STEP = 19.5F;
    private static final float PREVIEW_Y = 217.0F;
    private final float[] chipHover = new float[3];
    private final float[] rowHover = new float[16];

    private static String chip(int index) {
        return index == 0 ? IcecoreHands.enabled ? "On" : "Off" : index == 1 ? "Reset" : "Mirror right to left";
    }

    private static int chips() {
        return IcecoreHands.offHand ? 3 : 2;
    }

    private static int hands() {
        return IcecoreHands.offHand ? 2 : 1;
    }

    /** The right hand is on the right, like on screen. */
    private static float columnX(int hand) {
        return CONTENT_X + (hand == IcecoreHands.RIGHT && IcecoreHands.offHand ? COLUMN_STEP : 0.0F);
    }

    private static String value(int hand, int setting) {
        int value = IcecoreHands.get(hand, setting);
        if (setting == IcecoreHands.SIZE) return value + "%";
        if (value == 0) return "Default";
        String amount = Integer.toString(Math.abs(value));
        switch (setting) {
            case IcecoreHands.SIDE: return (value < 0 ? "Left " : "Right ") + amount;
            case IcecoreHands.HEIGHT: return (value < 0 ? "Down " : "Up ") + amount;
            case IcecoreHands.DISTANCE: return (value < 0 ? "Closer " : "Further ") + amount;
            default: return (value < 0 ? "Left " : "Right ") + amount + "\u00b0";
        }
    }

    public void draw(IcecoreMenuLayout layout, int mouseX, int mouseY, float step, int alpha) {
        float chipX = CONTENT_X;
        for (int index = 0; index < chips(); index++) {
            float width = layout.chipWidth(chip(index), I_NONE);
            chipHover[index] = approach(chipHover[index], layout.hit(mouseX, mouseY, chipX, CHIP_Y, width, CHIP_H), step);
            layout.chip(chipX, chip(index), I_NONE, index == 0 && IcecoreHands.enabled, chipHover[index], 0, alpha);
            chipX += width + 5.0F;
        }
        int rowAlpha = IcecoreHands.enabled ? alpha : alpha / 2;
        for (int hand = 0; hand < hands(); hand++) {
            float x = columnX(hand);
            layout.text(TITLES[hand], x + 2.0F, TITLE_Y, 8.0F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(TEXT, rowAlpha));
            for (int setting = 0; setting < IcecoreHands.COUNT; setting++) drawRow(layout, mouseX, mouseY, step, rowAlpha, hand, setting, x);
        }
        layout.text("Item size", ITEMS_X + 2.0F, 218.0F, 8.0F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(TEXT, rowAlpha));
        for (int kind = 0; kind < IcecoreHands.kinds(); kind++) {
            slider(layout, mouseX, mouseY, step, rowAlpha, 10 + kind, ITEMS_X, ITEMS_Y + kind * ITEMS_STEP, 17.5F, IcecoreHands.KINDS[kind],
                IcecoreHands.itemFraction(IcecoreHands.item(kind)), IcecoreHands.itemFraction(100), IcecoreHands.item(kind) + "%");
        }
        drawPreview(layout, rowAlpha);
    }

    private void drawRow(IcecoreMenuLayout layout, int mouseX, int mouseY, float step, int alpha, int hand, int setting, float x) {
        slider(layout, mouseX, mouseY, step, alpha, hand * IcecoreHands.COUNT + setting, x, ROWS_Y + setting * ROW_STEP, ROW_H, LABELS[setting], IcecoreHands.fraction(hand, setting), 0.5F, value(hand, setting));
    }

    private void slider(IcecoreMenuLayout layout, int mouseX, int mouseY, float step, int alpha, int index, float x, float top, float height, String label, float fraction, float normal, String text) {
        float centerY = top + height / 2.0F;
        float hover = rowHover[index] = approach(rowHover[index], layout.hit(mouseX, mouseY, x, top, COLUMN_W, height), step);
        layout.glass(x, top, COLUMN_W, height, 7.0F, hover, 0, alpha);
        layout.text(label, x + 9.0F, centerY, 7.0F, IcecoreMenuTheme.FONT_MEDIUM, alpha(TEXT, alpha));
        drawButton(layout, mouseX, mouseY, x + MINUS_X, centerY, false, alpha);
        drawButton(layout, mouseX, mouseY, x + PLUS_X, centerY, true, alpha);
        float trackX = x + TRACK_X;
        float knob = trackX + TRACK_W * fraction;
        float middle = trackX + TRACK_W * normal;
        layout.rect(trackX, centerY - 1.5F, TRACK_W, 3.0F, 1.5F, alpha(TRACK, alpha));
        if (Math.abs(knob - middle) > 0.5F) layout.rect(Math.min(knob, middle), centerY - 1.5F, Math.abs(knob - middle), 3.0F, 1.5F, alpha(ICE_DEEP, alpha));
        IcecoreMenuTheme.circle(layout.x(knob), layout.y(centerY), layout.s(4.0F), alpha(ICE_LIGHT, alpha));
        String value = IcecoreValueInput.show("hand" + index, text);
        float width = layout.textWidth(value, 6.5F, IcecoreMenuTheme.FONT_SEMIBOLD);
        layout.text(value, x + COLUMN_W - 9.0F - width, centerY, 6.5F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(ICE, alpha));
    }

    private static void drawButton(IcecoreMenuLayout layout, int mouseX, int mouseY, float x, float centerY, boolean plus, int alpha) {
        boolean hover = layout.hit(mouseX, mouseY, x, centerY - BUTTON / 2.0F, BUTTON, BUTTON);
        layout.rect(x, centerY - BUTTON / 2.0F, BUTTON, BUTTON, 4.0F, alpha(hover ? OUTLINE_HOVER : OUTLINE, alpha));
        int color = alpha(hover ? TEXT : ICE, alpha);
        layout.rect(x + 4.0F, centerY - 0.6F, BUTTON - 8.0F, 1.2F, 0.6F, color);
        if (plus) layout.rect(x + BUTTON / 2.0F - 0.6F, centerY - 3.0F, 1.2F, 6.0F, 0.6F, color);
    }

    /** A small sketch of the game screen; the real hand changes behind the menu at the same time. */
    private static void drawPreview(IcecoreMenuLayout layout, int alpha) {
        layout.glass(PREVIEW_X, PREVIEW_Y, PREVIEW_W, PREVIEW_H, 10.0F, 0.0F, 0, alpha);
        layout.text("PREVIEW", PREVIEW_X + 9.0F, PREVIEW_Y + 10.0F, 5.5F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(SECTION, alpha));
        float centerX = PREVIEW_X + PREVIEW_W / 2.0F;
        float centerY = PREVIEW_Y + PREVIEW_H / 2.0F;
        layout.rect(centerX - 4.0F, centerY - 0.5F, 8.0F, 1.0F, 0.0F, alpha(MUTED, alpha));
        layout.rect(centerX - 0.5F, centerY - 4.0F, 1.0F, 8.0F, 0.0F, alpha(MUTED, alpha));
        float unit = PREVIEW_H / 2.0F / 0.7F;
        for (int hand = 0; hand < hands(); hand++) {
            boolean on = IcecoreHands.enabled;
            float side = hand == IcecoreHands.RIGHT ? 1.0F : -1.0F;
            float distance = Math.max(0.3F, -IcecoreHands.PIVOT_Z - (on ? IcecoreHands.z(hand) : 0.0F));
            float x = centerX + (IcecoreHands.pivotX(hand) + (on ? IcecoreHands.x(hand) : 0.0F)) / distance * unit;
            float y = centerY - (IcecoreHands.PIVOT_Y + 0.12F + (on ? IcecoreHands.y(hand) : 0.0F)) / distance * unit;
            float size = (on ? IcecoreHands.size(hand) : 1.0F) / distance * unit;
            double angle = Math.toRadians(on ? -IcecoreHands.tilt(hand) : 0.0F);
            float cos = (float) Math.cos(angle);
            float sin = (float) Math.sin(angle);
            float lineX = side * 0.10F * size;
            float lineY = 0.16F * size;
            float dx = lineX * cos - lineY * sin;
            float dy = lineX * sin + lineY * cos;
            float half = 0.07F * size;
            IcecoreMenuTheme.segment(layout.x(insideX(x - dx, half)), layout.y(insideY(y - dy, half)), layout.x(insideX(x + dx, half)), layout.y(insideY(y + dy, half)),
                layout.s(half * 2.0F), alpha(hand == IcecoreHands.RIGHT ? ICE : ICE_DEEP, alpha));
        }
    }

    private static float insideX(float x, float margin) {
        return Math.max(PREVIEW_X + margin, Math.min(PREVIEW_X + PREVIEW_W - margin, x));
    }

    private static float insideY(float y, float margin) {
        return Math.max(PREVIEW_Y + margin, Math.min(PREVIEW_Y + PREVIEW_H - margin, y));
    }

    /** Returns true when the click was consumed by this page. */
    public boolean click(IcecoreMenuLayout layout, int mouseX, int mouseY) {
        float chipX = CONTENT_X;
        for (int index = 0; index < chips(); index++) {
            float width = layout.chipWidth(chip(index), I_NONE);
            if (layout.hit(mouseX, mouseY, chipX, CHIP_Y, width, CHIP_H)) {
                if (index == 0) {
                    IcecoreHands.enabled = !IcecoreHands.enabled;
                    IcecoreHands.save();
                } else if (index == 1) {
                    IcecoreHands.reset();
                } else {
                    IcecoreHands.mirror(IcecoreHands.RIGHT, IcecoreHands.LEFT);
                }
                return true;
            }
            chipX += width + 5.0F;
        }
        if (!IcecoreHands.enabled) return false;
        for (int hand = 0; hand < hands(); hand++) {
            float x = columnX(hand);
            for (int setting = 0; setting < IcecoreHands.COUNT; setting++) {
                float top = ROWS_Y + setting * ROW_STEP;
                int value = IcecoreHands.get(hand, setting);
                if (layout.hit(mouseX, mouseY, x + MINUS_X, top, BUTTON, ROW_H)) value -= 5;
                else if (layout.hit(mouseX, mouseY, x + PLUS_X, top, BUTTON, ROW_H)) value += 5;
                else if (layout.hit(mouseX, mouseY, x + TRACK_X - 4.0F, top, TRACK_W + 8.0F, ROW_H)) {
                    value = IcecoreHands.atFraction(setting, ((mouseX - layout.left) / layout.scale - x - TRACK_X) / TRACK_W);
                } else if (layout.hit(mouseX, mouseY, x + PLUS_X + BUTTON, top, COLUMN_W - PLUS_X - BUTTON, ROW_H)) {
                    final int typedHand = hand;
                    final int typedSetting = setting;
                    IcecoreValueInput.start("hand" + (hand * IcecoreHands.COUNT + setting), Integer.toString(value),
                        text -> IcecoreHands.set(typedHand, typedSetting, Math.round(IcecoreValueInput.number(text, IcecoreHands.get(typedHand, typedSetting), -1000.0F, 1000.0F))));
                    return true;
                } else continue;
                IcecoreHands.set(hand, setting, value);
                return true;
            }
        }
        for (int kind = 0; kind < IcecoreHands.kinds(); kind++) {
            float top = ITEMS_Y + kind * ITEMS_STEP;
            int value = IcecoreHands.item(kind);
            if (layout.hit(mouseX, mouseY, ITEMS_X + MINUS_X, top, BUTTON, 17.5F)) value -= 5;
            else if (layout.hit(mouseX, mouseY, ITEMS_X + PLUS_X, top, BUTTON, 17.5F)) value += 5;
            else if (layout.hit(mouseX, mouseY, ITEMS_X + TRACK_X - 4.0F, top, TRACK_W + 8.0F, 17.5F)) {
                value = IcecoreHands.itemAt(((mouseX - layout.left) / layout.scale - ITEMS_X - TRACK_X) / TRACK_W);
            } else if (layout.hit(mouseX, mouseY, ITEMS_X + PLUS_X + BUTTON, top, COLUMN_W - PLUS_X - BUTTON, 17.5F)) {
                final int typedKind = kind;
                IcecoreValueInput.start("hand" + (10 + kind), Integer.toString(value),
                    text -> IcecoreHands.item(typedKind, Math.round(IcecoreValueInput.number(text, IcecoreHands.item(typedKind), 0.0F, 1000.0F))));
                return true;
            } else continue;
            IcecoreHands.item(kind, value);
            return true;
        }
        return false;
    }
}
