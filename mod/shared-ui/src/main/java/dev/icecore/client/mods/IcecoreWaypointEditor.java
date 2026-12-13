package dev.icecore.client.mods;

import dev.icecore.client.ui.IcecoreMenuLayout;
import dev.icecore.client.ui.IcecoreMenuTheme;

import java.awt.Color;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import static dev.icecore.client.ui.IcecoreMenuLayout.*;

/** The form for a new or an existing waypoint. Works on a copy, so Cancel really changes nothing. */
final class IcecoreWaypointEditor {
    static final int NONE = 0, NAME = 1, INITIALS = 2, X = 3, Y = 4, Z = 5, HEX = 6, SIZE = 7;
    static final int[] PALETTE = {
        0xFFEF4B4B, 0xFFFF7A1A, 0xFFFFC23D, 0xFF3FAE5A, 0xFF16A596, 0xFF1193FF, 0xFF4067E0, 0xFF9450C8, 0xFFDC3F9E, 0xFFFFFFFF, 0xFFB4B8C2, 0xFF646A73, 0xFF94704C, 0xFF9AD82E,
        0xFF7CE0FF, 0xFFF7B4D4, 0xFF55B8F5, 0xFF25C2A0, 0xFF7CFC6B, 0xFFFFD34D, 0xFFFF9D3F, 0xFFEF5B72, 0xFFE07BFF, 0xFF8A5A34, 0xFFB32E2E, 0xFF62831A, 0xFF3D46B0, 0xFF202226};
    private static final float LEFT = CONTENT_X, WIDE = 360.0F, RIGHT = CONTENT_X + 374.0F, RIGHT_W = CONTENT_RIGHT - RIGHT;
    private static final float ROW1 = 67.0F, ROW2 = 110.0F, SWATCH_Y = 139.0F, SWATCH_STEP = WIDE / 14.0F, HUE_Y = 181.0F, SHADE_Y = 198.0F, ROW3 = 227.0F, ROW4 = 257.0F, BUTTON_Y = 284.0F;

    private final IcecoreWaypoints.Waypoint target;
    final IcecoreWaypoints.Waypoint draft = new IcecoreWaypoints.Waypoint();
    private final boolean fresh;
    /** The field in use; the page keeps the typed text. */
    int field = NONE;
    /** The colour bar that is being dragged: 1 hue, 2 shade. */
    private int dragged;

    IcecoreWaypointEditor(IcecoreWaypoints.Waypoint point, boolean fresh) {
        target = point;
        this.fresh = fresh;
        draft.copy(point);
    }

    String title() {
        return fresh ? "New waypoint" : "Edit waypoint";
    }

    String text(int which) {
        switch (which) {
            case NAME: return draft.name;
            case INITIALS: return draft.initials();
            case X: return Integer.toString(draft.x);
            case Y: return Integer.toString(draft.y);
            case Z: return Integer.toString(draft.z);
            case SIZE: return draft.size + "%";
            default: return String.format("#%06X", draft.color & 0xFFFFFF);
        }
    }

    boolean allowed(char character, String typing) {
        if (field == NAME) return typing.length() < 40;
        if (field == INITIALS) return typing.length() < 3 && character != ' ';
        if (field == SIZE) return typing.length() < 4 && (character >= '0' && character <= '9' || character == '%');
        if (field == HEX) return typing.length() < 7 && (character == '#' || Character.digit(character, 16) >= 0);
        return typing.length() < 9 && (character >= '0' && character <= '9' || character == '-' && typing.isEmpty());
    }

    void commit(String text) {
        int which = field;
        field = NONE;
        text = text.trim();
        if (which == NAME && !text.isEmpty()) draft.name = text;
        if (which == INITIALS) draft.letters = text.equalsIgnoreCase(draft.initials()) && draft.letters.isEmpty() ? "" : text;
        if (which == HEX) draft.color = dev.icecore.client.ui.IcecoreValueInput.color(text, draft.color);
        if (which != SIZE && (which < X || which > Z)) return;
        try {
            int number = Integer.parseInt(text.replace("%", ""));
            if (which == SIZE) draft.size = Math.max(10, Math.min(500, number));
            else if (which == X) draft.x = number;
            else if (which == Y) draft.y = number;
            else draft.z = number;
        } catch (NumberFormatException ignored) {
            // Keeps the old number.
        }
    }

    private static float[] box(int which) {
        switch (which) {
            case NAME: return new float[] {LEFT, ROW1, 206.0F};
            case INITIALS: return new float[] {LEFT + 290.0F, ROW1, 70.0F};
            case X: return new float[] {LEFT, ROW2, 116.0F};
            case Y: return new float[] {LEFT + 122.0F, ROW2, 116.0F};
            case Z: return new float[] {LEFT + 244.0F, ROW2, 116.0F};
            case SIZE: return new float[] {LEFT + WIDE - 70.0F, ROW4, 70.0F};
            default: return new float[] {LEFT + 30.0F, ROW3, 110.0F};
        }
    }

    private static void label(IcecoreMenuLayout layout, String text, float x, float y, int alpha) {
        layout.text(text, x + 1.0F, y, 6.0F, IcecoreMenuTheme.FONT_MEDIUM, alpha(MUTED, alpha));
    }

    private static void button(IcecoreMenuLayout layout, int mouseX, int mouseY, String text, float x, float center, float width, float height, int fill, int ink, int alpha) {
        button(layout, mouseX, mouseY, text, x, center, width, height, fill, ink, 7.0F, alpha);
    }

    static void button(IcecoreMenuLayout layout, int mouseX, int mouseY, String text, float x, float center, float width, float height, int fill, int ink, float size, int alpha) {
        boolean over = layout.hit(mouseX, mouseY, x, center - height / 2.0F, width, height);
        if (fill == 0) layout.glass(x, center - height / 2.0F, width, height, 6.5F, over ? 1.0F : 0.0F, 0, alpha);
        else layout.rect(x, center - height / 2.0F, width, height, 6.5F, alpha(over ? mix(fill, 0xFFFFFFFF, 0.15F) : fill, alpha));
        layout.centeredText(text, x + width / 2.0F, center, size, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(ink, alpha));
    }

    private float[] hsb() {
        return Color.RGBtoHSB(draft.color >> 16 & 255, draft.color >> 8 & 255, draft.color & 255, null);
    }

    /** 0 is white, 0.5 the pure colour, 1 black. */
    static float shade(float[] hsb) {
        return hsb[2] < 0.995F ? 1.0F - hsb[2] / 2.0F : hsb[1] / 2.0F;
    }

    static int at(float hue, float shade) {
        return 0xFF000000 | Color.HSBtoRGB(hue, Math.min(1.0F, shade * 2.0F), Math.min(1.0F, (1.0F - shade) * 2.0F));
    }

    static void knob(IcecoreMenuLayout layout, float x, float y, int alpha) {
        layout.rect(x - 2.5F, y - 2.0F, 5.0F, 14.0F, 2.5F, alpha(BASE, alpha));
        layout.rect(x - 1.5F, y - 1.0F, 3.0F, 12.0F, 1.5F, alpha(0xFFFFFFFF, alpha));
    }

    static void gradient(IcecoreMenuLayout layout, float x, float y, float width, float height, float radius, int from, int to, boolean vertical, int alpha) {
        IcecoreMenuTheme.layeredGradientRect(layout.x(x), layout.y(y), layout.x(x + width), layout.y(y + height), layout.s(radius), alpha(from, alpha), alpha(to, alpha), vertical);
    }

    void draw(IcecoreMenuLayout layout, int mouseX, int mouseY, String typing, int alpha) {
        if (dragged != 0 && IcecoreHud.mouseDown(1)) slide(layout, mouseX);
        else dragged = 0;
        label(layout, "Name", LEFT, ROW1 - 15.0F, alpha);
        label(layout, "Icon", LEFT + 212.0F, ROW1 - 15.0F, alpha);
        label(layout, "Initials", LEFT + 290.0F, ROW1 - 15.0F, alpha);
        label(layout, "Position (x, y, z)", LEFT, ROW2 - 15.0F, alpha);
        label(layout, "Colour", LEFT, SWATCH_Y - 8.0F, alpha);
        button(layout, mouseX, mouseY, IcecoreWaypoints.ICONS[draft.icon], LEFT + 212.0F, ROW1, 72.0F, 18.0F, 0, TEXT, alpha);
        if (IcecoreWaypoints.inWorld()) button(layout, mouseX, mouseY, "Use my position", LEFT + WIDE - 74.0F, ROW2 - 15.5F, 74.0F, 12.0F, 0, ICE, alpha);
        for (int which = NAME; which <= SIZE; which++) {
            float[] place = box(which);
            boolean active = field == which && typing != null;
            layout.rect(place[0], place[1] - 9.0F, place[2], 18.0F, 6.0F, alpha(active ? ICE_DEEP : OUTLINE, alpha));
            layout.rect(place[0] + 0.7F, place[1] - 8.3F, place[2] - 1.4F, 16.6F, 5.3F, alpha(FIELD, alpha));
            String shown = active ? typing + (System.currentTimeMillis() / 500L % 2L == 0L ? "_" : "") : layout.trim(text(which), place[2] - 16.0F, 7.0F, IcecoreMenuTheme.FONT_MEDIUM);
            while (active && shown.length() > 1 && layout.textWidth(shown, 7.0F, IcecoreMenuTheme.FONT_MEDIUM) > place[2] - 16.0F) shown = shown.substring(1);
            layout.text(shown, place[0] + 8.0F, place[1], 7.0F, IcecoreMenuTheme.FONT_MEDIUM, alpha(TEXT, alpha));
        }
        for (int index = 0; index < PALETTE.length; index++) {
            float x = LEFT + index % 14 * SWATCH_STEP;
            float y = SWATCH_Y + index / 14 * 19.0F;
            boolean chosen = PALETTE[index] == draft.color;
            boolean over = layout.hit(mouseX, mouseY, x, y, SWATCH_STEP - 4.0F, 15.0F);
            if (chosen || over) layout.rect(x - 1.5F, y - 1.5F, SWATCH_STEP - 1.0F, 18.0F, 6.0F, alpha(chosen ? 0xFFFFFFFF : 0x88FFFFFF, alpha));
            layout.rect(x, y, SWATCH_STEP - 4.0F, 15.0F, 4.5F, alpha(PALETTE[index], alpha));
        }
        float[] hsb = hsb();
        for (int part = 0; part < 12; part++) {
            gradient(layout, LEFT + part * 30.0F, HUE_Y, 30.2F, 10.0F, 0.0F, at(part / 12.0F, 0.5F), at((part + 1) / 12.0F, 0.5F), false, alpha);
        }
        knob(layout, LEFT + hsb[0] * WIDE, HUE_Y, alpha);
        gradient(layout, LEFT, SHADE_Y, WIDE / 2.0F + 0.2F, 10.0F, 0.0F, 0xFFFFFFFF, at(hsb[0], 0.5F), false, alpha);
        gradient(layout, LEFT + WIDE / 2.0F, SHADE_Y, WIDE / 2.0F, 10.0F, 0.0F, at(hsb[0], 0.5F), 0xFF000000, false, alpha);
        knob(layout, LEFT + shade(hsb) * WIDE, SHADE_Y, alpha);
        layout.rect(LEFT, ROW3 - 9.0F, 24.0F, 18.0F, 6.0F, alpha(draft.color, alpha));
        button(layout, mouseX, mouseY, "Random colour", LEFT + 146.0F, ROW3, WIDE - 146.0F, 18.0F, 0, TEXT, alpha);
        layout.toggle(LEFT + 24.0F, ROW4, draft.shown, alpha);
        IcecoreMenuTheme.circle(layout.x(LEFT + (draft.shown ? 18.0F : 6.0F)), layout.y(ROW4), layout.s(4.4F), alpha(draft.shown ? INK : TEXT, alpha));
        layout.text("Size", LEFT + WIDE - 92.0F, ROW4, 7.0F, IcecoreMenuTheme.FONT_MEDIUM, alpha(TEXT, alpha));
        layout.text("Show in the world", LEFT + 32.0F, ROW4, 7.0F, IcecoreMenuTheme.FONT_MEDIUM, alpha(TEXT, alpha));

        label(layout, "Preview", RIGHT, ROW1 - 15.0F, alpha);
        layout.rect(RIGHT, ROW1 - 9.0F, RIGHT_W, 146.0F, 10.0F, alpha(OUTLINE, alpha));
        gradient(layout, RIGHT + 0.7F, ROW1 - 8.3F, RIGHT_W - 1.4F, 144.6F, 9.3F, PANEL_TOP | 0xFF000000, PANEL_LOW | 0xFF000000, true, alpha);
        layout.rect(RIGHT + 12.0F, ROW1 + 104.0F, RIGHT_W - 24.0F, 1.0F, 0.5F, alpha(0x44FFFFFF, alpha));
        marker(layout, draft, RIGHT + RIGHT_W / 2.0F, ROW1 + 58.0F, 2.6F, alpha);
        layout.centeredText(layout.trim(draft.name, RIGHT_W - 20.0F, 8.0F, IcecoreMenuTheme.FONT_SEMIBOLD), RIGHT + RIGHT_W / 2.0F, ROW1 + 115.0F, 8.0F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(TEXT, alpha));
        String far = IcecoreWaypoints.here(draft) ? IcecoreWaypoints.distance(draft) + " m" : draft.x + ", " + draft.y + ", " + draft.z;
        layout.centeredText(far, RIGHT + RIGHT_W / 2.0F, ROW1 + 127.0F, 6.0F, IcecoreMenuTheme.FONT_REGULAR, alpha(MUTED, alpha));
        label(layout, "Dimension", RIGHT, ROW3 - 15.0F, alpha);
        button(layout, mouseX, mouseY, layout.trim(dimension(draft.dimension), RIGHT_W - 16.0F, 7.0F, IcecoreMenuTheme.FONT_SEMIBOLD), RIGHT, ROW3, RIGHT_W, 18.0F, 0, TEXT, alpha);

        float width = (CONTENT_RIGHT - CONTENT_X - (fresh ? 6.0F : 12.0F)) / (fresh ? 2.0F : 3.0F);
        button(layout, mouseX, mouseY, fresh ? "Create waypoint" : "Save", LEFT, BUTTON_Y + 11.0F, width, 24.0F, ICE_DEEP, INK, alpha);
        button(layout, mouseX, mouseY, "Cancel", LEFT + width + 6.0F, BUTTON_Y + 11.0F, width, 24.0F, 0, TEXT, alpha);
        if (!fresh) button(layout, mouseX, mouseY, "Delete", LEFT + (width + 6.0F) * 2.0F, BUTTON_Y + 11.0F, width, 24.0F, 0, DANGER, alpha);
    }

    static void marker(IcecoreMenuLayout layout, IcecoreWaypoints.Waypoint point, float x, float y, float size, int alpha) {
        int color = alpha(point.color, alpha), dark = alpha(0xC0000000, alpha);
        if (point.icon == IcecoreWaypoints.INITIALS) {
            for (int grow = 1; grow >= 0; grow--) {
                float out = grow * 1.4F;
                int paint = grow == 1 ? dark : color;
                for (int row = 0; row < 12; row++) layout.rect(x - (12 - row) * 0.8F * size / 2.0F - out, y + 4.0F * size + row * size * 0.5F + out, (12 - row) * 0.8F * size + out * 2.0F, size * 1.0F, 0.0F, paint);
                layout.rect(x - 9.0F * size - out, y - 8.0F * size - out, 18.0F * size + out * 2.0F, 14.0F * size + out * 2.0F, 5.0F * size, paint);
            }
            layout.centeredText(point.initials(), x, y - size, 8.0F * size, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(IcecoreWaypoints.ink(point.color), alpha));
        } else if (point.icon == IcecoreWaypoints.DIAMOND) {
            for (int row = -10; row <= 10; row++) layout.rect(x - (11 - Math.abs(row)) * size * 0.7F - 1.4F, y + row * size * 0.7F, (11 - Math.abs(row)) * size * 1.4F + 2.8F, size * 1.3F, 0.0F, dark);
            for (int row = -10; row <= 10; row++) layout.rect(x - (11 - Math.abs(row)) * size * 0.7F, y + row * size * 0.7F, (11 - Math.abs(row)) * size * 1.4F, size * 1.3F, 0.0F, color);
        } else if (point.icon == IcecoreWaypoints.DOT) {
            IcecoreMenuTheme.circle(layout.x(x), layout.y(y), layout.s(7.0F * size + 1.4F), dark);
            IcecoreMenuTheme.circle(layout.x(x), layout.y(y), layout.s(7.0F * size), color);
        } else {
            layout.rect(x - 7.0F * size, y - 9.0F * size, 2.0F * size, 19.0F * size, size, alpha(0xFFE8F3FB, alpha));
            layout.rect(x - 5.0F * size, y - 9.0F * size, 13.0F * size, 9.0F * size, size, color);
        }
    }

    static String dimension(String id) {
        String name = id.substring(id.indexOf(':') + 1).replace('_', ' ');
        if (name.equals("overworld") || name.equals("0")) return "Overworld";
        if (name.equals("the nether") || name.equals("-1")) return "Nether";
        if (name.equals("the end") || name.equals("1")) return "The End";
        return name.isEmpty() ? "Overworld" : Character.toUpperCase(name.charAt(0)) + name.substring(1);
    }

    /** The three usual dimensions in the spelling this Minecraft version uses, and the ones other waypoints are in. */
    private List<String> dimensions() {
        List<String> result = new ArrayList<String>();
        for (String id : draft.dimension.contains(":") ? new String[] {"minecraft:overworld", "minecraft:the_nether", "minecraft:the_end"} : new String[] {"0", "-1", "1"}) result.add(id);
        for (IcecoreWaypoints.Waypoint point : IcecoreWaypoints.ALL) if (point.world.equals(draft.world) && !result.contains(point.dimension)) result.add(point.dimension);
        if (!result.contains(draft.dimension)) result.add(draft.dimension);
        return result;
    }

    private void slide(IcecoreMenuLayout layout, int mouseX) {
        float along = Math.max(0.0F, Math.min(1.0F, ((mouseX - layout.left) / layout.scale - LEFT) / WIDE));
        float[] hsb = hsb();
        float shade = shade(hsb);
        // White, grey and black have no hue, so the pure colour is taken. The very ends would lose the hue.
        if (dragged == 1) draft.color = at(Math.min(0.999F, along), hsb[1] < 0.02F || shade > 0.97F ? 0.5F : shade);
        else draft.color = at(hsb[0], Math.max(0.01F, Math.min(0.98F, along)));
    }

    static final int IGNORED = 0, USED = 1, TYPE = 2, CLOSE = 3;

    int click(IcecoreMenuLayout layout, int mouseX, int mouseY, boolean rightButton) {
        for (int which = NAME; which <= SIZE; which++) {
            float[] place = box(which);
            if (!layout.hit(mouseX, mouseY, place[0], place[1] - 9.0F, place[2], 18.0F)) continue;
            field = which;
            return TYPE;
        }
        int direction = rightButton ? -1 : 1;
        if (layout.hit(mouseX, mouseY, LEFT + 212.0F, ROW1 - 9.0F, 72.0F, 18.0F)) {
            draft.icon = Math.floorMod(draft.icon + direction, IcecoreWaypoints.ICONS.length);
            return USED;
        }
        if (IcecoreWaypoints.inWorld() && layout.hit(mouseX, mouseY, LEFT + WIDE - 74.0F, ROW2 - 21.5F, 74.0F, 12.0F)) {
            IcecoreWaypoints.standHere(draft);
            return USED;
        }
        for (int index = 0; index < PALETTE.length; index++) {
            if (!layout.hit(mouseX, mouseY, LEFT + index % 14 * SWATCH_STEP, SWATCH_Y + index / 14 * 19.0F, SWATCH_STEP - 4.0F, 15.0F)) continue;
            draft.color = PALETTE[index];
            return USED;
        }
        if (layout.hit(mouseX, mouseY, LEFT - 3.0F, HUE_Y - 2.0F, WIDE + 6.0F, 14.0F)) {
            dragged = 1;
            slide(layout, mouseX);
            return USED;
        }
        if (layout.hit(mouseX, mouseY, LEFT - 3.0F, SHADE_Y - 2.0F, WIDE + 6.0F, 14.0F)) {
            dragged = 2;
            slide(layout, mouseX);
            return USED;
        }
        if (layout.hit(mouseX, mouseY, LEFT + 146.0F, ROW3 - 9.0F, WIDE - 146.0F, 18.0F)) {
            draft.color = at((float) Math.random(), 0.35F + (float) Math.random() * 0.25F);
            return USED;
        }
        if (layout.hit(mouseX, mouseY, LEFT, ROW4 - 8.0F, 130.0F, 16.0F)) {
            draft.shown = !draft.shown;
            return USED;
        }
        if (layout.hit(mouseX, mouseY, RIGHT, ROW3 - 9.0F, RIGHT_W, 18.0F)) {
            List<String> all = dimensions();
            draft.dimension = all.get(Math.floorMod(all.indexOf(draft.dimension) + direction, all.size()));
            return USED;
        }
        float width = (CONTENT_RIGHT - CONTENT_X - (fresh ? 6.0F : 12.0F)) / (fresh ? 2.0F : 3.0F);
        if (layout.hit(mouseX, mouseY, LEFT, BUTTON_Y - 1.0F, width, 24.0F)) {
            target.copy(draft);
            target.death = target.death && !fresh;
            if (fresh) IcecoreWaypoints.ALL.add(0, target);
            IcecoreWaypoints.save();
            return CLOSE;
        }
        if (layout.hit(mouseX, mouseY, LEFT + width + 6.0F, BUTTON_Y - 1.0F, width, 24.0F)) return CLOSE;
        if (!fresh && layout.hit(mouseX, mouseY, LEFT + (width + 6.0F) * 2.0F, BUTTON_Y - 1.0F, width, 24.0F)) {
            IcecoreWaypoints.ALL.remove(target);
            IcecoreWaypoints.save();
            return CLOSE;
        }
        return IGNORED;
    }
}
