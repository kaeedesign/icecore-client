package dev.icecore.client.mods;

import dev.icecore.client.ui.IcecoreMenuLayout;
import dev.icecore.client.ui.IcecoreMenuTheme;
import dev.icecore.client.ui.IcecorePage;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import static dev.icecore.client.ui.IcecoreMenuLayout.*;

/** All installed mods. A click opens a mod's own settings screen, a right click the values in its config files. */
public final class IcecoreYourModsPage extends IcecorePage {
    private static final float FIELD_W = 150.0F;
    private static final String OWN = "Open its own settings";
    private List<IcecoreYourMods.Entry> all = new ArrayList<IcecoreYourMods.Entry>();
    private final List<IcecoreYourMods.Entry> shown = new ArrayList<IcecoreYourMods.Entry>();
    private final List<IcecoreConfigFile.Entry> values = new ArrayList<IcecoreConfigFile.Entry>();
    private IcecoreYourMods.Entry open;
    /** The values of the config files are shown. */
    private boolean files;
    private String query = "";
    private boolean searching;
    private IcecoreConfigFile.Entry edited;
    private String message = "";
    private boolean failed;
    private int listScroll;
    private static final float TILE_H = 60.0F;
    private static final float GAP = 8.0F;
    private static final int TILE_ROWS = 4;
    private static final float FOOT = 16.0F;
    private static final int[] LETTERS = {0xFF1193FF, 0xFF9450C8, 0xFF16A596, 0xFFDC3F9E, 0xFFFF7A1A, 0xFF3FAE5A, 0xFFEF4B4B, 0xFF4067E0};
    private final float[] tileHover = new float[(TILE_ROWS + 1) * COLUMNS];
    private float searchHover;
    private float openHover;

    @Override
    public String title() {
        return open == null ? "Your Mods" : open.name;
    }

    @Override
    public void opened() {
        super.opened();
        open = null;
        searching = false;
        query = "";
        all = IcecoreYourMods.list();
        filter();
    }

    @Override
    public boolean canGoBack() {
        return open != null;
    }

    @Override
    public boolean back() {
        finish();
        if (open == null) return false;
        open = null;
        scroll = listScroll;
        jump();
        return true;
    }

    private void filter() {
        shown.clear();
        String search = query.toLowerCase(Locale.ROOT);
        for (IcecoreYourMods.Entry entry : all) if (entry.name.toLowerCase(Locale.ROOT).contains(search) || entry.id.contains(search)) shown.add(entry);
        scroll = Math.max(0, Math.min(scroll, Math.max(0, rows() - ROWS)));
    }

    private void show(IcecoreYourMods.Entry entry, boolean withFiles) {
        files = withFiles;
        listScroll = scroll;
        open = entry;
        scroll = 0;
        message = "";
        load();
    }

    private void load() {
        values.clear();
        if (files) for (IcecoreConfigFile file : IcecoreConfigFile.of(IcecoreMods.directory(), open.id)) values.addAll(file.entries);
    }

    @Override
    protected int rows() {
        return open == null ? (shown.size() + COLUMNS - 1) / COLUMNS + ROWS - TILE_ROWS : values.size();
    }

    @Override
    protected boolean allowed(char character) {
        return edited == null || edited.type != IcecoreConfigFile.NUMBER || character >= '0' && character <= '9' || "-+.eE".indexOf(character) >= 0;
    }

    @Override
    public boolean typed(char character) {
        boolean used = super.typed(character);
        if (searching && used) search();
        return used;
    }

    @Override
    public boolean key(boolean escape, boolean enter, boolean backspace) {
        boolean used = super.key(escape, enter, backspace);
        if (searching && used) {
            if (typing == null) searching = false;
            else search();
        }
        if (typing == null) edited = null;
        return used;
    }

    private void search() {
        query = typing;
        filter();
    }

    @Override
    protected void commit(String text) {
        if (searching) {
            searching = false;
            query = text;
            filter();
        } else if (edited != null) {
            change(edited, text);
        }
        edited = null;
    }

    private void change(IcecoreConfigFile.Entry entry, String next) {
        if (next.equals(entry.value)) return;
        String before = entry.value;
        failed = !entry.set(next);
        if (!failed) {
            IcecoreOverrides.remember(open.id, entry, before);
            message = IcecoreOverrides.reload(open.id, entry.file.name) ? "Saved and used right away." : "Saved. Most mods read it at the next start of the game.";
            return;
        }
        message = "Not saved: wrong value, or the mod changed its file. The values were read again.";
        load();
        scroll = Math.max(0, Math.min(scroll, Math.max(0, values.size() - ROWS)));
    }

    @Override
    public void draw(IcecoreMenuLayout layout, int mouseX, int mouseY, float step, int alpha) {
        if (open == null) drawList(layout, mouseX, mouseY, step, alpha);
        else drawMod(layout, mouseX, mouseY, step, alpha);
        scrollbar(layout, alpha);
    }

    private void start(IcecoreYourMods.Entry entry) {
        Runnable opener = entry.opener();
        if (opener == null) {
            if (!entry.searching()) show(entry, false);
            return;
        }
        try {
            IcecoreOverrides.forget(entry.id);
            opener.run();
        } catch (Throwable problem) {
            System.out.println("[ICECORE] The settings of " + entry.id + " did not open: " + problem + (problem.getCause() == null ? "" : ", " + problem.getCause()));
            if (open != entry) show(entry, false);
            failed = true;
            message = "This mod could not open its settings.";
        }
    }

    private void drawList(IcecoreMenuLayout layout, int mouseX, int mouseY, float step, int alpha) {
        searchHover = approach(searchHover, layout.searchHit(mouseX, mouseY), step);
        layout.search(query, "Search your mods...", searching, searchHover, ICE_DEEP, alpha);
        layout.text(all.size() + " installed mods. Click: its own settings. Right click: its config files.", CONTENT_X + 2.0F, CHIP_Y + CHIP_H / 2.0F, 6.5F, IcecoreMenuTheme.FONT_REGULAR, alpha(MUTED, alpha));
        float position = position();
        int first = (int) position * COLUMNS;
        if (!inList(layout, mouseX, mouseY, GRID_Y - 1.0F, TILE_ROWS * (TILE_H + GAP) - GAP + 2.0F)) mouseX = mouseY = -9999;
        layout.clip(CONTENT_X - 2.0F, GRID_Y - 1.0F, WIDTH_ALL + 4.0F, TILE_ROWS * (TILE_H + GAP) - GAP + 2.0F);
        for (int slot = first; slot < first + (TILE_ROWS + 1) * COLUMNS && slot < shown.size(); slot++) {
            IcecoreYourMods.Entry entry = shown.get(slot);
            float x = tileX(slot);
            float y = tileY(slot, position);
            float over = tileHover[slot % tileHover.length] = approach(tileHover[slot % tileHover.length], layout.hit(mouseX, mouseY, x, y, CARD_W, TILE_H), step);
            boolean library = entry.library();
            boolean settings = entry.opener() != null && !library;
            layout.tile(x, y, CARD_W, TILE_H, over, 0, alpha);
            int texture = entry.texture();
            if (texture != 0) {
                IcecoreMenuTheme.drawImage(texture, layout.x(x + 6.0F), layout.y(y + 6.0F), layout.x(x + 34.0F), layout.y(y + 34.0F), alpha);
            } else {
                layout.rect(x + 6.0F, y + 6.0F, 28.0F, 28.0F, 7.0F, alpha(LETTERS[Math.floorMod(entry.id.hashCode(), LETTERS.length)], alpha));
                layout.centeredText(entry.name.substring(0, 1).toUpperCase(Locale.ROOT), x + 20.0F, y + 20.0F, 13.0F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(0xFFFFFFFF, alpha));
            }
            float room = CARD_W - 46.0F;
            layout.text(layout.trim(entry.name, room, 7.5F, IcecoreMenuTheme.FONT_SEMIBOLD), x + 40.0F, y + 12.0F, 7.5F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(TEXT, alpha));
            layout.text(layout.trim(entry.version, room, 5.5F, IcecoreMenuTheme.FONT_REGULAR), x + 40.0F, y + 21.5F, 5.5F, IcecoreMenuTheme.FONT_REGULAR, alpha(SECTION, alpha));
            layout.text(layout.trim(entry.description, room, 5.5F, IcecoreMenuTheme.FONT_REGULAR), x + 40.0F, y + 30.0F, 5.5F, IcecoreMenuTheme.FONT_REGULAR, alpha(MUTED, alpha));
            float foot = y + TILE_H - FOOT - 4.0F;
            float bar = CARD_W - 12.0F - FOOT;
            layout.state(library ? "Library" : settings ? "Settings" : entry.searching() ? "..." : "No settings", x + 4.0F, foot, bar, FOOT, settings ? ON : OFF, over, alpha);
            layout.rect(x + CARD_W - FOOT - 4.0F, foot, FOOT, FOOT, 5.0F, alpha(mix(OUTLINE, OUTLINE_HOVER, over), alpha));
            layout.icon(I_PREFERENCES, x + CARD_W - FOOT / 2.0F - 4.0F, foot + FOOT / 2.0F, 0.75F, alpha(mix(ICON, TEXT, over), alpha));
        }
        IcecoreMenuTheme.unclip();
        if (shown.isEmpty()) layout.text(all.isEmpty() ? "No other mods are installed." : "No matching mods", CONTENT_X + 2.0F, ROW_Y + 10.0F, 7.5F, IcecoreMenuTheme.FONT_MEDIUM, alpha(MUTED, alpha));
    }

    private static float tileX(int slot) {
        return CONTENT_X + slot % COLUMNS * (CARD_W + CARD_GAP_X);
    }

    private static float tileY(int slot, float position) {
        return GRID_Y + (slot / COLUMNS - position) * (TILE_H + GAP);
    }

    private void drawMod(IcecoreMenuLayout layout, int mouseX, int mouseY, float step, int alpha) {
        float textX = CONTENT_X + 2.0F;
        if (open.opener() != null) {
            float width = layout.chipWidth(OWN, I_NONE);
            openHover = approach(openHover, layout.hit(mouseX, mouseY, CONTENT_X, CHIP_Y, width, CHIP_H), step);
            layout.chip(CONTENT_X, OWN, I_NONE, true, openHover, ICE_DEEP, alpha);
            textX += width + 8.0F;
        }
        String text = message.isEmpty() ? "Version " + open.version + (open.description.isEmpty() ? "" : "  ·  " + open.description) : message;
        layout.text(layout.trim(text, CONTENT_RIGHT - textX, 6.5F, IcecoreMenuTheme.FONT_REGULAR), textX, CHIP_Y + CHIP_H / 2.0F, 6.5F, IcecoreMenuTheme.FONT_REGULAR,
            alpha(message.isEmpty() ? MUTED : failed ? RED : ICE, alpha));
        float position = position();
        int first = (int) position;
        if (!inList(layout, mouseX, mouseY, ROW_Y, ROWS * ROW_STEP - 3.0F)) mouseX = mouseY = -9999;
        layout.clip(CONTENT_X - 2.0F, ROW_Y - 0.5F, WIDTH_ALL + 4.0F, ROWS * ROW_STEP - 2.0F);
        for (int row = first; row <= first + ROWS && row < values.size(); row++) {
            IcecoreConfigFile.Entry entry = values.get(row);
            float top = ROW_Y + (row - position) * ROW_STEP;
            float center = top + ROW_H / 2.0F;
            float room = WIDTH_ALL - FIELD_W - 40.0F;
            row(layout, row, top, mouseX, mouseY, step, alpha);
            layout.text(layout.trim(words(entry.label), room, 7.0F, IcecoreMenuTheme.FONT_MEDIUM), CONTENT_X + 11.0F, center - 4.0F, 7.0F, IcecoreMenuTheme.FONT_MEDIUM, alpha(TEXT, alpha));
            layout.text(layout.trim(entry.group.isEmpty() ? entry.file.name : entry.group + "  ·  " + entry.file.name, room, 5.5F, IcecoreMenuTheme.FONT_REGULAR),
                CONTENT_X + 11.0F, center + 5.5F, 5.5F, IcecoreMenuTheme.FONT_REGULAR, alpha(MUTED, alpha));
            if (entry.type == IcecoreConfigFile.BOOLEAN) toggle(layout, CONTENT_RIGHT - 11.0F, center, entry.value.equals("true"), alpha);
            else field(layout, CONTENT_RIGHT - 11.0F - FIELD_W, center, FIELD_W, entry.value, typing != null && edited == entry, alpha);
        }
        IcecoreMenuTheme.unclip();
        if (values.isEmpty()) {
            layout.text(files ? "This mod has no config file that can be edited." : open.library() ? "This is a library: other mods need it, and there is nothing to set." : open.opener() != null ? "" : "This mod has no settings.",
                CONTENT_X + 2.0F, ROW_Y + 10.0F, 7.0F, IcecoreMenuTheme.FONT_MEDIUM, alpha(MUTED, alpha));
        }
    }

    /** "maxFrameRate" becomes "Max frame rate". */
    private static String words(String name) {
        String text = name.replace('_', ' ').replaceAll("([a-z0-9])([A-Z])", "$1 $2").trim();
        return text.isEmpty() ? name : Character.toUpperCase(text.charAt(0)) + text.substring(1).toLowerCase(Locale.ROOT);
    }

    @Override
    public boolean click(IcecoreMenuLayout layout, int mouseX, int mouseY, boolean rightButton) {
        finish();
        if (open == null) {
            if (layout.searchHit(mouseX, mouseY)) {
                searching = true;
                typing = query;
                return true;
            }
            if (!inList(layout, mouseX, mouseY, GRID_Y - 1.0F, TILE_ROWS * (TILE_H + GAP) - GAP + 2.0F)) return false;
            float position = position();
            int first = (int) position * COLUMNS;
            for (int slot = first; slot < first + (TILE_ROWS + 1) * COLUMNS && slot < shown.size(); slot++) {
                if (!layout.hit(mouseX, mouseY, tileX(slot), tileY(slot, position), CARD_W, TILE_H)) continue;
                if (rightButton) show(shown.get(slot), true);
                else start(shown.get(slot));
                return true;
            }
            return false;
        }
        if (open.opener() != null && layout.hit(mouseX, mouseY, CONTENT_X, CHIP_Y, layout.chipWidth(OWN, I_NONE), CHIP_H)) {
            start(open);
            return true;
        }
        if (!inList(layout, mouseX, mouseY, ROW_Y, ROWS * ROW_STEP - 3.0F)) return false;
        float position = position();
        int first = (int) position;
        for (int row = first; row <= first + ROWS && row < values.size(); row++) {
            if (!layout.hit(mouseX, mouseY, CONTENT_X, ROW_Y + (row - position) * ROW_STEP, WIDTH_ALL, ROW_H)) continue;
            IcecoreConfigFile.Entry entry = values.get(row);
            if (entry.type == IcecoreConfigFile.BOOLEAN) {
                change(entry, entry.value.equals("true") ? "false" : "true");
            } else {
                edited = entry;
                typing = entry.value;
            }
            return true;
        }
        return false;
    }
}
