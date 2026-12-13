package dev.icecore.client.mods;

import dev.icecore.client.ui.IcecoreMenuLayout;
import dev.icecore.client.ui.IcecoreMenuTheme;
import dev.icecore.client.ui.IcecorePage;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import static dev.icecore.client.ui.IcecoreMenuLayout.*;

/** Every profile as a tile: one click uses it, the gear chooses its name, colour and mods. */
public final class IcecoreProfilesPage extends IcecorePage {
    private static final float TILE_H = 60.0F, GAP = 8.0F, FOOT = 16.0F;
    private static final int TILE_ROWS = 4, ACROSS = 3, COLORS = 10;
    private static final float NAME_W = 140.0F, SWATCH = 18.0F, CELL_GAP = 8.0F, CELL_W = (WIDTH_ALL - CELL_GAP * (ACROSS - 1)) / ACROSS;
    private static final String[] CHIPS = {"+ New from current", "+ New empty"};
    private static final String[] TOOLS = {"Use", "Copy", "All on", "All off"};
    private final float[] chipHover = new float[TOOLS.length];
    private final float[] tileHover = new float[(TILE_ROWS + 1) * COLUMNS];
    private final float[] cellHover = new float[(ROWS + 1) * ACROSS];
    private float searchHover;
    private boolean searching;
    private String query = "";
    /** The profile being edited; null shows the list. */
    private IcecoreProfiles.Profile open;
    private IcecoreProfiles.Profile doomed;
    private long doomedAt;

    @Override
    public String title() {
        return open == null ? "Profiles" : open.name;
    }

    @Override
    public void opened() {
        super.opened();
        open = doomed = null;
        searching = false;
        query = "";
        IcecoreProfiles.capture();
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
        scroll = 0;
        jump();
        return true;
    }

    private void edit(IcecoreProfiles.Profile profile, boolean named) {
        if (profile == null) return;
        open = profile;
        searching = false;
        query = "";
        scroll = 0;
        jump();
        typing = named ? profile.name : null;
    }

    private List<IcecoreProfiles.Profile> list() {
        List<IcecoreProfiles.Profile> result = new ArrayList<IcecoreProfiles.Profile>();
        String search = query.trim().toLowerCase(Locale.ROOT);
        for (IcecoreProfiles.Profile profile : IcecoreProfiles.ALL) if (profile.name.toLowerCase(Locale.ROOT).contains(search)) result.add(profile);
        return result;
    }

    private List<String[]> mods() {
        List<String[]> result = new ArrayList<String[]>();
        String search = query.trim().toLowerCase(Locale.ROOT);
        for (String[] one : IcecoreProfiles.switches()) if (one[1].toLowerCase(Locale.ROOT).contains(search)) result.add(one);
        return result;
    }

    @Override
    protected int rows() {
        return open == null ? (list().size() + COLUMNS - 1) / COLUMNS + ROWS - TILE_ROWS : (mods().size() + ACROSS - 1) / ACROSS;
    }

    @Override
    protected boolean allowed(char character) {
        return typing.length() < (searching ? 40 : 24);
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
        return used;
    }

    private void search() {
        query = typing;
        scroll = 0;
    }

    @Override
    protected void commit(String text) {
        if (searching) {
            searching = false;
            query = text;
        } else if (open != null && !text.trim().isEmpty()) {
            open.name = text.trim();
            IcecoreProfiles.save();
        }
    }

    @Override
    public void draw(IcecoreMenuLayout layout, int mouseX, int mouseY, float step, int alpha) {
        searchHover = approach(searchHover, layout.searchHit(mouseX, mouseY), step);
        layout.search(query, open == null ? "Search profiles..." : "Search mods...", searching, searchHover, ICE_DEEP, alpha);
        scroll = Math.max(0, Math.min(scroll, Math.max(0, rows() - ROWS)));
        if (open == null) drawList(layout, mouseX, mouseY, step, alpha);
        else drawEditor(layout, mouseX, mouseY, step, alpha);
        scrollbar(layout, alpha);
    }

    private static float tileX(int slot) {
        return CONTENT_X + slot % COLUMNS * (CARD_W + CARD_GAP_X);
    }

    private static float tileY(int slot, float position) {
        return GRID_Y + (slot / COLUMNS - position) * (TILE_H + GAP);
    }

    private static float gearX(float x) {
        return x + CARD_W - FOOT * 2.0F - 8.0F;
    }

    private static float deleteX(float x) {
        return x + CARD_W - FOOT - 4.0F;
    }

    private void drawList(IcecoreMenuLayout layout, int mouseX, int mouseY, float step, int alpha) {
        float chipX = CONTENT_X;
        for (int index = 0; index < CHIPS.length; index++) {
            float width = layout.chipWidth(CHIPS[index], I_NONE);
            chipHover[index] = approach(chipHover[index], layout.hit(mouseX, mouseY, chipX, CHIP_Y, width, CHIP_H), step);
            layout.chip(chipX, CHIPS[index], I_NONE, index == 0, chipHover[index], ICE_DEEP, alpha);
            chipX += width + 5.0F;
        }
        layout.text("Click a profile to use it. The gear chooses its mods.", chipX + 5.0F, CHIP_Y + CHIP_H / 2.0F, 6.5F, IcecoreMenuTheme.FONT_REGULAR, alpha(MUTED, alpha));
        List<IcecoreProfiles.Profile> list = list();
        List<String[]> switches = IcecoreProfiles.switches();
        float position = position();
        int first = (int) position * COLUMNS;
        if (!inList(layout, mouseX, mouseY, GRID_Y - 1.0F, TILE_ROWS * (TILE_H + GAP) - GAP + 2.0F)) mouseX = mouseY = -9999;
        layout.clip(CONTENT_X - 2.0F, GRID_Y - 1.0F, WIDTH_ALL + 4.0F, TILE_ROWS * (TILE_H + GAP) - GAP + 2.0F);
        for (int slot = first; slot < first + (TILE_ROWS + 1) * COLUMNS && slot < list.size(); slot++) {
            IcecoreProfiles.Profile profile = list.get(slot);
            boolean used = profile == IcecoreProfiles.active;
            float x = tileX(slot), y = tileY(slot, position);
            float over = tileHover[slot % tileHover.length] = approach(tileHover[slot % tileHover.length], layout.hit(mouseX, mouseY, x, y, CARD_W, TILE_H), step);
            layout.tile(x, y, CARD_W, TILE_H, over, used ? ICE_DEEP : alpha(profile.color, (int) (90 + 130 * over)), alpha);
            layout.rect(x + 6.0F, y + 6.0F, 28.0F, 28.0F, 7.0F, alpha(profile.color, alpha));
            layout.centeredText(profile.name.substring(0, 1).toUpperCase(Locale.ROOT), x + 20.0F, y + 20.0F, 13.0F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(ink(profile.color), alpha));
            int count = 0;
            StringBuilder names = new StringBuilder();
            for (String[] one : switches) {
                if (!profile.on(one[0])) continue;
                count++;
                if (names.length() < 60) names.append(names.length() == 0 ? "" : ", ").append(one[1]);
            }
            float room = CARD_W - 46.0F;
            layout.text(layout.trim(profile.name, room, 7.5F, IcecoreMenuTheme.FONT_SEMIBOLD), x + 40.0F, y + 12.0F, 7.5F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(TEXT, alpha));
            layout.text(count == 1 ? "1 mod on" : count + " mods on", x + 40.0F, y + 21.5F, 5.5F, IcecoreMenuTheme.FONT_REGULAR, alpha(MUTED, alpha));
            layout.text(layout.trim(names.toString(), room, 5.5F, IcecoreMenuTheme.FONT_REGULAR), x + 40.0F, y + 30.0F, 5.5F, IcecoreMenuTheme.FONT_REGULAR, alpha(SECTION, alpha));
            float foot = y + TILE_H - FOOT - 4.0F;
            float bar = CARD_W - 16.0F - FOOT * 2.0F;
            boolean sure = sure(profile);
            layout.state(sure ? "Press X again" : used ? "In use" : "Use", x + 4.0F, foot, bar, FOOT, sure ? WARN : used ? ON : OFF, over, alpha);
            boolean gear = layout.hit(mouseX, mouseY, gearX(x), foot, FOOT, FOOT);
            layout.rect(gearX(x), foot, FOOT, FOOT, 5.0F, alpha(gear ? OUTLINE_HOVER : OUTLINE, alpha));
            layout.icon(I_PREFERENCES, gearX(x) + FOOT / 2.0F, foot + FOOT / 2.0F, 0.75F, alpha(gear ? TEXT : ICON, alpha));
            boolean delete = !used && layout.hit(mouseX, mouseY, deleteX(x), foot, FOOT, FOOT);
            layout.rect(deleteX(x), foot, FOOT, FOOT, 5.0F, alpha(delete || sure ? alpha(DANGER, 0x66) : used ? OUTLINE : alpha(DANGER, 0x22), alpha));
            layout.icon(I_CLOSE, deleteX(x) + FOOT / 2.0F, foot + FOOT / 2.0F, 0.7F, alpha(used ? TRACK : delete ? TEXT : RED, alpha));
        }
        IcecoreMenuTheme.unclip();
        if (list.isEmpty()) layout.text("No matching profiles", CONTENT_X + 2.0F, GRID_Y + 10.0F, 7.5F, IcecoreMenuTheme.FONT_MEDIUM, alpha(MUTED, alpha));
    }

    private boolean sure(IcecoreProfiles.Profile profile) {
        return profile == doomed && System.currentTimeMillis() - doomedAt < 3000L;
    }

    private static int ink(int color) {
        return (color >> 16 & 255) * 299 + (color >> 8 & 255) * 587 + (color & 255) * 114 > 160000 ? INK : 0xFFFFFFFF;
    }

    private static float swatchX(int index) {
        return CONTENT_X + NAME_W + 10.0F + index * SWATCH;
    }

    private float toolsX() {
        return swatchX(COLORS) + 6.0F;
    }

    private String tool(int index) {
        return index == 0 && open == IcecoreProfiles.active ? "In use" : TOOLS[index];
    }

    private void drawEditor(IcecoreMenuLayout layout, int mouseX, int mouseY, float step, int alpha) {
        float middle = CHIP_Y + CHIP_H / 2.0F;
        field(layout, CONTENT_X, middle, NAME_W, open.name, typing != null && !searching, alpha);
        for (int index = 0; index < COLORS; index++) {
            int color = IcecoreWaypointEditor.PALETTE[index];
            boolean chosen = open.color == color;
            boolean over = layout.hit(mouseX, mouseY, swatchX(index), middle - 8.0F, SWATCH, 16.0F);
            if (chosen || over) layout.rect(swatchX(index) - 1.5F, middle - 8.5F, 17.0F, 17.0F, 6.0F, alpha(chosen ? 0xFFFFFFFF : 0x88FFFFFF, alpha));
            layout.rect(swatchX(index), middle - 7.0F, 14.0F, 14.0F, 4.5F, alpha(color, alpha));
        }
        float chipX = toolsX();
        for (int index = 0; index < TOOLS.length; index++) {
            float width = layout.chipWidth(tool(index), I_NONE);
            chipHover[index] = approach(chipHover[index], layout.hit(mouseX, mouseY, chipX, CHIP_Y, width, CHIP_H), step);
            layout.chip(chipX, tool(index), I_NONE, index == 0, chipHover[index], ICE_DEEP, alpha);
            chipX += width + 4.0F;
        }
        List<String[]> mods = mods();
        float position = position();
        int first = (int) position * ACROSS;
        if (!inList(layout, mouseX, mouseY, ROW_Y, ROWS * ROW_STEP - 3.0F)) mouseX = mouseY = -9999;
        layout.clip(CONTENT_X - 2.0F, ROW_Y - 0.5F, WIDTH_ALL + 4.0F, ROWS * ROW_STEP - 2.0F);
        for (int index = first; index < first + (ROWS + 1) * ACROSS && index < mods.size(); index++) {
            String[] mod = mods.get(index);
            boolean on = open.on(mod[0]);
            float x = cellX(index), top = cellY(index, position);
            float over = cellHover[index % cellHover.length] = approach(cellHover[index % cellHover.length], layout.hit(mouseX, mouseY, x, top, CELL_W, ROW_H), step);
            layout.glass(x, top, CELL_W, ROW_H, 8.0F, over, on ? alpha(ICE_DEEP, 0xB0) : 0, alpha);
            layout.text(layout.trim(mod[1], CELL_W - 52.0F, 7.0F, IcecoreMenuTheme.FONT_MEDIUM), x + 10.0F, top + ROW_H / 2.0F, 7.0F, IcecoreMenuTheme.FONT_MEDIUM, alpha(on ? TEXT : MUTED, alpha));
            toggle(layout, x + CELL_W - 9.0F, top + ROW_H / 2.0F, on, alpha);
        }
        IcecoreMenuTheme.unclip();
        if (mods.isEmpty()) layout.text("No matching mods", CONTENT_X + 2.0F, ROW_Y + 10.0F, 7.0F, IcecoreMenuTheme.FONT_MEDIUM, alpha(MUTED, alpha));
    }

    private static float cellX(int index) {
        return CONTENT_X + index % ACROSS * (CELL_W + CELL_GAP);
    }

    private static float cellY(int index, float position) {
        return ROW_Y + (index / ACROSS - position) * ROW_STEP;
    }

    @Override
    public boolean click(IcecoreMenuLayout layout, int mouseX, int mouseY, boolean rightButton) {
        finish();
        if (layout.searchHit(mouseX, mouseY)) {
            searching = true;
            typing = query;
            return true;
        }
        return open == null ? clickList(layout, mouseX, mouseY, rightButton) : clickEditor(layout, mouseX, mouseY);
    }

    private boolean clickList(IcecoreMenuLayout layout, int mouseX, int mouseY, boolean rightButton) {
        float chipX = CONTENT_X;
        for (int index = 0; index < CHIPS.length; index++) {
            float width = layout.chipWidth(CHIPS[index], I_NONE);
            if (layout.hit(mouseX, mouseY, chipX, CHIP_Y, width, CHIP_H)) {
                edit(IcecoreProfiles.add(IcecoreProfiles.active, "New profile", index == 1), true);
                return true;
            }
            chipX += width + 5.0F;
        }
        if (!inList(layout, mouseX, mouseY, GRID_Y - 1.0F, TILE_ROWS * (TILE_H + GAP) - GAP + 2.0F)) return false;
        List<IcecoreProfiles.Profile> list = list();
        float position = position();
        int first = (int) position * COLUMNS;
        for (int slot = first; slot < first + (TILE_ROWS + 1) * COLUMNS && slot < list.size(); slot++) {
            float x = tileX(slot), y = tileY(slot, position), foot = y + TILE_H - FOOT - 4.0F;
            if (!layout.hit(mouseX, mouseY, x, y, CARD_W, TILE_H)) continue;
            IcecoreProfiles.Profile profile = list.get(slot);
            if (layout.hit(mouseX, mouseY, deleteX(x), foot, FOOT, FOOT)) {
                // Only the second press deletes, and never the one in use.
                if (sure(profile)) {
                    IcecoreProfiles.remove(profile);
                    doomed = null;
                } else if (profile != IcecoreProfiles.active) {
                    doomed = profile;
                    doomedAt = System.currentTimeMillis();
                }
            } else if (rightButton || layout.hit(mouseX, mouseY, gearX(x), foot, FOOT, FOOT)) {
                edit(profile, false);
            } else {
                doomed = null;
                IcecoreProfiles.use(profile);
            }
            return true;
        }
        return false;
    }

    private boolean clickEditor(IcecoreMenuLayout layout, int mouseX, int mouseY) {
        float middle = CHIP_Y + CHIP_H / 2.0F;
        if (layout.hit(mouseX, mouseY, CONTENT_X, middle - 8.0F, NAME_W, 16.0F)) {
            typing = open.name;
            return true;
        }
        for (int index = 0; index < COLORS; index++) {
            if (!layout.hit(mouseX, mouseY, swatchX(index), middle - 8.0F, SWATCH, 16.0F)) continue;
            open.color = IcecoreWaypointEditor.PALETTE[index];
            IcecoreProfiles.save();
            return true;
        }
        float chipX = toolsX();
        for (int index = 0; index < TOOLS.length; index++) {
            float width = layout.chipWidth(tool(index), I_NONE);
            if (layout.hit(mouseX, mouseY, chipX, CHIP_Y, width, CHIP_H)) {
                if (index == 0) IcecoreProfiles.use(open);
                else if (index == 1) edit(IcecoreProfiles.add(open, open.name + " copy", false), true);
                else IcecoreProfiles.all(open, index == 2);
                return true;
            }
            chipX += width + 4.0F;
        }
        if (!inList(layout, mouseX, mouseY, ROW_Y, ROWS * ROW_STEP - 3.0F)) return false;
        List<String[]> mods = mods();
        float position = position();
        int first = (int) position * ACROSS;
        for (int index = first; index < first + (ROWS + 1) * ACROSS && index < mods.size(); index++) {
            if (!layout.hit(mouseX, mouseY, cellX(index), cellY(index, position), CELL_W, ROW_H)) continue;
            IcecoreProfiles.flip(open, mods.get(index)[0]);
            return true;
        }
        return false;
    }
}
