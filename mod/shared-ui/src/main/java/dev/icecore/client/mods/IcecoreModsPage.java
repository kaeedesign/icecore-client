package dev.icecore.client.mods;

import dev.icecore.client.ui.IcecoreMenuLayout;
import dev.icecore.client.ui.IcecoreMenuTheme;
import dev.icecore.client.ui.IcecoreScroll;
import dev.icecore.client.ui.IcecoreValueInput;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import static dev.icecore.client.ui.IcecoreMenuLayout.*;

/** The grid of mods (green on, red off, gear for settings) and each mod's own settings page. */
public final class IcecoreModsPage {
    /** Results of a click besides "open the feature with this number". */
    public static final int NONE = -1;
    public static final int HANDLED = -2;
    /** The waypoints page is wanted. */
    public static final int WAYPOINTS = -3;
    private static IcecoreMods.Mod requested;

    /** Asks the menu to show a mod's settings. */
    static void request(IcecoreMods.Mod mod) {
        requested = mod;
    }

    private static IcecoreColorEditor requestedColor;

    /** Asks the menu to show the big palette for a colour that is not part of a mod. */
    public static void requestColor(String title, java.util.function.IntSupplier get, java.util.function.IntConsumer set, Runnable done) {
        requestedColor = new IcecoreColorEditor(title, get, set, done);
    }

    public static boolean requested() {
        return requested != null || requestedColor != null;
    }

    /** Call with the mods page showing. */
    public void openRequested() {
        picker = requestedColor;
        requestedColor = null;
        editor = null;
        open = requested;
        requested = null;
        settingScroll = 0;
        settingSmooth.jump(0);
        listening = null;
    }

    /** The features below the mods: what they are and how they are switched. */
    public interface Features {
        String detail(int index);
        /** False when it can only be opened. */
        boolean switches(int index);
        boolean on(int index);
        void flip(int index);
    }

    private static final int RED = DANGER;
    private static final float TILE_H = 60.0F;
    private static final float GAP = 8.0F;
    private static final int ROWS = 4;
    private static final float FOOT = 16.0F;
    private static final float ROW_Y = 70.0F;
    private static final float ROW_H = 25.0F;
    private static final float ROW_STEP = 28.0F;
    private static final int SETTING_ROWS = 9;

    private final String[] features;
    private final Features states;
    private final int[] featureCategories;
    private final List<Object> shown = new ArrayList<Object>();
    private final float[] hover = new float[(ROWS + 1) * COLUMNS];
    private final float[] rowHover = new float[SETTING_ROWS + 1];
    private final IcecoreScroll gridSmooth = new IcecoreScroll();
    private final IcecoreScroll settingSmooth = new IcecoreScroll();
    /** Open while a colour is chosen. */
    private IcecoreColorEditor picker;
    private int scroll;
    private int settingScroll;
    private IcecoreMods.Mod open;
    private IcecoreMods.Setting listening;
    /** Open while a crosshair is drawn. */
    private IcecoreCrosshairEditor editor;

    public IcecoreModsPage(String[] features, Features states, int[] featureCategories) {
        this.features = features;
        this.states = states;
        this.featureCategories = featureCategories;
    }

    public String title() {
        return picker != null ? picker.title : open == null ? "Mods" : editor != null ? "Draw your crosshair" : open.name;
    }

    public boolean settingsOpen() {
        return open != null || picker != null;
    }

    /** One step back: from the drawing to the settings, from the settings to the mods. */
    public void closeSettings() {
        IcecoreValueInput.finish();
        if (picker != null) {
            picker.close();
            picker = null;
            return;
        }
        if (editor != null) {
            editor.close();
            editor = null;
            return;
        }
        open = null;
        listening = null;
    }

    public boolean listening() {
        return listening != null;
    }

    /** A mouse button (1 left, 2 right, 3 middle, 4 and up at the side) as the key; the left one cannot be used. */
    public boolean bindMouse(int button) {
        if (listening == null || button < 2) return false;
        bind("MOUSE" + button);
        return true;
    }

    /** The pressed key while a key setting waits; null keeps the old one and {@link IcecoreHud#NO_KEY} takes it away. */
    public void bind(String key) {
        if (listening != null && key != null) {
            listening.set(key);
            IcecoreMods.save();
        }
        listening = null;
    }

    public boolean scroll(double amount) {
        if (amount == 0.0) return false;
        if (editor != null || picker != null) return true;
        if (open != null) {
            settingScroll = Math.max(0, Math.min(Math.max(0, open.settings.size() - SETTING_ROWS), settingScroll + (amount > 0 ? -1 : 1)));
            return true;
        }
        int rows = (shown.size() + COLUMNS - 1) / COLUMNS;
        scroll = Math.max(0, Math.min(Math.max(0, rows - ROWS), scroll + (amount > 0 ? -1 : 1)));
        return true;
    }

    private void collect(String query, int category) {
        shown.clear();
        String search = query.toLowerCase(Locale.ROOT);
        for (IcecoreMods.Mod mod : IcecoreMods.ALL) if (mod.available() && matches(mod.name, search, mod.category, category)) shown.add(mod);
        for (int index = 0; index < features.length; index++) if (matches(features[index], search, featureCategories[index], category)) shown.add(index);
        scroll = Math.max(0, Math.min(scroll, Math.max(0, (shown.size() + COLUMNS - 1) / COLUMNS - ROWS)));
    }

    private static boolean matches(String name, String search, int own, int category) {
        return (category == 0 || category == own) && name.toLowerCase(Locale.ROOT).contains(search);
    }

    private static float tileX(int slot) {
        return CONTENT_X + slot % COLUMNS * (CARD_W + CARD_GAP_X);
    }

    private static float tileY(int slot, float position) {
        return GRID_Y + (slot / COLUMNS - position) * (TILE_H + GAP);
    }

    public void draw(IcecoreMenuLayout layout, int mouseX, int mouseY, float step, String query, int category, int alpha) {
        if (picker != null) {
            picker.draw(layout, mouseX, mouseY, alpha);
            return;
        }
        if (open != null) {
            drawSettings(layout, mouseX, mouseY, step, alpha);
            return;
        }
        collect(query, category);
        float position = gridSmooth.follow(scroll);
        int first = (int) position * COLUMNS;
        if (!inGrid(layout, mouseX, mouseY)) mouseX = mouseY = -9999;
        layout.clip(CONTENT_X - 2.0F, GRID_Y - 1.0F, CONTENT_RIGHT - CONTENT_X + 4.0F, ROWS * (TILE_H + GAP) - GAP + 2.0F);
        for (int index = first; index < first + (ROWS + 1) * COLUMNS && index < shown.size(); index++) {
            int slot = index % hover.length;
            float x = tileX(index);
            float y = tileY(index, position);
            hover[slot] = approach(hover[slot], layout.hit(mouseX, mouseY, x, y, CARD_W, TILE_H), step);
            Object entry = shown.get(index);
            IcecoreMods.Mod mod = entry instanceof IcecoreMods.Mod ? (IcecoreMods.Mod) entry : null;
            int feature = mod == null ? (Integer) entry : -1;
            boolean switches = mod != null || states.switches(feature);
            boolean on = mod != null ? mod.enabled : switches && states.on(feature);
            layout.tile(x, y, CARD_W, TILE_H, hover[slot], on ? alpha(ICE_DEEP, (int) (120 + 135 * hover[slot])) : 0, alpha);
            String name = mod == null ? features[feature] : mod.name;
            String detail = mod == null ? states.detail(feature) : mod.description;
            layout.text(layout.trim(name, CARD_W - 26.0F, 8.0F, IcecoreMenuTheme.FONT_SEMIBOLD), x + 9.0F, y + 13.0F, 8.0F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(TEXT, alpha));
            layout.text(layout.trim(detail, CARD_W - 18.0F, 5.5F, IcecoreMenuTheme.FONT_REGULAR), x + 9.0F, y + 26.0F, 5.5F, IcecoreMenuTheme.FONT_REGULAR, alpha(mod != null && !mod.warning.isEmpty() ? RED : MUTED, alpha));
            float foot = y + TILE_H - FOOT - 4.0F;
            boolean gear = mod == null || !mod.settings.isEmpty();
            float switchW = CARD_W - 8.0F - (gear ? FOOT + 4.0F : 0.0F);
            layout.state(!switches ? "Open" : on ? "Enabled" : "Disabled", x + 4.0F, foot, switchW, FOOT, on ? ON : OFF, hover[slot], alpha);
            if (gear) {
                boolean over = layout.hit(mouseX, mouseY, x + CARD_W - FOOT - 4.0F, foot, FOOT, FOOT);
                layout.rect(x + CARD_W - FOOT - 4.0F, foot, FOOT, FOOT, 6.0F, alpha(over ? OUTLINE_HOVER : OUTLINE, alpha));
                layout.icon(I_PREFERENCES, x + CARD_W - FOOT / 2.0F - 4.0F, foot + FOOT / 2.0F, 0.75F, alpha(over ? TEXT : ICON, alpha));
            }
        }
        IcecoreMenuTheme.unclip();
        if (shown.isEmpty()) layout.text("No matching mods", CONTENT_X + 2.0F, GRID_Y + 10.0F, 7.5F, IcecoreMenuTheme.FONT_MEDIUM, alpha(MUTED, alpha));
        int rows = (shown.size() + COLUMNS - 1) / COLUMNS;
        if (rows > ROWS) {
            float track = ROWS * (TILE_H + GAP) - GAP;
            float thumb = track * ROWS / rows;
            layout.rect(CONTENT_RIGHT + 5.0F, GRID_Y, 2.0F, track, 1.0F, alpha(OUTLINE, alpha));
            layout.rect(CONTENT_RIGHT + 5.0F, GRID_Y + (track - thumb) * Math.max(0.0F, Math.min(1.0F, position / (rows - ROWS))), 2.0F, thumb, 1.0F, alpha(ICE_DEEP, alpha));
        }
    }

    private static boolean inGrid(IcecoreMenuLayout layout, int mouseX, int mouseY) {
        return layout.hit(mouseX, mouseY, CONTENT_X - 2.0F, GRID_Y - 1.0F, CONTENT_RIGHT - CONTENT_X + 4.0F, ROWS * (TILE_H + GAP) - GAP + 2.0F);
    }

    private boolean crosshair() {
        return open == IcecoreMods.CROSSHAIR || open == IcecoreMods.ENEMY;
    }

    /** The crosshairs leave room for a preview. */
    private float rowsRight() {
        return crosshair() ? CONTENT_RIGHT - 152.0F : CONTENT_RIGHT;
    }

    private void drawPreview(IcecoreMenuLayout layout, int mouseX, int mouseY, int alpha) {
        float x = CONTENT_RIGHT - 142.0F;
        int[] grounds = {0xFF0B1A29, 0xFF6FB2E8};
        for (int index = 0; index < 2; index++) {
            float top = ROW_Y + index * 103.0F;
            layout.rect(x, top, 142.0F, 97.0F, 8.0F, alpha(OUTLINE_HOVER, alpha));
            layout.rect(x + 0.7F, top + 0.7F, 140.6F, 95.6F, 7.3F, alpha(grounds[index], alpha));
            IcecoreCrosshair.preview(open, 3.0F, 88.0F, (l, t, r, b, paint) -> layout.rect(x + 71.0F + l, top + 48.5F + t, r - l, b - t, 0.0F, alpha(paint, alpha)));
        }
        IcecoreWaypointEditor.button(layout, mouseX, mouseY, "Draw your own", x, ROW_Y + 219.0F, 142.0F, 24.0F, ICE_DEEP, INK, 7.5F, alpha);
    }

    private String chip(int index) {
        return index == 0 ? open.enabled ? "Enabled" : "Disabled" : index == 1 ? "Reset" : "See all waypoints (" + IcecoreWaypoints.ALL.size() + ")";
    }

    private int chips() {
        return open == IcecoreMods.WAYPOINTS ? 3 : 2;
    }

    private String shown(IcecoreMods.Setting setting) {
        String value = setting.type == IcecoreMods.LIST ? Integer.toString(setting.entries()) : setting == listening ? "Press a key (Esc: none)" : setting.type == IcecoreMods.KEY ? IcecoreHud.keyLabel(setting.value())
            : setting.type == IcecoreMods.COLOR ? "#" + setting.value().substring(2).toUpperCase(Locale.ROOT) : setting.value();
        return IcecoreValueInput.show(setting, value);
    }

    private static float pill(IcecoreMenuLayout layout, IcecoreMods.Setting setting, String value) {
        return Math.max(54.0F, layout.textWidth(value, 6.5F, IcecoreMenuTheme.FONT_SEMIBOLD) + (setting.type == IcecoreMods.COLOR ? 28.0F : 18.0F));
    }

    private void drawSettings(IcecoreMenuLayout layout, int mouseX, int mouseY, float step, int alpha) {
        if (editor != null) {
            editor.draw(layout, mouseX, mouseY, alpha);
            return;
        }
        if (crosshair()) drawPreview(layout, mouseX, mouseY, alpha);
        float chipX = CONTENT_X;
        for (int index = 0; index < chips(); index++) {
            float width = layout.chipWidth(chip(index), I_NONE);
            layout.chip(chipX, chip(index), I_NONE, index == 0 && open.enabled || index == 2, layout.hit(mouseX, mouseY, chipX, CHIP_Y, width, CHIP_H) ? 1.0F : 0.0F, ICE_DEEP, alpha);
            chipX += width + 5.0F;
        }
        layout.text(layout.trim(open.warning.isEmpty() ? open.description : open.warning, CONTENT_RIGHT - chipX - 6.0F, 6.5F, IcecoreMenuTheme.FONT_REGULAR), chipX + 6.0F, CHIP_Y + CHIP_H / 2.0F, 6.5F, IcecoreMenuTheme.FONT_REGULAR, alpha(open.warning.isEmpty() ? MUTED : RED, alpha));
        float width = rowsRight() - CONTENT_X;
        int count = Math.min(SETTING_ROWS, open.settings.size());
        float position = settingSmooth.follow(settingScroll);
        int first = (int) position;
        if (!layout.hit(mouseX, mouseY, CONTENT_X, ROW_Y, width, SETTING_ROWS * ROW_STEP - 3.0F)) mouseX = mouseY = -9999;
        layout.clip(CONTENT_X - 1.0F, ROW_Y - 0.5F, width + 2.0F, SETTING_ROWS * ROW_STEP - 2.0F);
        for (int index = first; index <= first + SETTING_ROWS && index < open.settings.size(); index++) {
            int row = index % rowHover.length;
            IcecoreMods.Setting setting = open.settings.get(index);
            float top = ROW_Y + (index - position) * ROW_STEP;
            float center = top + ROW_H / 2.0F;
            if (setting.type == IcecoreMods.SECTION) {
                String heading = setting.label.toUpperCase(Locale.ROOT);
                float headingWidth = layout.textWidth(heading, 6.0F, IcecoreMenuTheme.FONT_SEMIBOLD);
                layout.text(heading, CONTENT_X + 3.0F, top + ROW_H - 7.0F, 6.0F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(SECTION, alpha));
                layout.rect(CONTENT_X + headingWidth + 9.0F, top + ROW_H - 7.3F, width - headingWidth - 12.0F, 0.6F, 0.0F, alpha(OUTLINE, alpha));
                continue;
            }
            float over = rowHover[row] = approach(rowHover[row], layout.hit(mouseX, mouseY, CONTENT_X, top, width, ROW_H), step);
            boolean waiting = setting == listening;
            layout.glass(CONTENT_X, top, width, ROW_H, 8.0F, over, waiting ? ICE_DEEP : 0, alpha);
            layout.text(setting.label, CONTENT_X + 11.0F, center, 7.5F, IcecoreMenuTheme.FONT_MEDIUM, alpha(TEXT, alpha));
            float right = rowsRight() - 11.0F;
            if (setting.type == IcecoreMods.TOGGLE) {
                boolean on = setting.on();
                layout.toggle(right, center, on, alpha);
                continue;
            }
            String value = shown(setting);
            boolean dot = setting.type == IcecoreMods.COLOR;
            float pill = pill(layout, setting, value);
            layout.rect(right - pill, center - 7.5F, pill, 15.0F, 5.0F, alpha(IcecoreValueInput.editing(setting) ? ICE_DEEP : mix(OUTLINE, OUTLINE_HOVER, over), alpha));
            layout.rect(right - pill + 0.6F, center - 6.9F, pill - 1.2F, 13.8F, 4.4F, alpha(FIELD, alpha));
            if (dot) IcecoreMenuTheme.circle(layout.x(right - pill + 9.0F), layout.y(center), layout.s(3.4F), alpha(setting.color(), alpha));
            layout.centeredText(value, right - pill / 2.0F + (dot ? 5.0F : 0.0F), center, 6.5F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(TEXT, alpha));
        }
        IcecoreMenuTheme.unclip();
        boolean custom = false;
        for (IcecoreMods.Setting setting : open.settings) custom |= setting.custom();
        String hint = (custom ? "Click a value to type your own (Enter saves), or click its row for the next one. Colours open a palette.  " : "") + (open.hud ? "Move and resize it in Edit HUD." : "");
        if (!hint.isEmpty()) layout.text(hint, CONTENT_X + 2.0F, ROW_Y + count * ROW_STEP + 4.0F, 6.0F, IcecoreMenuTheme.FONT_REGULAR, alpha(SECTION, alpha));
        if (open.settings.size() > SETTING_ROWS) {
            float track = SETTING_ROWS * ROW_STEP - 3.0F;
            float thumb = track * SETTING_ROWS / open.settings.size();
            layout.rect(rowsRight() + 5.0F, ROW_Y, 2.0F, track, 1.0F, alpha(OUTLINE, alpha));
            layout.rect(rowsRight() + 5.0F, ROW_Y + (track - thumb) * Math.max(0.0F, Math.min(1.0F, position / (open.settings.size() - SETTING_ROWS))), 2.0F, thumb, 1.0F, alpha(ICE_DEEP, alpha));
        }
    }

    public int click(IcecoreMenuLayout layout, int mouseX, int mouseY, boolean rightButton, String query, int category) {
        if (picker != null) {
            if (picker.click(layout, mouseX, mouseY)) picker = null;
            return HANDLED;
        }
        if (open != null) return clickSettings(layout, mouseX, mouseY, rightButton);
        collect(query, category);
        if (!inGrid(layout, mouseX, mouseY)) return NONE;
        float position = gridSmooth.follow(scroll);
        int first = (int) position * COLUMNS;
        for (int index = first; index < first + (ROWS + 1) * COLUMNS && index < shown.size(); index++) {
            float x = tileX(index);
            float y = tileY(index, position);
            if (!layout.hit(mouseX, mouseY, x, y, CARD_W, TILE_H)) continue;
            Object entry = shown.get(index);
            boolean gear = layout.hit(mouseX, mouseY, x + CARD_W - FOOT - 6.0F, y + TILE_H - FOOT - 6.0F, FOOT + 6.0F, FOOT + 6.0F);
            if (!(entry instanceof IcecoreMods.Mod)) {
                int feature = (Integer) entry;
                if (gear || rightButton || !states.switches(feature)) return feature;
                states.flip(feature);
                return HANDLED;
            }
            IcecoreMods.Mod mod = (IcecoreMods.Mod) entry;
            if (!mod.settings.isEmpty() && (gear || rightButton)) {
                open = mod;
                settingScroll = 0;
                settingSmooth.jump(0);
                return HANDLED;
            }
            mod.enabled = !mod.enabled;
            IcecoreMods.save();
            return HANDLED;
        }
        return NONE;
    }

    private int clickSettings(IcecoreMenuLayout layout, int mouseX, int mouseY, boolean rightButton) {
        if (editor != null) return editor.click(layout, mouseX, mouseY, rightButton) ? HANDLED : NONE;
        if (crosshair() && layout.hit(mouseX, mouseY, CONTENT_RIGHT - 142.0F, ROW_Y + 207.0F, 142.0F, 24.0F)) {
            listening = null;
            editor = new IcecoreCrosshairEditor(open);
            return HANDLED;
        }
        float chipX = CONTENT_X;
        for (int index = 0; index < chips(); index++) {
            float width = layout.chipWidth(chip(index), I_NONE);
            if (layout.hit(mouseX, mouseY, chipX, CHIP_Y, width, CHIP_H)) {
                if (index == 2) return WAYPOINTS;
                if (index == 0) open.enabled = !open.enabled;
                else open.reset();
                IcecoreMods.save();
                return HANDLED;
            }
            chipX += width + 5.0F;
        }
        float position = settingSmooth.follow(settingScroll);
        int first = (int) position;
        boolean inside = layout.hit(mouseX, mouseY, CONTENT_X, ROW_Y, rowsRight() - CONTENT_X, SETTING_ROWS * ROW_STEP - 3.0F);
        for (int index = first; inside && index <= first + SETTING_ROWS && index < open.settings.size(); index++) {
            float top = ROW_Y + (index - position) * ROW_STEP;
            if (!layout.hit(mouseX, mouseY, CONTENT_X, top, rowsRight() - CONTENT_X, ROW_H)) continue;
            IcecoreMods.Setting setting = open.settings.get(index);
            if (setting.type == IcecoreMods.SECTION) return HANDLED;
            if (setting.type == IcecoreMods.KEY) {
                listening = listening == setting ? null : setting;
            } else if (setting.type == IcecoreMods.COLOR) {
                listening = null;
                picker = new IcecoreColorEditor(setting.label, setting::color, color -> setting.enter(String.format("%06X", color & 0xFFFFFF)), IcecoreMods::save);
            } else {
                listening = null;
                float right = rowsRight() - 11.0F;
                float pill = pill(layout, setting, shown(setting));
                if (!rightButton && setting.custom() && layout.hit(mouseX, mouseY, right - pill, top, pill, ROW_H)) {
                    IcecoreValueInput.start(setting, setting.editText(), text -> {
                        setting.enter(text);
                        IcecoreMods.save();
                    });
                    return HANDLED;
                }
                setting.cycle(rightButton ? -1 : 1);
                IcecoreMods.save();
            }
            return HANDLED;
        }
        listening = null;
        return NONE;
    }
}
