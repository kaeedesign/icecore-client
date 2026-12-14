package dev.icecore.client.media;

import dev.icecore.client.mods.IcecoreColorEditor;
import dev.icecore.client.ui.IcecoreMenuLayout;
import dev.icecore.client.ui.IcecoreMenuTheme;
import dev.icecore.client.ui.IcecoreScroll;
import dev.icecore.client.ui.IcecoreValueInput;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import static dev.icecore.client.ui.IcecoreMenuLayout.*;

/** "Lyrics & Music" page shown inside the config window on every loader; its rows look like a mod's settings. */
public final class IcecoreLyricsPage {
    private static final int SECTION_ROW = 0, TOGGLE = 1, CHOICE = 2, NUMBER = 3, COLOR = 4;
    private static final float ROW_Y = 70.0F;
    private static final float ROW_H = 25.0F;
    private static final float ROW_STEP = 28.0F;
    private static final int ROWS = 9;
    private static final float PREVIEW_X = 476.0F;
    private static final float ROWS_RIGHT = PREVIEW_X - 14.0F;
    private static final float PREVIEW_W = CONTENT_RIGHT - PREVIEW_X;
    private static final float PREVIEW_Y = 70.0F;
    private static final float PREVIEW_H = 112.0F;
    private static final float WIDGET_Y = 190.0F;
    private static final float CONTROLS_Y = 300.0F;

    /** One row: a heading, a switch, a list to step through, a number to type or a colour. */
    private abstract static class Row {
        final String label;
        final int kind;

        Row(String label, int kind) {
            this.label = label;
            this.kind = kind;
        }

        boolean on() { return false; }
        String value() { return ""; }
        void step(int direction) {}
        String editText() { return value(); }
        void enter(String text) {}
        int color() { return 0; }
        void color(int color) {}
    }

    private static Row section(String label) {
        return new Row(label, SECTION_ROW) {};
    }

    private interface Flag {
        boolean get();
        void set(boolean value);
    }

    private static Row toggle(String label, final Flag flag) {
        return new Row(label, TOGGLE) {
            @Override boolean on() { return flag.get(); }
            @Override void step(int direction) { flag.set(!flag.get()); }
        };
    }

    private interface Index {
        int get();
        void set(int value);
    }

    private static Row choice(String label, final String[] names, final Index index) {
        return new Row(label, CHOICE) {
            @Override String value() { return names[Math.max(0, Math.min(names.length - 1, index.get()))]; }
            @Override void step(int direction) { index.set(Math.floorMod(index.get() + direction, names.length)); }
        };
    }

    private interface Amount {
        float get();
        void set(float value);
    }

    /** A number kept as {@code amount}, shown times {@code factor} with a unit; typing takes the shown number. */
    private static Row number(String label, final Amount amount, final float minimum, final float maximum, final float step, final float factor, final String unit, final boolean decimals) {
        return new Row(label, NUMBER) {
            private String plain() {
                float shown = amount.get() * factor;
                return decimals ? String.format(Locale.ROOT, "%.2f", shown).replaceAll("0+$", "").replaceAll("\\.$", "") : Integer.toString(Math.round(shown));
            }
            @Override String value() { return (unit.equals(" ms") && amount.get() > 0 ? "+" : "") + plain() + unit; }
            @Override String editText() { return plain(); }
            @Override void step(int direction) {
                float next = Math.round((amount.get() + direction * step) / step) * step;
                amount.set(Math.max(minimum, Math.min(maximum, next)));
            }
            @Override void enter(String text) {
                amount.set(IcecoreValueInput.number(text, amount.get() * factor, minimum * factor, maximum * factor) / factor);
            }
        };
    }

    private interface Paint {
        int get();
        void set(int value);
    }

    private static Row color(String label, final Paint paint) {
        return new Row(label, COLOR) {
            @Override String value() { return String.format("#%06X", paint.get() & 0xFFFFFF); }
            @Override int color() { return 0xFF000000 | paint.get(); }
            @Override void color(int color) { paint.set(0xFF000000 | color); }
        };
    }

    private static final List<Row> ROWS_ALL = new ArrayList<Row>();

    static {
        List<Row> r = ROWS_ALL;
        r.add(section("Lyrics"));
        r.add(toggle("Show lyrics", new Flag() { public boolean get() { return IcecoreLyricsStyle.enabled; } public void set(boolean v) { IcecoreLyricsStyle.enabled = v; } }));
        r.add(choice("Placement", IcecoreLyricsStyle.PLACEMENTS, new Index() { public int get() { return IcecoreLyricsStyle.placement; } public void set(int v) { IcecoreLyricsStyle.placement = v; } }));
        r.add(choice("Colours", IcecoreLyricsStyle.COLOR_MODES, new Index() { public int get() { return IcecoreLyricsStyle.colorMode; } public void set(int v) { IcecoreLyricsStyle.colorMode = v; } }));
        r.add(color("Main colour", new Paint() { public int get() { return IcecoreLyricsStyle.colorA; } public void set(int v) { IcecoreLyricsStyle.colorA = v; } }));
        r.add(color("Second colour", new Paint() { public int get() { return IcecoreLyricsStyle.colorB; } public void set(int v) { IcecoreLyricsStyle.colorB = v; } }));
        r.add(choice("Animation", IcecoreLyricsStyle.ANIMATIONS, new Index() { public int get() { return IcecoreLyricsStyle.animation; } public void set(int v) { IcecoreLyricsStyle.animation = v; } }));
        r.add(choice("Font weight", IcecoreLyricsStyle.FONTS, new Index() { public int get() { return IcecoreLyricsStyle.font; } public void set(int v) { IcecoreLyricsStyle.font = v; } }));
        r.add(number("Text size", new Amount() { public float get() { return IcecoreLyricsStyle.scale; } public void set(float v) { IcecoreLyricsStyle.scale = v; } }, 0.5F, 2.5F, 0.1F, 100.0F, "%", false));
        r.add(number("Opacity", new Amount() { public float get() { return IcecoreLyricsStyle.opacity; } public void set(float v) { IcecoreLyricsStyle.opacity = v; } }, 0.1F, 1.0F, 0.1F, 100.0F, "%", false));
        r.add(choice("Lines around", new String[] {"0", "1", "2"}, new Index() { public int get() { return IcecoreLyricsStyle.contextLines; } public void set(int v) { IcecoreLyricsStyle.contextLines = v; } }));
        r.add(number("Sync offset", new Amount() { public float get() { return IcecoreLyricsStyle.offsetMs; } public void set(float v) { IcecoreLyricsStyle.offsetMs = Math.round(v); } }, -5000.0F, 5000.0F, 100.0F, 1.0F, " ms", false));
        r.add(section("Lyrics text"));
        r.add(choice("Letters", IcecoreLyricsStyle.CASES, new Index() { public int get() { return IcecoreLyricsStyle.textCase; } public void set(int v) { IcecoreLyricsStyle.textCase = v; } }));
        r.add(choice("Alignment", IcecoreLyricsStyle.ALIGNS, new Index() { public int get() { return IcecoreLyricsStyle.align; } public void set(int v) { IcecoreLyricsStyle.align = v; } }));
        r.add(number("Letter spacing", new Amount() { public float get() { return IcecoreLyricsStyle.letterSpacing; } public void set(float v) { IcecoreLyricsStyle.letterSpacing = v; } }, -1F, 6F, 0.25F, 1F, " px", true));
        r.add(number("Line spacing", new Amount() { public float get() { return IcecoreLyricsStyle.lineSpacing; } public void set(float v) { IcecoreLyricsStyle.lineSpacing = v; } }, 0.8F, 1.8F, 0.05F, 100F, "%", false));
        r.add(number("Lines around: size", new Amount() { public float get() { return IcecoreLyricsStyle.contextSize; } public void set(float v) { IcecoreLyricsStyle.contextSize = v; } }, 0.4F, 1F, 0.05F, 100F, "%", false));
        r.add(number("Lines around: opacity", new Amount() { public float get() { return IcecoreLyricsStyle.contextOpacity; } public void set(float v) { IcecoreLyricsStyle.contextOpacity = v; } }, 0F, 1F, 0.05F, 100F, "%", false));
        r.add(toggle("Lines around: own colour", new Flag() { public boolean get() { return IcecoreLyricsStyle.ownContextColor; } public void set(boolean v) { IcecoreLyricsStyle.ownContextColor = v; } }));
        r.add(color("Lines around: colour", new Paint() { public int get() { return IcecoreLyricsStyle.contextColor; } public void set(int v) { IcecoreLyricsStyle.contextColor = v; } }));
        r.add(section("Lyrics effects"));
        r.add(choice("Shadow", IcecoreLyricsStyle.SHADOWS, new Index() { public int get() { return IcecoreLyricsStyle.shadow; } public void set(int v) { IcecoreLyricsStyle.shadow = v; } }));
        r.add(color("Shadow colour", new Paint() { public int get() { return IcecoreLyricsStyle.shadowColor; } public void set(int v) { IcecoreLyricsStyle.shadowColor = v; } }));
        r.add(number("Shadow opacity", new Amount() { public float get() { return IcecoreLyricsStyle.shadowOpacity; } public void set(float v) { IcecoreLyricsStyle.shadowOpacity = v; } }, 0F, 1F, 0.05F, 100F, "%", false));
        r.add(toggle("Outline", new Flag() { public boolean get() { return IcecoreLyricsStyle.outline; } public void set(boolean v) { IcecoreLyricsStyle.outline = v; } }));
        r.add(color("Outline colour", new Paint() { public int get() { return IcecoreLyricsStyle.outlineColor; } public void set(int v) { IcecoreLyricsStyle.outlineColor = v; } }));
        r.add(number("Outline thickness", new Amount() { public float get() { return IcecoreLyricsStyle.outlineWidth; } public void set(float v) { IcecoreLyricsStyle.outlineWidth = v; } }, 0.5F, 3F, 0.25F, 1F, " px", true));
        r.add(toggle("Glow", new Flag() { public boolean get() { return IcecoreLyricsStyle.glow; } public void set(boolean v) { IcecoreLyricsStyle.glow = v; } }));
        r.add(number("Glow strength", new Amount() { public float get() { return IcecoreLyricsStyle.glowStrength; } public void set(float v) { IcecoreLyricsStyle.glowStrength = v; } }, 0.2F, 3F, 0.1F, 100F, "%", false));
        r.add(choice("Glow colour", IcecoreLyricsStyle.GLOW_COLORS, new Index() { public int get() { return IcecoreLyricsStyle.glowSource; } public void set(int v) { IcecoreLyricsStyle.glowSource = v; } }));
        r.add(color("Your glow colour", new Paint() { public int get() { return IcecoreLyricsStyle.glowColor; } public void set(int v) { IcecoreLyricsStyle.glowColor = v; } }));
        r.add(section("Lyrics background"));
        r.add(choice("Background", IcecoreLyricsStyle.BACKDROPS, new Index() { public int get() { return IcecoreLyricsStyle.backdrop; } public void set(int v) { IcecoreLyricsStyle.backdrop = v; } }));
        r.add(color("Background colour", new Paint() { public int get() { return IcecoreLyricsStyle.backdropColor; } public void set(int v) { IcecoreLyricsStyle.backdropColor = v; } }));
        r.add(number("Background opacity", new Amount() { public float get() { return IcecoreLyricsStyle.backdropOpacity; } public void set(float v) { IcecoreLyricsStyle.backdropOpacity = v; } }, 0F, 1F, 0.05F, 100F, "%", false));
        r.add(number("Rounded corners", new Amount() { public float get() { return IcecoreLyricsStyle.backdropRound; } public void set(float v) { IcecoreLyricsStyle.backdropRound = v; } }, 0F, 2F, 0.25F, 100F, "%", false));
        r.add(number("Space around the text", new Amount() { public float get() { return IcecoreLyricsStyle.backdropPadding; } public void set(float v) { IcecoreLyricsStyle.backdropPadding = v; } }, 0F, 3F, 0.25F, 100F, "%", false));
        r.add(toggle("Border", new Flag() { public boolean get() { return IcecoreLyricsStyle.backdropBorder; } public void set(boolean v) { IcecoreLyricsStyle.backdropBorder = v; } }));
        r.add(color("Border colour", new Paint() { public int get() { return IcecoreLyricsStyle.backdropBorderColor; } public void set(int v) { IcecoreLyricsStyle.backdropBorderColor = v; } }));
        r.add(section("Lyrics quality"));
        r.add(choice("Sharpness in the world", IcecoreLyricsStyle.QUALITIES, new Index() { public int get() { return IcecoreLyricsStyle.quality; } public void set(int v) { IcecoreLyricsStyle.quality = v; } }));
        r.add(section("Lyrics in the world"));
        r.add(number("Distance", new Amount() { public float get() { return IcecoreLyricsStyle.distance; } public void set(float v) { IcecoreLyricsStyle.distance = v; } }, 1.5F, 8.0F, 0.2F, 1.0F, " blocks", true));
        r.add(number("Height", new Amount() { public float get() { return IcecoreLyricsStyle.height; } public void set(float v) { IcecoreLyricsStyle.height = v; } }, -1.0F, 3.0F, 0.05F, 1.0F, " blocks", true));
        r.add(section("Lyrics on the screen"));
        r.add(number("Height above the bottom", new Amount() { public float get() { return IcecoreLyricsStyle.screenLift; } public void set(float v) { IcecoreLyricsStyle.screenLift = v; } }, 0.0F, 400.0F, 8.0F, 1.0F, " px", false));
        r.add(section("Now playing card"));
        r.add(choice("Place", IcecoreLyricsStyle.WIDGET, new Index() { public int get() { return IcecoreLyricsStyle.widget; } public void set(int v) { IcecoreLyricsStyle.widget = v; } }));
        r.add(choice("Look", IcecoreLyricsStyle.LOOKS, new Index() { public int get() { return IcecoreLyricsStyle.look; } public void set(int v) { IcecoreLyricsStyle.look = v; } }));
        r.add(number("Size", new Amount() { public float get() { return IcecoreLyricsStyle.widgetScale; } public void set(float v) { IcecoreLyricsStyle.widgetScale = v; } }, 0.5F, 2.0F, 0.1F, 100.0F, "%", false));
        r.add(number("Width", new Amount() { public float get() { return IcecoreLyricsStyle.widgetWidth; } public void set(float v) { IcecoreLyricsStyle.widgetWidth = v; } }, 120.0F, 320.0F, 8.0F, 1.0F, " px", false));
        r.add(number("Opacity", new Amount() { public float get() { return IcecoreLyricsStyle.widgetOpacity; } public void set(float v) { IcecoreLyricsStyle.widgetOpacity = v; } }, 0.1F, 1.0F, 0.1F, 100.0F, "%", false));
        r.add(toggle("Hide while paused", new Flag() { public boolean get() { return IcecoreLyricsStyle.hidePaused; } public void set(boolean v) { IcecoreLyricsStyle.hidePaused = v; } }));
        r.add(section("Card content"));
        r.add(toggle("Artist", new Flag() { public boolean get() { return IcecoreLyricsStyle.artist; } public void set(boolean v) { IcecoreLyricsStyle.artist = v; } }));
        r.add(toggle("Progress bar", new Flag() { public boolean get() { return IcecoreLyricsStyle.bar; } public void set(boolean v) { IcecoreLyricsStyle.bar = v; } }));
        r.add(toggle("Times", new Flag() { public boolean get() { return IcecoreLyricsStyle.times; } public void set(boolean v) { IcecoreLyricsStyle.times = v; } }));
        r.add(section("Card colours"));
        r.add(number("Background opacity", new Amount() { public float get() { return IcecoreLyricsStyle.backgroundOpacity; } public void set(float v) { IcecoreLyricsStyle.backgroundOpacity = v; } }, 0.0F, 1.0F, 0.1F, 100.0F, "%", false));
        r.add(color("Background", new Paint() { public int get() { return IcecoreLyricsStyle.background; } public void set(int v) { IcecoreLyricsStyle.background = v; } }));
        r.add(toggle("Border", new Flag() { public boolean get() { return IcecoreLyricsStyle.border; } public void set(boolean v) { IcecoreLyricsStyle.border = v; } }));
        r.add(number("Rounded corners", new Amount() { public float get() { return IcecoreLyricsStyle.roundness; } public void set(float v) { IcecoreLyricsStyle.roundness = v; } }, 0.0F, 2.0F, 0.25F, 100.0F, "%", false));
        r.add(color("Title", new Paint() { public int get() { return IcecoreLyricsStyle.titleColor; } public void set(int v) { IcecoreLyricsStyle.titleColor = v; } }));
        r.add(color("Artist and times", new Paint() { public int get() { return IcecoreLyricsStyle.artistColor; } public void set(int v) { IcecoreLyricsStyle.artistColor = v; } }));
        r.add(choice("Bar and icon colour", IcecoreLyricsStyle.ACCENTS, new Index() { public int get() { return IcecoreLyricsStyle.accent; } public void set(int v) { IcecoreLyricsStyle.accent = v; } }));
        r.add(color("Your colour", new Paint() { public int get() { return IcecoreLyricsStyle.accentColor; } public void set(int v) { IcecoreLyricsStyle.accentColor = v; } }));
    }

    private final float[] rowHover = new float[ROWS + 1];
    private final float[] presetHover = new float[IcecoreLyricsStyle.PRESETS.length];
    private final float[] controlHover = new float[3];
    private final IcecoreScroll smooth = new IcecoreScroll();
    private int scroll;
    private IcecoreColorEditor picker;

    public boolean scroll(double amount) {
        if (amount == 0.0) return false;
        if (picker != null) return true;
        scroll = Math.max(0, Math.min(Math.max(0, ROWS_ALL.size() - ROWS), scroll + (amount > 0 ? -1 : 1)));
        return true;
    }

    /** True while the colour palette is open; one step back closes it. */
    public boolean pickerOpen() {
        return picker != null;
    }

    public void closePicker() {
        if (picker != null) picker.close();
        picker = null;
    }

    private static float pill(IcecoreMenuLayout layout, Row row, String value) {
        return Math.max(54.0F, layout.textWidth(value, 6.5F, IcecoreMenuTheme.FONT_SEMIBOLD) + (row.kind == COLOR ? 28.0F : 18.0F));
    }

    public void draw(IcecoreMenuLayout layout, int mouseX, int mouseY, float step, int alpha) {
        if (picker != null) {
            picker.draw(layout, mouseX, mouseY, alpha);
            return;
        }
        float chipX = CONTENT_X;
        for (int index = 0; index < IcecoreLyricsStyle.PRESETS.length; index++) {
            String name = IcecoreLyricsStyle.PRESETS[index];
            float width = layout.chipWidth(name, I_NONE);
            presetHover[index] = approach(presetHover[index], layout.hit(mouseX, mouseY, chipX, CHIP_Y, width, CHIP_H), step);
            layout.chip(chipX, name, I_NONE, false, presetHover[index], 0, alpha);
            chipX += width + 5.0F;
        }
        layout.text("Presets", chipX + 4.0F, CHIP_Y + CHIP_H / 2.0F, 6.0F, IcecoreMenuTheme.FONT_MEDIUM, IcecoreMenuLayout.alpha(SECTION, alpha));

        float width = ROWS_RIGHT - CONTENT_X;
        float position = smooth.follow(scroll);
        int first = (int) position;
        int rowX = mouseX, rowY = mouseY;
        if (!layout.hit(mouseX, mouseY, CONTENT_X, ROW_Y, width, ROWS * ROW_STEP - 3.0F)) rowX = rowY = -9999;
        layout.clip(CONTENT_X - 1.0F, ROW_Y - 0.5F, width + 2.0F, ROWS * ROW_STEP - 2.0F);
        for (int index = first; index <= first + ROWS && index < ROWS_ALL.size(); index++) {
            Row row = ROWS_ALL.get(index);
            float top = ROW_Y + (index - position) * ROW_STEP;
            float center = top + ROW_H / 2.0F;
            if (row.kind == SECTION_ROW) {
                layout.text(row.label.toUpperCase(Locale.ROOT), CONTENT_X + 3.0F, top + ROW_H - 7.0F, 6.0F, IcecoreMenuTheme.FONT_SEMIBOLD, IcecoreMenuLayout.alpha(SECTION, alpha));
                layout.rect(CONTENT_X + 3.0F + layout.textWidth(row.label.toUpperCase(Locale.ROOT), 6.0F, IcecoreMenuTheme.FONT_SEMIBOLD) + 6.0F, top + ROW_H - 7.3F, width - layout.textWidth(row.label.toUpperCase(Locale.ROOT), 6.0F, IcecoreMenuTheme.FONT_SEMIBOLD) - 12.0F, 0.6F, 0.0F, IcecoreMenuLayout.alpha(OUTLINE, alpha));
                continue;
            }
            int slot = index % rowHover.length;
            float over = rowHover[slot] = approach(rowHover[slot], layout.hit(rowX, rowY, CONTENT_X, top, width, ROW_H), step);
            layout.glass(CONTENT_X, top, width, ROW_H, 8.0F, over, 0, alpha);
            layout.text(row.label, CONTENT_X + 11.0F, center, 7.5F, IcecoreMenuTheme.FONT_MEDIUM, IcecoreMenuLayout.alpha(TEXT, alpha));
            float right = ROWS_RIGHT - 11.0F;
            if (row.kind == TOGGLE) {
                layout.toggle(right, center, row.on(), alpha);
                continue;
            }
            String value = IcecoreValueInput.show(row, row.value());
            boolean dot = row.kind == COLOR;
            float pill = pill(layout, row, value);
            layout.rect(right - pill, center - 7.5F, pill, 15.0F, 5.0F, IcecoreMenuLayout.alpha(IcecoreValueInput.editing(row) ? ICE_DEEP : mix(OUTLINE, OUTLINE_HOVER, over), alpha));
            layout.rect(right - pill + 0.6F, center - 6.9F, pill - 1.2F, 13.8F, 4.4F, IcecoreMenuLayout.alpha(FIELD, alpha));
            if (dot) IcecoreMenuTheme.circle(layout.x(right - pill + 9.0F), layout.y(center), layout.s(3.4F), IcecoreMenuLayout.alpha(row.color(), alpha));
            layout.centeredText(value, right - pill / 2.0F + (dot ? 5.0F : 0.0F), center, 6.5F, IcecoreMenuTheme.FONT_SEMIBOLD, IcecoreMenuLayout.alpha(TEXT, alpha));
        }
        IcecoreMenuTheme.unclip();
        layout.text("Click a number to type your own (Enter saves), or its row for the next one; right click goes back. Drag the card in Edit HUD.",
            CONTENT_X + 2.0F, ROW_Y + ROWS * ROW_STEP + 4.0F, 5.5F, IcecoreMenuTheme.FONT_REGULAR, IcecoreMenuLayout.alpha(SECTION, alpha));
        if (ROWS_ALL.size() > ROWS) {
            float track = ROWS * ROW_STEP - 3.0F;
            float thumb = track * ROWS / ROWS_ALL.size();
            layout.rect(ROWS_RIGHT + 5.0F, ROW_Y, 2.0F, track, 1.0F, IcecoreMenuLayout.alpha(OUTLINE, alpha));
            layout.rect(ROWS_RIGHT + 5.0F, ROW_Y + (track - thumb) * Math.max(0.0F, Math.min(1.0F, position / (ROWS_ALL.size() - ROWS))), 2.0F, thumb, 1.0F, IcecoreMenuLayout.alpha(ICE_DEEP, alpha));
        }
        drawPreview(layout, mouseX, mouseY, step, alpha);
    }

    private void drawPreview(IcecoreMenuLayout layout, int mouseX, int mouseY, float step, int alpha) {
        layout.glass(PREVIEW_X, PREVIEW_Y, PREVIEW_W, PREVIEW_H, 11.0F, 0.0F, 0, alpha);
        layout.text("LIVE PREVIEW", PREVIEW_X + 9.0F, PREVIEW_Y + 10.0F, 5.5F, IcecoreMenuTheme.FONT_SEMIBOLD, IcecoreMenuLayout.alpha(SECTION, alpha));
        IcecoreLyricsRenderer.renderPreview(layout.x(PREVIEW_X + PREVIEW_W / 2.0F), layout.y(PREVIEW_Y + PREVIEW_H / 2.0F + 6.0F),
            layout.scale * 0.5F * IcecoreLyricsStyle.scale, layout.s(PREVIEW_W - 16.0F), alpha / 255.0F * IcecoreLyricsStyle.opacity);
        if (!IcecoreMedia.lyricsMessage().isEmpty() && IcecoreMedia.connected()) {
            layout.centeredText(layout.trim(IcecoreMedia.lyricsMessage(), PREVIEW_W - 12.0F, 5.5F, IcecoreMenuTheme.FONT_REGULAR), PREVIEW_X + PREVIEW_W / 2.0F, PREVIEW_Y + PREVIEW_H - 10.0F, 5.5F, IcecoreMenuTheme.FONT_REGULAR,
                IcecoreMenuLayout.alpha(MUTED, alpha));
        }

        float room = CONTROLS_Y - 8.0F - WIDGET_Y;
        if (IcecoreMedia.connected() && !IcecoreMedia.track().isEmpty()) {
            float fit = Math.min(PREVIEW_W / IcecoreMusicWidget.width(), room / IcecoreMusicWidget.height());
            float left = PREVIEW_X + (PREVIEW_W - IcecoreMusicWidget.width() * fit) / 2.0F;
            float top = WIDGET_Y + (room - IcecoreMusicWidget.height() * fit) / 2.0F;
            IcecoreMusicWidget.render(layout.x(left), layout.y(top), layout.scale * fit, alpha / 255.0F);
        } else {
            float h = 40.0F;
            float top = WIDGET_Y + (room - h) / 2.0F;
            layout.glass(PREVIEW_X, top, PREVIEW_W, h, 11.0F, 0.0F, 0, alpha);
            layout.icon(I_MUSIC, PREVIEW_X + 18.0F, top + h / 2.0F, 1.2F, IcecoreMenuLayout.alpha(ICE, alpha));
            String hint = IcecoreMedia.available() ? IcecoreMedia.message() : "Launch from ICEMEDIA Launcher";
            layout.text(layout.trim(hint.isEmpty() ? "Play a song on your PC" : hint, PREVIEW_W - 44.0F, 7.0F, IcecoreMenuTheme.FONT_MEDIUM),
                PREVIEW_X + 34.0F, top + h / 2.0F, 7.0F, IcecoreMenuTheme.FONT_MEDIUM, IcecoreMenuLayout.alpha(MUTED, alpha));
        }

        int[] icons = {I_BACK, IcecoreMedia.playing() ? -2 : -3, I_FORWARD};
        for (int index = 0; index < 3; index++) {
            float cx = PREVIEW_X + PREVIEW_W / 2.0F + (index - 1) * 30.0F;
            controlHover[index] = approach(controlHover[index], layout.hit(mouseX, mouseY, cx - 11.0F, CONTROLS_Y, 22.0F, 22.0F), step);
            float hover = controlHover[index];
            if (index == 1) {
                IcecoreMenuTheme.layeredGradientRect(layout.x(cx - 11.0F), layout.y(CONTROLS_Y), layout.x(cx + 11.0F), layout.y(CONTROLS_Y + 22.0F), layout.s(11.0F),
                    IcecoreMenuLayout.alpha(mix(ICE_LIGHT, 0xFFFFFFFF, hover), alpha), IcecoreMenuLayout.alpha(mix(ICE_DEEP, ICE_LIGHT, hover), alpha), true);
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
        return click(layout, mouseX, mouseY, false);
    }

    public boolean click(IcecoreMenuLayout layout, int mouseX, int mouseY, boolean rightButton) {
        if (picker != null) {
            if (picker.click(layout, mouseX, mouseY)) picker = null;
            return true;
        }
        float chipX = CONTENT_X;
        for (int index = 0; index < IcecoreLyricsStyle.PRESETS.length; index++) {
            float width = layout.chipWidth(IcecoreLyricsStyle.PRESETS[index], I_NONE);
            if (layout.hit(mouseX, mouseY, chipX, CHIP_Y, width, CHIP_H)) {
                IcecoreLyricsStyle.applyPreset(index);
                return true;
            }
            chipX += width + 5.0F;
        }
        float width = ROWS_RIGHT - CONTENT_X;
        if (layout.hit(mouseX, mouseY, CONTENT_X, ROW_Y, width, ROWS * ROW_STEP - 3.0F)) {
            float position = smooth.follow(scroll);
            int first = (int) position;
            for (int index = first; index <= first + ROWS && index < ROWS_ALL.size(); index++) {
                float top = ROW_Y + (index - position) * ROW_STEP;
                if (!layout.hit(mouseX, mouseY, CONTENT_X, top, width, ROW_H)) continue;
                final Row row = ROWS_ALL.get(index);
                if (row.kind == SECTION_ROW) return false;
                if (row.kind == COLOR) {
                    picker = new IcecoreColorEditor(row.label, row::color, row::color, IcecoreLyricsStyle::save);
                    return true;
                }
                float right = ROWS_RIGHT - 11.0F;
                float pill = pill(layout, row, row.value());
                if (!rightButton && row.kind == NUMBER && layout.hit(mouseX, mouseY, right - pill, top, pill, ROW_H)) {
                    IcecoreValueInput.start(row, row.editText(), text -> {
                        row.enter(text);
                        IcecoreLyricsStyle.save();
                    });
                    return true;
                }
                row.step(rightButton ? -1 : 1);
                IcecoreLyricsStyle.save();
                return true;
            }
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
}
