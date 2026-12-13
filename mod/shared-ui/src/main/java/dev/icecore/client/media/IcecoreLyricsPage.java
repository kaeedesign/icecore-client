package dev.icecore.client.media;

import dev.icecore.client.ui.IcecoreMenuLayout;
import dev.icecore.client.ui.IcecoreMenuTheme;
import dev.icecore.client.ui.IcecoreValueInput;

import static dev.icecore.client.ui.IcecoreMenuLayout.*;

/** "Lyrics & Music" page shown inside the config window on every loader. */
public final class IcecoreLyricsPage {
    private static final String[] LABELS = {"Show lyrics", "Placement", "Colour", "Animation", "Glow", "Font weight",
        "Text size", "Distance", "Height", "Context lines", "Sync offset", "Now playing widget", "Widget size"};
    private static final float ROWS_X = CONTENT_X;
    private static final float ROWS_W = 280.0F;
    private static final float ROWS_Y = 73.0F;
    private static final float ROW_H = 18.0F;
    private static final float ROW_STEP = 20.5F;
    private static final float PREVIEW_X = 440.0F;
    private static final float PREVIEW_W = CONTENT_RIGHT - PREVIEW_X;
    private static final float PREVIEW_Y = 73.0F;
    private static final float PREVIEW_H = 128.0F;
    private static final float WIDGET_Y = 209.0F;
    private static final float CONTROLS_Y = 296.0F;
    private final float[] rowHover = new float[LABELS.length];
    private final float[] presetHover = new float[IcecoreLyricsStyle.PRESETS.length];
    private final float[] controlHover = new float[3];

    private static String value(int row) {
        switch (row) {
            case 0: return IcecoreLyricsStyle.enabled ? "On" : "Off";
            case 1: return IcecoreLyricsStyle.PLACEMENTS[IcecoreLyricsStyle.placement];
            case 2: return IcecoreLyricsStyle.COLOR_MODES[IcecoreLyricsStyle.colorMode];
            case 3: return IcecoreLyricsStyle.ANIMATIONS[IcecoreLyricsStyle.animation];
            case 4: return IcecoreLyricsStyle.glow ? "On" : "Off";
            case 5: return IcecoreLyricsStyle.FONTS[IcecoreLyricsStyle.font];
            case 6: return Math.round(IcecoreLyricsStyle.scale * 100.0F) + "%";
            case 7: return String.format("%.1f blocks", IcecoreLyricsStyle.distance);
            case 8: return String.format("%+.2f", IcecoreLyricsStyle.height);
            case 9: return Integer.toString(IcecoreLyricsStyle.contextLines);
            case 10: return (IcecoreLyricsStyle.offsetMs > 0 ? "+" : "") + IcecoreLyricsStyle.offsetMs + " ms";
            case 12: return Math.round(IcecoreLyricsStyle.widgetScale * 100.0F) + "%";
            default: return IcecoreLyricsStyle.WIDGET[IcecoreLyricsStyle.widget];
        }
    }

    private static boolean numeric(int row) {
        return row >= 6 && row <= 8 || row == 10 || row == 12;
    }

    private static String editText(int row) {
        switch (row) {
            case 6: return Integer.toString(Math.round(IcecoreLyricsStyle.scale * 100.0F));
            case 7: return Float.toString(Math.round(IcecoreLyricsStyle.distance * 100.0F) / 100.0F);
            case 8: return Float.toString(Math.round(IcecoreLyricsStyle.height * 100.0F) / 100.0F);
            case 10: return Integer.toString(IcecoreLyricsStyle.offsetMs);
            default: return Integer.toString(Math.round(IcecoreLyricsStyle.widgetScale * 100.0F));
        }
    }

    private static void enter(int row, String text) {
        switch (row) {
            case 6: IcecoreLyricsStyle.scale = IcecoreValueInput.number(text, IcecoreLyricsStyle.scale * 100.0F, 50.0F, 250.0F) / 100.0F; break;
            case 7: IcecoreLyricsStyle.distance = IcecoreValueInput.number(text, IcecoreLyricsStyle.distance, 1.5F, 8.0F); break;
            case 8: IcecoreLyricsStyle.height = IcecoreValueInput.number(text, IcecoreLyricsStyle.height, -1.0F, 3.0F); break;
            case 10: IcecoreLyricsStyle.offsetMs = Math.round(IcecoreValueInput.number(text, IcecoreLyricsStyle.offsetMs, -5000.0F, 5000.0F)); break;
            default: IcecoreLyricsStyle.widgetScale = IcecoreValueInput.number(text, IcecoreLyricsStyle.widgetScale * 100.0F, 50.0F, 200.0F) / 100.0F; break;
        }
        IcecoreLyricsStyle.save();
    }

    private static void change(int row, int direction) {
        switch (row) {
            case 0: IcecoreLyricsStyle.enabled = !IcecoreLyricsStyle.enabled; break;
            case 1: IcecoreLyricsStyle.placement = cycle(IcecoreLyricsStyle.placement, IcecoreLyricsStyle.PLACEMENTS.length, direction); break;
            case 2: IcecoreLyricsStyle.colorMode = cycle(IcecoreLyricsStyle.colorMode, IcecoreLyricsStyle.COLOR_MODES.length, direction); break;
            case 3: IcecoreLyricsStyle.animation = cycle(IcecoreLyricsStyle.animation, IcecoreLyricsStyle.ANIMATIONS.length, direction); break;
            case 4: IcecoreLyricsStyle.glow = !IcecoreLyricsStyle.glow; break;
            case 5: IcecoreLyricsStyle.font = cycle(IcecoreLyricsStyle.font, IcecoreLyricsStyle.FONTS.length, direction); break;
            case 6: IcecoreLyricsStyle.scale = clamp(IcecoreLyricsStyle.scale + direction * 0.1F, 0.5F, 2.5F); break;
            case 7: IcecoreLyricsStyle.distance = clamp(IcecoreLyricsStyle.distance + direction * 0.2F, 1.5F, 8.0F); break;
            case 8: IcecoreLyricsStyle.height = clamp(IcecoreLyricsStyle.height + direction * 0.05F, -1.0F, 3.0F); break;
            case 9: IcecoreLyricsStyle.contextLines = cycle(IcecoreLyricsStyle.contextLines, 3, direction); break;
            case 10: IcecoreLyricsStyle.offsetMs = (int) clamp(IcecoreLyricsStyle.offsetMs + direction * 100, -5000, 5000); break;
            case 12: IcecoreLyricsStyle.widgetScale = Math.round(clamp(IcecoreLyricsStyle.widgetScale + direction * 0.1F, 0.5F, 2.0F) * 10.0F) / 10.0F; break;
            default: IcecoreLyricsStyle.widget = cycle(IcecoreLyricsStyle.widget, IcecoreLyricsStyle.WIDGET.length, direction); break;
        }
        IcecoreLyricsStyle.save();
    }

    public void draw(IcecoreMenuLayout layout, int mouseX, int mouseY, float step, int alpha) {
        float chipX = CONTENT_X;
        for (int index = 0; index < IcecoreLyricsStyle.PRESETS.length; index++) {
            String name = IcecoreLyricsStyle.PRESETS[index];
            float width = layout.chipWidth(name, I_NONE);
            presetHover[index] = IcecoreMenuLayout.approach(presetHover[index], layout.hit(mouseX, mouseY, chipX, CHIP_Y, width, CHIP_H), step);
            layout.chip(chipX, name, I_NONE, false, presetHover[index], 0, alpha);
            chipX += width + 5.0F;
        }
        layout.text("Presets", chipX + 4.0F, CHIP_Y + CHIP_H / 2.0F, 6.0F, IcecoreMenuTheme.FONT_MEDIUM, IcecoreMenuLayout.alpha(SECTION, alpha));

        for (int row = 0; row < LABELS.length; row++) {
            float top = ROWS_Y + row * ROW_STEP;
            rowHover[row] = IcecoreMenuLayout.approach(rowHover[row], layout.hit(mouseX, mouseY, ROWS_X, top, ROWS_W, ROW_H), step);
            float hover = rowHover[row];
            layout.glass(ROWS_X, top, ROWS_W, ROW_H, 7.0F, hover, 0, alpha);
            float centerY = top + ROW_H / 2.0F;
            layout.text(LABELS[row], ROWS_X + 9.0F, centerY, 7.0F, IcecoreMenuTheme.FONT_MEDIUM, IcecoreMenuLayout.alpha(TEXT, alpha));
            String value = IcecoreValueInput.show("lyrics" + row, value(row));
            boolean toggle = row == 0 || row == 4;
            if (toggle) {
                boolean on = row == 0 ? IcecoreLyricsStyle.enabled : IcecoreLyricsStyle.glow;
                float switchX = ROWS_X + ROWS_W - 30.0F;
                layout.toggle(switchX + 21.0F, centerY, on, alpha);
            } else {
                float valueWidth = layout.textWidth(value, 7.0F, IcecoreMenuTheme.FONT_SEMIBOLD);
                float valueX = ROWS_X + ROWS_W - 18.0F - valueWidth;
                layout.icon(I_BACK, valueX - 8.0F, centerY, 0.45F, IcecoreMenuLayout.alpha(IcecoreMenuLayout.mix(MUTED, ICE, hover), alpha));
                layout.text(value, valueX, centerY, 7.0F, IcecoreMenuTheme.FONT_SEMIBOLD, IcecoreMenuLayout.alpha(ICE, alpha));
                layout.icon(I_FORWARD, ROWS_X + ROWS_W - 9.0F, centerY, 0.45F, IcecoreMenuLayout.alpha(IcecoreMenuLayout.mix(MUTED, ICE, hover), alpha));
            }
        }

        layout.glass(PREVIEW_X, PREVIEW_Y, PREVIEW_W, PREVIEW_H, 11.0F, 0.0F, 0, alpha);
        layout.text("LIVE PREVIEW", PREVIEW_X + 9.0F, PREVIEW_Y + 10.0F, 5.5F, IcecoreMenuTheme.FONT_SEMIBOLD, IcecoreMenuLayout.alpha(SECTION, alpha));
        IcecoreLyricsRenderer.renderPreview(layout.x(PREVIEW_X + PREVIEW_W / 2.0F), layout.y(PREVIEW_Y + PREVIEW_H / 2.0F + 6.0F),
            layout.scale * 0.62F * IcecoreLyricsStyle.scale, layout.s(PREVIEW_W - 16.0F), alpha / 255.0F);
        if (!IcecoreMedia.lyricsMessage().isEmpty() && IcecoreMedia.connected()) {
            layout.centeredText(IcecoreMedia.lyricsMessage(), PREVIEW_X + PREVIEW_W / 2.0F, PREVIEW_Y + PREVIEW_H - 10.0F, 5.5F, IcecoreMenuTheme.FONT_REGULAR,
                IcecoreMenuLayout.alpha(MUTED, alpha));
        }

        float widgetScale = PREVIEW_W / IcecoreLyricsRenderer.WIDGET_W;
        if (IcecoreMedia.connected() && !IcecoreMedia.track().isEmpty()) {
            IcecoreLyricsRenderer.renderWidget(layout.x(PREVIEW_X), layout.y(WIDGET_Y), layout.scale * widgetScale, alpha / 255.0F);
        } else {
            float h = IcecoreLyricsRenderer.WIDGET_H * widgetScale;
            layout.glass(PREVIEW_X, WIDGET_Y, PREVIEW_W, h, 11.0F, 0.0F, 0, alpha);
            layout.icon(I_MUSIC, PREVIEW_X + 18.0F, WIDGET_Y + h / 2.0F, 1.2F, IcecoreMenuLayout.alpha(ICE, alpha));
            String hint = IcecoreMedia.available() ? IcecoreMedia.message() : "Launch from ICEMEDIA Launcher";
            layout.text(layout.trim(hint.isEmpty() ? "Play a song on your PC" : hint, PREVIEW_W - 44.0F, 7.0F, IcecoreMenuTheme.FONT_MEDIUM),
                PREVIEW_X + 34.0F, WIDGET_Y + h / 2.0F, 7.0F, IcecoreMenuTheme.FONT_MEDIUM, IcecoreMenuLayout.alpha(MUTED, alpha));
        }

        int[] icons = {I_BACK, IcecoreMedia.playing() ? -2 : -3, I_FORWARD};
        for (int index = 0; index < 3; index++) {
            float cx = PREVIEW_X + PREVIEW_W / 2.0F + (index - 1) * 30.0F;
            controlHover[index] = IcecoreMenuLayout.approach(controlHover[index], layout.hit(mouseX, mouseY, cx - 11.0F, CONTROLS_Y, 22.0F, 22.0F), step);
            float hover = controlHover[index];
            if (index == 1) {
                IcecoreMenuTheme.layeredGradientRect(layout.x(cx - 11.0F), layout.y(CONTROLS_Y), layout.x(cx + 11.0F), layout.y(CONTROLS_Y + 22.0F), layout.s(11.0F),
                    IcecoreMenuLayout.alpha(IcecoreMenuLayout.mix(ICE_LIGHT, 0xFFFFFFFF, hover), alpha), IcecoreMenuLayout.alpha(IcecoreMenuLayout.mix(ICE_DEEP, ICE_LIGHT, hover), alpha), true);
            } else {
                layout.glass(cx - 11.0F, CONTROLS_Y, 22.0F, 22.0F, 11.0F, hover, 0, alpha);
            }
            float cy = CONTROLS_Y + 11.0F;
            int color = IcecoreMenuLayout.alpha(index == 1 ? INK : TEXT, alpha);
            if (icons[index] == -2) {
                layout.rect(cx - 3.2F, cy - 4.0F, 2.2F, 8.0F, 1.0F, color);
                layout.rect(cx + 1.0F, cy - 4.0F, 2.2F, 8.0F, 1.0F, color);
            } else if (icons[index] == -3) {
                drawPlay(layout, cx + 0.8F, cy, color);
            } else {
                layout.icon(icons[index], cx, cy, 0.7F, color);
            }
        }
    }

    private static void drawPlay(IcecoreMenuLayout layout, float cx, float cy, int color) {
        for (int step = 0; step < 6; step++) {
            float x = cx - 3.0F + step * 1.2F;
            float half = 4.2F * (1.0F - step / 6.0F);
            IcecoreMenuTheme.segment(layout.x(x), layout.y(cy - half), layout.x(x), layout.y(cy + half), layout.s(1.3F), color);
        }
    }

    /** Returns true when the click was consumed by this page. */
    public boolean click(IcecoreMenuLayout layout, int mouseX, int mouseY) {
        float chipX = CONTENT_X;
        for (int index = 0; index < IcecoreLyricsStyle.PRESETS.length; index++) {
            float width = layout.chipWidth(IcecoreLyricsStyle.PRESETS[index], I_NONE);
            if (layout.hit(mouseX, mouseY, chipX, CHIP_Y, width, CHIP_H)) {
                IcecoreLyricsStyle.applyPreset(index);
                return true;
            }
            chipX += width + 5.0F;
        }
        for (int row = 0; row < LABELS.length; row++) {
            float top = ROWS_Y + row * ROW_STEP;
            if (!layout.hit(mouseX, mouseY, ROWS_X, top, ROWS_W, ROW_H)) continue;
            float valueWidth = layout.textWidth(value(row), 7.0F, IcecoreMenuTheme.FONT_SEMIBOLD);
            if (numeric(row) && layout.hit(mouseX, mouseY, ROWS_X + ROWS_W - 19.0F - valueWidth, top, valueWidth + 2.0F, ROW_H)) {
                final int typedRow = row;
                IcecoreValueInput.start("lyrics" + row, editText(row), text -> enter(typedRow, text));
                return true;
            }
            boolean right = numeric(row) ? layout.hit(mouseX, mouseY, ROWS_X + ROWS_W - 17.0F, top, 17.0F, ROW_H) : layout.hit(mouseX, mouseY, ROWS_X + ROWS_W * 0.55F, top, ROWS_W * 0.45F, ROW_H);
            change(row, right || row == 0 || row == 4 ? 1 : -1);
            return true;
        }
        String[] actions = {"previous", "toggle", "next"};
        for (int index = 0; index < 3; index++) {
            float cx = PREVIEW_X + PREVIEW_W / 2.0F + (index - 1) * 30.0F;
            if (layout.hit(mouseX, mouseY, cx - 11.0F, CONTROLS_Y, 22.0F, 22.0F)) {
                IcecoreMedia.command(actions[index]);
                return true;
            }
        }
        return false;
    }

    private static int cycle(int value, int count, int direction) {
        return ((value + direction) % count + count) % count;
    }

    private static float clamp(float value, float minimum, float maximum) {
        return Math.max(minimum, Math.min(maximum, value));
    }
}
