package dev.icecore.client.mods;

import dev.icecore.client.ui.IcecoreMenuLayout;
import dev.icecore.client.ui.IcecoreMenuTheme;
import dev.icecore.client.ui.IcecoreValueInput;

import java.awt.Color;
import java.util.ArrayDeque;
import java.util.Deque;

import static dev.icecore.client.ui.IcecoreMenuLayout.*;

/** Draws a crosshair pixel by pixel: left button paints, right button erases, both can be held. */
final class IcecoreCrosshairEditor {
    private static final String[] TOOLS = {"Pencil", "Eraser", "Fill", "Line", "Box", "Circle", "Pick"};
    private static final int PENCIL = 0, ERASER = 1, FILL = 2, LINE = 3, BOX = 4, CIRCLE = 5, PICK = 6;
    private static final String[] MIRRORS = {"Mirror: off", "Mirror: left-right", "Mirror: up-down", "Mirror: all sides"};
    private static final int[] SIZES = {7, 9, 11, 15, 21, 25, 31};
    private static final String[] ACTIONS = {"Undo", "Redo", "Clear", "Example", "Flip left-right", "Flip up-down", "Turn", "Invert", "Move left", "Move right", "Move up", "Move down", "Copy code", "Paste code"};
    private static final String[][] EXAMPLES = {
        {"...#...", "...#...", ".......", "##...##", ".......", "...#...", "...#..."},
        {"..###..", ".#...#.", "#.....#", "#..#..#", "#.....#", ".#...#.", "..###.."},
        {"#.....#", ".#...#.", ".......", "...#...", ".......", ".#...#.", "#.....#"},
        {"##...##", "#.....#", ".......", "...#...", ".......", "#.....#", "##...##"},
        {"...#...", "..#.#..", ".#...#.", "#..#..#", ".#...#.", "..#.#..", "...#..."},
        {".##.##.", "#######", "#######", "#######", ".#####.", "..###..", "...#..."}};
    private static final float SIDE = 248.0F, TOP = 70.0F, LEFT = CONTENT_X, X = CONTENT_X + 262.0F, WIDE = CONTENT_RIGHT - X, GAP = 4.0F;
    private static final float TOOL_Y = 79.0F, OPTION_Y = 101.0F, PALETTE_Y = 116.0F, HUE_Y = 150.0F, SHADE_Y = 166.0F, ALPHA_Y = 182.0F, HEX_Y = 209.0F, ACTION_Y = 231.0F, SHOW_Y = 291.0F;
    private static final int NO_SLIDER = 0, HUE = 1, SHADE = 2, ALPHA = 3;

    private final IcecoreMods.Mod mod;
    private int tool, mirror, color = 0xFFFFFFFF, example;
    private final Deque<String> undo = new ArrayDeque<String>(), redo = new ArrayDeque<String>();
    /** The button that is painting: 0 none, 1 left, 2 right. */
    private int stroke;
    private int startX, startY, lastX, lastY;
    private int slider;
    private String message = "";
    private long messageAt;

    IcecoreCrosshairEditor(IcecoreMods.Mod mod) {
        this.mod = mod;
    }

    private int slot() {
        return mod.get("design").index();
    }

    private IcecoreCrosshair.Design design() {
        return IcecoreCrosshair.design(slot());
    }

    private void say(String text) {
        message = text;
        messageAt = System.currentTimeMillis();
    }

    private void remember() {
        undo.push(design().code());
        while (undo.size() > 60) undo.removeLast();
        redo.clear();
    }

    /** Shows what was drawn in the game and keeps it. */
    private void changed() {
        IcecoreCrosshair.changed();
        IcecoreCrosshair.save();
        if (!mod.get("shape").value().equals("Drawn") || !mod.enabled) {
            mod.get("shape").set("Drawn");
            mod.enabled = true;
            IcecoreMods.save();
        }
    }

    private float cell() {
        return SIDE / design().size;
    }

    private static int floor(float value) {
        return (int) Math.floor(value);
    }

    private int cellX(IcecoreMenuLayout layout, int mouseX) {
        return floor(((mouseX - layout.left) / layout.scale - LEFT) / cell());
    }

    private int cellY(IcecoreMenuLayout layout, int mouseY) {
        // The layout's own conversion, so this holds however the menu is stretched.
        float unit = layout.y(TOP + 1.0F) - layout.y(TOP);
        return floor((mouseY - layout.y(TOP)) / unit / cell());
    }

    // ---- Painting

    private interface Dot {
        void at(int x, int y);
    }

    private void line(int fromX, int fromY, int toX, int toY, Dot dot) {
        int steps = Math.max(Math.abs(toX - fromX), Math.abs(toY - fromY));
        for (int step = 0; step <= steps; step++) {
            float share = steps == 0 ? 0.0F : step / (float) steps;
            dot.at(Math.round(fromX + (toX - fromX) * share), Math.round(fromY + (toY - fromY) * share));
        }
    }

    private void figure(int toX, int toY, Dot dot) {
        if (tool == LINE) {
            line(startX, startY, toX, toY, dot);
        } else if (tool == BOX) {
            line(startX, startY, toX, startY, dot);
            line(startX, toY, toX, toY, dot);
            line(startX, startY, startX, toY, dot);
            line(toX, startY, toX, toY, dot);
        } else {
            // A circle around the first pixel.
            double radius = Math.sqrt((toX - startX) * (toX - startX) + (toY - startY) * (toY - startY));
            int reach = (int) Math.ceil(radius);
            for (int y = -reach; y <= reach; y++) for (int x = -reach; x <= reach; x++) if (Math.abs(Math.sqrt(x * x + y * y) - radius) < 0.5) dot.at(startX + x, startY + y);
        }
    }

    private void mirrored(int x, int y, Dot dot) {
        int last = design().size - 1;
        dot.at(x, y);
        if ((mirror & 1) != 0) dot.at(last - x, y);
        if ((mirror & 2) != 0) dot.at(x, last - y);
        if (mirror == 3) dot.at(last - x, last - y);
    }

    private int ink() {
        return stroke == 2 || tool == ERASER ? 0 : color;
    }

    private void put(int x, int y) {
        final int ink = ink();
        mirrored(x, y, (atX, atY) -> design().set(atX, atY, ink));
    }

    private void fill(int x, int y) {
        IcecoreCrosshair.Design design = design();
        int from = design.get(x, y), ink = ink();
        if (from == ink) return;
        Deque<int[]> open = new ArrayDeque<int[]>();
        open.push(new int[] {x, y});
        while (!open.isEmpty()) {
            int[] spot = open.pop();
            if (spot[0] < 0 || spot[1] < 0 || spot[0] >= design.size || spot[1] >= design.size || design.get(spot[0], spot[1]) != from) continue;
            design.set(spot[0], spot[1], ink);
            open.push(new int[] {spot[0] + 1, spot[1]});
            open.push(new int[] {spot[0] - 1, spot[1]});
            open.push(new int[] {spot[0], spot[1] + 1});
            open.push(new int[] {spot[0], spot[1] - 1});
        }
    }

    private boolean figures() {
        return tool == LINE || tool == BOX || tool == CIRCLE;
    }

    private void begin(int x, int y, boolean rightButton) {
        if (tool == PICK && !rightButton) {
            int picked = design().get(x, y);
            if (picked >>> 24 != 0) {
                color = picked;
                tool = PENCIL;
            }
            return;
        }
        remember();
        stroke = rightButton ? 2 : 1;
        startX = lastX = x;
        startY = lastY = y;
        if (tool == FILL) {
            fill(x, y);
            stroke = 0;
            changed();
        } else if (!figures()) {
            put(x, y);
            IcecoreCrosshair.changed();
        }
    }

    /** Once per picture: continues what the held button does. */
    private void drag(IcecoreMenuLayout layout, int mouseX, int mouseY) {
        if (slider != NO_SLIDER) {
            if (IcecoreHud.mouseDown(1)) slide(layout, mouseX);
            else slider = NO_SLIDER;
        }
        if (stroke == 0) return;
        int x = cellX(layout, mouseX), y = cellY(layout, mouseY);
        if (IcecoreHud.mouseDown(stroke)) {
            if (!figures() && (x != lastX || y != lastY)) {
                line(lastX, lastY, x, y, this::put);
                IcecoreCrosshair.changed();
            }
            lastX = x;
            lastY = y;
            return;
        }
        if (figures()) figure(lastX, lastY, this::put);
        finishStroke();
    }

    private void finishStroke() {
        stroke = 0;
        changed();
    }

    /** The page is left. */
    void close() {
        if (stroke != 0) finishStroke();
        slider = NO_SLIDER;
    }

    // ---- Colour

    private void slide(IcecoreMenuLayout layout, int mouseX) {
        float along = Math.max(0.0F, Math.min(1.0F, ((mouseX - layout.left) / layout.scale - X) / WIDE));
        float[] hsb = Color.RGBtoHSB(color >> 16 & 255, color >> 8 & 255, color & 255, null);
        int alpha = color >>> 24;
        int next = color;
        if (slider == HUE) {
            float shade = IcecoreWaypointEditor.shade(hsb);
            next = IcecoreWaypointEditor.at(Math.min(0.999F, along), hsb[1] < 0.02F || shade > 0.97F ? 0.5F : shade);
        } else if (slider == SHADE) {
            next = IcecoreWaypointEditor.at(hsb[0], Math.max(0.01F, Math.min(0.98F, along)));
        } else {
            alpha = Math.max(10, Math.round(along * 255.0F));
        }
        color = alpha << 24 | next & 0xFFFFFF;
    }

    // ---- Picture

    private static float half(float count) {
        return (WIDE - GAP * (count - 1.0F)) / count;
    }

    private static void button(IcecoreMenuLayout layout, int mouseX, int mouseY, String text, float x, float center, float width, boolean active, int alpha) {
        IcecoreWaypointEditor.button(layout, mouseX, mouseY, layout.trim(text, width - 4.0F, 6.0F, IcecoreMenuTheme.FONT_SEMIBOLD), x, center, width, 17.0F, active ? ICE_DEEP : 0, active ? INK : TEXT, 6.0F, alpha);
    }

    void draw(IcecoreMenuLayout layout, int mouseX, int mouseY, int alpha) {
        drag(layout, mouseX, mouseY);
        IcecoreCrosshair.Design design = design();
        float cell = cell();
        boolean fresh = System.currentTimeMillis() - messageAt < 3000L;
        layout.text(fresh ? message : "Left button draws, right button erases. Hold to draw lines.", LEFT + 2.0F, CHIP_Y + CHIP_H / 2.0F, 6.5F, IcecoreMenuTheme.FONT_REGULAR, alpha(fresh ? ICE : MUTED, alpha));
        layout.rect(LEFT - 1.0F, TOP - 1.0F, SIDE + 2.0F, SIDE + 2.0F, 0.0F, alpha(OUTLINE_HOVER, alpha));
        layout.rect(LEFT, TOP, SIDE, SIDE, 0.0F, alpha(BASE, alpha));
        for (int y = 0; y < design.size; y++) {
            for (int x = 0; x < design.size; ) {
                int paint = design.get(x, y), end = x;
                while (end < design.size && design.get(end, y) == paint) end++;
                if (paint >>> 24 != 0) layout.rect(LEFT + x * cell, TOP + y * cell, (end - x) * cell, cell, 0.0F, alpha(paint, alpha));
                x = end;
            }
        }
        if (stroke != 0 && figures()) {
            final int ink = ink() == 0 ? 0x66EF5B72 : color;
            final float side = cell;
            final int size = design.size;
            figure(lastX, lastY, (x, y) -> mirrored(x, y, (atX, atY) -> {
                if (atX >= 0 && atY >= 0 && atX < size && atY < size) layout.rect(LEFT + atX * side, TOP + atY * side, side, side, 0.0F, alpha(ink, alpha));
            }));
        }
        for (int line = 1; line < design.size; line++) {
            layout.rect(LEFT + line * cell - 0.2F, TOP, 0.4F, SIDE, 0.0F, alpha(0xFFFFFFFF, alpha * 28 / 255));
            layout.rect(LEFT, TOP + line * cell - 0.2F, SIDE, 0.4F, 0.0F, alpha(0xFFFFFFFF, alpha * 28 / 255));
        }
        // The pixel in the middle is where you aim.
        float middle = design.size / 2 * cell;
        frame(layout, LEFT + middle, TOP + middle, cell, alpha(ICE, alpha * 150 / 255));
        int x = cellX(layout, mouseX), y = cellY(layout, mouseY);
        if (layout.hit(mouseX, mouseY, LEFT, TOP, SIDE, SIDE)) frame(layout, LEFT + x * cell, TOP + y * cell, cell, alpha(0xFFFFFFFF, alpha));

        float width = half(7.0F);
        for (int index = 0; index < TOOLS.length; index++) button(layout, mouseX, mouseY, TOOLS[index], X + index * (width + GAP), TOOL_Y, width, tool == index, alpha);
        width = half(3.0F);
        button(layout, mouseX, mouseY, "Drawing " + (slot() + 1) + " of " + IcecoreCrosshair.SLOTS, X, OPTION_Y, width, false, alpha);
        button(layout, mouseX, mouseY, "Grid: " + design.size + " x " + design.size, X + width + GAP, OPTION_Y, width, false, alpha);
        button(layout, mouseX, mouseY, MIRRORS[mirror], X + (width + GAP) * 2.0F, OPTION_Y, width, mirror != 0, alpha);

        float step = WIDE / 14.0F;
        for (int index = 0; index < 28; index++) {
            int paint = IcecoreWaypointEditor.PALETTE[index];
            float left = X + index % 14 * step, top = PALETTE_Y + index / 14 * 15.0F;
            if ((paint & 0xFFFFFF) == (color & 0xFFFFFF)) layout.rect(left - 1.2F, top - 1.2F, step - 1.0F, 14.4F, 4.5F, alpha(0xFFFFFFFF, alpha));
            layout.rect(left, top, step - 3.4F, 12.0F, 3.5F, alpha(paint, alpha));
        }
        float[] hsb = Color.RGBtoHSB(color >> 16 & 255, color >> 8 & 255, color & 255, null);
        for (int part = 0; part < 12; part++) {
            IcecoreWaypointEditor.gradient(layout, X + part * WIDE / 12.0F, HUE_Y, WIDE / 12.0F + 0.2F, 10.0F, 0.0F, IcecoreWaypointEditor.at(part / 12.0F, 0.5F), IcecoreWaypointEditor.at((part + 1) / 12.0F, 0.5F), false, alpha);
        }
        IcecoreWaypointEditor.knob(layout, X + hsb[0] * WIDE, HUE_Y, alpha);
        IcecoreWaypointEditor.gradient(layout, X, SHADE_Y, WIDE / 2.0F + 0.2F, 10.0F, 0.0F, 0xFFFFFFFF, IcecoreWaypointEditor.at(hsb[0], 0.5F), false, alpha);
        IcecoreWaypointEditor.gradient(layout, X + WIDE / 2.0F, SHADE_Y, WIDE / 2.0F, 10.0F, 0.0F, IcecoreWaypointEditor.at(hsb[0], 0.5F), 0xFF000000, false, alpha);
        IcecoreWaypointEditor.knob(layout, X + IcecoreWaypointEditor.shade(hsb) * WIDE, SHADE_Y, alpha);
        IcecoreWaypointEditor.gradient(layout, X, ALPHA_Y, WIDE, 10.0F, 0.0F, 0xFF16283A, 0xFF000000 | color, false, alpha);
        IcecoreWaypointEditor.knob(layout, X + (color >>> 24) / 255.0F * WIDE, ALPHA_Y, alpha);
        layout.rect(X, HEX_Y - 8.5F, 24.0F, 17.0F, 5.0F, alpha(color, alpha));
        button(layout, mouseX, mouseY, IcecoreValueInput.show("crosshairhex", String.format("#%06X", color & 0xFFFFFF)), X + 30.0F, HEX_Y, 80.0F, IcecoreValueInput.editing("crosshairhex"), alpha);
        layout.text("Opacity " + Math.round((color >>> 24) * 100.0F / 255.0F) + "%", X + 118.0F, HEX_Y, 6.5F, IcecoreMenuTheme.FONT_REGULAR, alpha(MUTED, alpha));

        width = half(5.0F);
        for (int index = 0; index < ACTIONS.length; index++) button(layout, mouseX, mouseY, ACTIONS[index], X + index % 5 * (width + GAP), ACTION_Y + index / 5 * 20.0F, width, false, alpha);
        int[] grounds = {0xFF0B1A29, 0xFF6FB2E8, 0xFF4F8A3A, 0xFFDCE6EE};
        width = half(4.0F);
        for (int index = 0; index < grounds.length; index++) {
            float left = X + index * (width + GAP);
            layout.rect(left, SHOW_Y, width, 27.0F, 5.0F, alpha(grounds[index], alpha));
            final float centerX = left + width / 2.0F;
            IcecoreCrosshair.preview(mod, 1.0F, 25.0F, (l, t, r, b, paint) -> layout.rect(centerX + l, SHOW_Y + 13.5F + t, r - l, b - t, 0.0F, alpha(paint, alpha)));
        }
    }

    private static void frame(IcecoreMenuLayout layout, float x, float y, float side, int color) {
        layout.rect(x, y, side, 0.8F, 0.0F, color);
        layout.rect(x, y + side - 0.8F, side, 0.8F, 0.0F, color);
        layout.rect(x, y, 0.8F, side, 0.0F, color);
        layout.rect(x + side - 0.8F, y, 0.8F, side, 0.0F, color);
    }

    /** True when a button was pressed; painting stays silent. */
    boolean click(IcecoreMenuLayout layout, int mouseX, int mouseY, boolean rightButton) {
        if (stroke != 0) finishStroke();
        if (layout.hit(mouseX, mouseY, LEFT, TOP, SIDE, SIDE)) {
            begin(cellX(layout, mouseX), cellY(layout, mouseY), rightButton);
            return false;
        }
        int direction = rightButton ? -1 : 1;
        float width = half(7.0F);
        for (int index = 0; index < TOOLS.length; index++) {
            if (!layout.hit(mouseX, mouseY, X + index * (width + GAP), TOOL_Y - 8.5F, width, 17.0F)) continue;
            tool = index;
            return true;
        }
        width = half(3.0F);
        for (int index = 0; index < 3; index++) {
            if (!layout.hit(mouseX, mouseY, X + index * (width + GAP), OPTION_Y - 8.5F, width, 17.0F)) continue;
            if (index == 0) {
                mod.get("design").cycle(direction);
                undo.clear();
                redo.clear();
                IcecoreMods.save();
            } else if (index == 1) {
                int current = 0;
                for (int size = 0; size < SIZES.length; size++) if (SIZES[size] <= design().size) current = size;
                remember();
                design().resize(SIZES[Math.floorMod(current + direction, SIZES.length)]);
                changed();
            } else {
                mirror = Math.floorMod(mirror + direction, MIRRORS.length);
            }
            return true;
        }
        float step = WIDE / 14.0F;
        for (int index = 0; index < 28; index++) {
            if (!layout.hit(mouseX, mouseY, X + index % 14 * step, PALETTE_Y + index / 14 * 15.0F, step - 1.0F, 14.0F)) continue;
            color = color & 0xFF000000 | IcecoreWaypointEditor.PALETTE[index] & 0xFFFFFF;
            return true;
        }
        float[] sliders = {HUE_Y, SHADE_Y, ALPHA_Y};
        for (int index = 0; index < 3; index++) {
            if (!layout.hit(mouseX, mouseY, X - 3.0F, sliders[index] - 2.0F, WIDE + 6.0F, 14.0F)) continue;
            slider = index + 1;
            slide(layout, mouseX);
            return true;
        }
        if (layout.hit(mouseX, mouseY, X + 30.0F, HEX_Y - 8.5F, 80.0F, 17.0F)) {
            IcecoreValueInput.start("crosshairhex", String.format("%06X", color & 0xFFFFFF), text -> color = color & 0xFF000000 | IcecoreValueInput.color(text, color) & 0xFFFFFF);
            return true;
        }
        width = half(5.0F);
        for (int index = 0; index < ACTIONS.length; index++) {
            if (!layout.hit(mouseX, mouseY, X + index % 5 * (width + GAP), ACTION_Y + index / 5 * 20.0F - 8.5F, width, 17.0F)) continue;
            act(index);
            return true;
        }
        return false;
    }

    private void act(int action) {
        if (action < 2) {
            Deque<String> from = action == 0 ? undo : redo, to = action == 0 ? redo : undo;
            if (from.isEmpty()) return;
            to.push(design().code());
            IcecoreCrosshair.replace(slot(), IcecoreCrosshair.Design.read(from.pop()));
            changed();
            return;
        }
        if (action == 12) {
            IcecoreHud.clipboard(design().code());
            say("Code copied. Send it to a friend.");
            return;
        }
        if (action == 13) {
            IcecoreCrosshair.Design read = IcecoreCrosshair.Design.read(IcecoreHud.clipboard());
            if (read == null) {
                say("There is no crosshair code in your clipboard.");
                return;
            }
            remember();
            IcecoreCrosshair.replace(slot(), read);
            changed();
            say("Code pasted.");
            return;
        }
        remember();
        IcecoreCrosshair.Design old = IcecoreCrosshair.Design.read(design().code());
        IcecoreCrosshair.Design design = design();
        int last = design.size - 1;
        if (action == 2 || action == 3) java.util.Arrays.fill(design.pixels, 0);
        if (action == 3) {
            String[] rows = EXAMPLES[example++ % EXAMPLES.length];
            int move = (design.size - 7) / 2;
            for (int y = 0; y < 7; y++) for (int x = 0; x < 7; x++) if (rows[y].charAt(x) == '#') design.set(x + move, y + move, color);
        }
        for (int y = 0; y <= last && action > 3; y++) {
            for (int x = 0; x <= last; x++) {
                int value;
                switch (action) {
                    case 4: value = old.get(last - x, y); break;
                    case 5: value = old.get(x, last - y); break;
                    case 6: value = old.get(y, last - x); break;
                    case 7: value = old.get(x, y) >>> 24 == 0 ? color : 0; break;
                    case 8: value = old.get(x + 1, y); break;
                    case 9: value = old.get(x - 1, y); break;
                    case 10: value = old.get(x, y + 1); break;
                    default: value = old.get(x, y - 1); break;
                }
                design.set(x, y, value);
            }
        }
        changed();
    }
}
