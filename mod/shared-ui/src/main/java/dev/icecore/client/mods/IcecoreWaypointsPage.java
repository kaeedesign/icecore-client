package dev.icecore.client.mods;

import dev.icecore.client.ui.IcecoreMenuLayout;
import dev.icecore.client.ui.IcecoreMenuTheme;
import dev.icecore.client.ui.IcecorePage;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

import static dev.icecore.client.ui.IcecoreMenuLayout.*;

/** Every waypoint as a tile: search, filter, sort, show, hide, edit and delete them. */
public final class IcecoreWaypointsPage extends IcecorePage {
    private static final float TILE_H = 60.0F;
    private static final float GAP = 8.0F;
    private static final int TILE_ROWS = 4;
    private static final float FOOT = 16.0F;
    private static final int CHIPS = 6;
    private static final String[] SORTS = {"Newest first", "Nearest first", "By name"};
    private final float[] chipHover = new float[CHIPS];
    private final float[] tileHover = new float[(TILE_ROWS + 1) * COLUMNS];
    private float searchHover;
    private boolean searching;
    private String query = "";
    /** Empty shows all of them. */
    private String world = "";
    private String dimension = "";
    private int sort;
    /** The waypoint whose delete button was pressed once. */
    private IcecoreWaypoints.Waypoint doomed;
    private long doomedAt;
    /** The open form; null shows the list. */
    private IcecoreWaypointEditor editor;
    private static boolean requested;
    private static IcecoreHud.Game closing;
    private static long keyAt;

    @Override
    public boolean typed(char character) {
        if (System.currentTimeMillis() - keyAt < 400L) return true;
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

    /** Opens the menu with the form for a new waypoint; saving or cancelling closes the menu again. */
    static void form(IcecoreHud.Game game) {
        requested = true;
        keyAt = System.currentTimeMillis();
        closing = game;
        game.openMenu();
    }

    /** True when the menu was opened for the form. */
    public static boolean requested() {
        return requested;
    }

    @Override
    public void opened() {
        super.opened();
        editor = null;
        doomed = null;
        searching = false;
        query = world = dimension = "";
        if (requested) start(IcecoreWaypoints.create(null), true);
        else closing = null;
        requested = false;
    }

    private void start(IcecoreWaypoints.Waypoint point, boolean fresh) {
        if (point == null) return;
        if (fresh) point.icon = IcecoreWaypoints.INITIALS;
        editor = new IcecoreWaypointEditor(point, fresh);
        if (!fresh) return;
        editor.field = IcecoreWaypointEditor.NAME;
        typing = editor.draft.name;
    }

    @Override
    public boolean canGoBack() {
        return editor != null;
    }

    @Override
    public boolean back() {
        if (editor == null) return false;
        typing = null;
        editor = null;
        if (closing != null) closing.closeMenu();
        closing = null;
        return true;
    }

    @Override
    public String title() {
        return editor == null ? "Waypoints" : editor.title();
    }

    private String chip(int index) {
        switch (index) {
            case 0: return "+ Add here";
            case 1: return world.isEmpty() ? "All worlds" : world.length() > 16 ? world.substring(0, 15) + "…" : world;
            case 2: return dimension.isEmpty() ? "All dimensions" : dimension;
            case 3: return SORTS[sort];
            case 4: return allShown() ? "Hide these" : "Show these";
            default: return IcecoreMods.WAYPOINTS.enabled ? "Settings" : "Waypoints are off";
        }
    }

    private boolean allShown() {
        for (IcecoreWaypoints.Waypoint point : list()) if (!point.shown) return false;
        return true;
    }

    private static String dimension(IcecoreWaypoints.Waypoint point) {
        return IcecoreWaypointEditor.dimension(point.dimension);
    }

    /** The next name after this one; "" stands for all. */
    private static String next(List<String> names, String current, int direction) {
        Collections.sort(names);
        names.add(0, "");
        return names.get(Math.floorMod(Math.max(0, names.indexOf(current)) + direction, names.size()));
    }

    private List<IcecoreWaypoints.Waypoint> list() {
        List<IcecoreWaypoints.Waypoint> result = new ArrayList<IcecoreWaypoints.Waypoint>();
        String search = query.trim().toLowerCase(Locale.ROOT);
        for (IcecoreWaypoints.Waypoint point : IcecoreWaypoints.ALL) {
            if (!world.isEmpty() && !point.world.equals(world) || !dimension.isEmpty() && !dimension(point).equals(dimension)) continue;
            if ((point.name + " " + point.world + " " + dimension(point) + " " + place(point)).toLowerCase(Locale.ROOT).contains(search)) result.add(point);
        }
        if (sort == 1) Collections.sort(result, (first, second) -> Integer.compare(far(first), far(second)));
        if (sort == 2) Collections.sort(result, (first, second) -> first.name.compareToIgnoreCase(second.name));
        return result;
    }

    /** Other worlds and dimensions come last. */
    private static int far(IcecoreWaypoints.Waypoint point) {
        return IcecoreWaypoints.here(point) ? IcecoreWaypoints.distance(point) : Integer.MAX_VALUE;
    }

    private static int lines(int count) {
        return (count + COLUMNS - 1) / COLUMNS + ROWS - TILE_ROWS;
    }

    @Override
    protected int rows() {
        return editor != null ? 0 : lines(list().size());
    }

    @Override
    protected boolean allowed(char character) {
        return editor != null ? editor.allowed(character, typing) : typing.length() < 40;
    }

    @Override
    protected void commit(String text) {
        if (editor != null) {
            editor.commit(text);
            return;
        }
        searching = false;
        query = text;
    }

    private static String place(IcecoreWaypoints.Waypoint point) {
        return point.x + ", " + point.y + ", " + point.z;
    }

    private static float tileX(int slot) {
        return CONTENT_X + slot % COLUMNS * (CARD_W + CARD_GAP_X);
    }

    private static float tileY(int slot, float position) {
        return GRID_Y + (slot / COLUMNS - position) * (TILE_H + GAP);
    }

    @Override
    public void draw(IcecoreMenuLayout layout, int mouseX, int mouseY, float step, int alpha) {
        if (editor != null) {
            editor.draw(layout, mouseX, mouseY, typing, alpha);
            return;
        }
        searchHover = approach(searchHover, layout.searchHit(mouseX, mouseY), step);
        layout.search(query, "Search waypoints...", searching, searchHover, ICE_DEEP, alpha);
        float chipX = CONTENT_X;
        for (int index = 0; index < CHIPS; index++) {
            float width = layout.chipWidth(chip(index), I_NONE);
            chipHover[index] = approach(chipHover[index], layout.hit(mouseX, mouseY, chipX, CHIP_Y, width, CHIP_H), step);
            layout.chip(chipX, chip(index), I_NONE, index == 0 || index == 1 && !world.isEmpty() || index == 2 && !dimension.isEmpty(), chipHover[index], index == 5 && !IcecoreMods.WAYPOINTS.enabled ? RED : ICE_DEEP, alpha);
            chipX += width + 5.0F;
        }
        List<IcecoreWaypoints.Waypoint> list = list();
        scroll = Math.max(0, Math.min(scroll, Math.max(0, lines(list.size()) - ROWS)));
        float position = position();
        int first = (int) position * COLUMNS;
        if (!inList(layout, mouseX, mouseY, GRID_Y - 1.0F, TILE_ROWS * (TILE_H + GAP) - GAP + 2.0F)) mouseX = mouseY = -9999;
        layout.clip(CONTENT_X - 2.0F, GRID_Y - 1.0F, WIDTH_ALL + 4.0F, TILE_ROWS * (TILE_H + GAP) - GAP + 2.0F);
        for (int slot = first; slot < first + (TILE_ROWS + 1) * COLUMNS && slot < list.size(); slot++) {
            IcecoreWaypoints.Waypoint point = list.get(slot);
            float x = tileX(slot), y = tileY(slot, position);
            float over = tileHover[slot % tileHover.length] = approach(tileHover[slot % tileHover.length], layout.hit(mouseX, mouseY, x, y, CARD_W, TILE_H), step);
            layout.tile(x, y, CARD_W, TILE_H, over, alpha(point.color, (int) ((point.shown ? 140 : 60) + 115 * over)), alpha);
            IcecoreWaypointEditor.marker(layout, point, x + 19.0F, y + 20.0F, 1.1F, point.shown ? alpha : alpha * 2 / 5);
            float room = CARD_W - 46.0F;
            layout.text(layout.trim(point.name, room, 7.5F, IcecoreMenuTheme.FONT_SEMIBOLD), x + 40.0F, y + 12.0F, 7.5F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(point.shown ? TEXT : MUTED, alpha));
            layout.text(layout.trim(place(point), room, 5.5F, IcecoreMenuTheme.FONT_REGULAR), x + 40.0F, y + 21.5F, 5.5F, IcecoreMenuTheme.FONT_REGULAR, alpha(MUTED, alpha));
            String where = dimension(point) + "  ·  " + (IcecoreWaypoints.here(point) ? IcecoreWaypoints.distance(point) + " m" : point.world);
            layout.text(layout.trim(where, room, 5.5F, IcecoreMenuTheme.FONT_REGULAR), x + 40.0F, y + 30.0F, 5.5F, IcecoreMenuTheme.FONT_REGULAR, alpha(SECTION, alpha));
            float foot = y + TILE_H - FOOT - 4.0F;
            float bar = CARD_W - 16.0F - FOOT * 2.0F;
            boolean sure = point == doomed && System.currentTimeMillis() - doomedAt < 3000L;
            layout.state(sure ? "Press X again" : point.shown ? "Shown" : "Hidden", x + 4.0F, foot, bar, FOOT, sure ? WARN : point.shown ? ON : OFF, over, alpha);
            boolean gear = layout.hit(mouseX, mouseY, gearX(x), foot, FOOT, FOOT);
            layout.rect(gearX(x), foot, FOOT, FOOT, 5.0F, alpha(gear ? OUTLINE_HOVER : OUTLINE, alpha));
            layout.icon(I_PREFERENCES, gearX(x) + FOOT / 2.0F, foot + FOOT / 2.0F, 0.75F, alpha(gear ? TEXT : ICON, alpha));
            boolean delete = layout.hit(mouseX, mouseY, deleteX(x), foot, FOOT, FOOT);
            layout.rect(deleteX(x), foot, FOOT, FOOT, 5.0F, alpha(delete || sure ? alpha(DANGER, 0x66) : alpha(DANGER, 0x22), alpha));
            layout.icon(I_CLOSE, deleteX(x) + FOOT / 2.0F, foot + FOOT / 2.0F, 0.7F, alpha(delete ? TEXT : RED, alpha));
        }
        IcecoreMenuTheme.unclip();
        if (list.isEmpty()) {
            String text = !IcecoreWaypoints.ALL.isEmpty() ? "No matching waypoints" : IcecoreWaypoints.inWorld() ? "No waypoints yet. Press \"+ Add here\" to mark where you stand." : "Join a world to add waypoints.";
            layout.text(text, CONTENT_X + 2.0F, GRID_Y + 10.0F, 7.5F, IcecoreMenuTheme.FONT_MEDIUM, alpha(MUTED, alpha));
        }
        scrollbar(layout, alpha);
    }

    private static float gearX(float x) {
        return x + CARD_W - FOOT * 2.0F - 8.0F;
    }

    private static float deleteX(float x) {
        return x + CARD_W - FOOT - 4.0F;
    }

    private void press(int chip, int direction) {
        if (chip == 0) {
            start(IcecoreWaypoints.create(null), true);
        } else if (chip == 1 || chip == 2) {
            List<String> names = new ArrayList<String>();
            for (IcecoreWaypoints.Waypoint point : IcecoreWaypoints.ALL) {
                String name = chip == 1 ? point.world : dimension(point);
                if (!name.isEmpty() && !names.contains(name)) names.add(name);
            }
            if (chip == 1) world = next(names, world, direction);
            else dimension = next(names, dimension, direction);
        } else if (chip == 3) {
            sort = Math.floorMod(sort + direction, SORTS.length);
        } else if (chip == 4) {
            boolean show = !allShown();
            for (IcecoreWaypoints.Waypoint point : list()) point.shown = show;
            IcecoreWaypoints.save();
        } else {
            IcecoreModsPage.request(IcecoreMods.WAYPOINTS);
        }
        scroll = 0;
    }

    @Override
    public boolean click(IcecoreMenuLayout layout, int mouseX, int mouseY, boolean rightButton) {
        finish();
        if (editor != null) {
            int result = editor.click(layout, mouseX, mouseY, rightButton);
            if (result == IcecoreWaypointEditor.TYPE) typing = editor.text(editor.field);
            if (result == IcecoreWaypointEditor.CLOSE) back();
            return result != IcecoreWaypointEditor.IGNORED;
        }
        if (layout.searchHit(mouseX, mouseY)) {
            searching = true;
            typing = query;
            return true;
        }
        float chipX = CONTENT_X;
        for (int index = 0; index < CHIPS; index++) {
            float width = layout.chipWidth(chip(index), I_NONE);
            if (layout.hit(mouseX, mouseY, chipX, CHIP_Y, width, CHIP_H)) {
                press(index, rightButton ? -1 : 1);
                return true;
            }
            chipX += width + 5.0F;
        }
        List<IcecoreWaypoints.Waypoint> list = list();
        if (!inList(layout, mouseX, mouseY, GRID_Y - 1.0F, TILE_ROWS * (TILE_H + GAP) - GAP + 2.0F)) return false;
        float position = position();
        int first = (int) position * COLUMNS;
        for (int slot = first; slot < first + (TILE_ROWS + 1) * COLUMNS && slot < list.size(); slot++) {
            float x = tileX(slot), y = tileY(slot, position), foot = y + TILE_H - FOOT - 4.0F;
            if (!layout.hit(mouseX, mouseY, x, y, CARD_W, TILE_H)) continue;
            IcecoreWaypoints.Waypoint point = list.get(slot);
            if (layout.hit(mouseX, mouseY, deleteX(x), foot, FOOT, FOOT)) {
                // Only the second press deletes.
                if (point == doomed && System.currentTimeMillis() - doomedAt < 3000L) {
                    IcecoreWaypoints.ALL.remove(point);
                    IcecoreWaypoints.save();
                    doomed = null;
                } else {
                    doomed = point;
                    doomedAt = System.currentTimeMillis();
                }
            } else if (!rightButton && layout.hit(mouseX, mouseY, x + 4.0F, foot, CARD_W - 16.0F - FOOT * 2.0F, FOOT)) {
                point.shown = !point.shown;
                IcecoreWaypoints.save();
            } else {
                start(point, false);
            }
            return true;
        }
        return false;
    }
}
