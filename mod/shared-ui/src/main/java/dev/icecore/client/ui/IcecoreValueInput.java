package dev.icecore.client.ui;

import java.util.function.Consumer;

/** The one value that is being typed in the menu, on any page. Enter or a click somewhere else keeps it, Escape drops it. */
public final class IcecoreValueInput {
    private static Object owner;
    private static String text = "";
    private static Consumer<String> done;
    /** The old value is replaced by the first key. */
    private static boolean untouched;

    public static void start(Object newOwner, String value, Consumer<String> commit) {
        owner = newOwner;
        text = value;
        done = commit;
        untouched = true;
    }

    public static boolean active() {
        return owner != null;
    }

    public static boolean editing(Object candidate) {
        return owner != null && owner.equals(candidate);
    }

    /** What to draw: the text being typed, or the value when this one is not being typed. */
    public static String show(Object candidate, String value) {
        return editing(candidate) ? text + (System.currentTimeMillis() / 500L % 2L == 0L ? "_" : " ") : value;
    }

    public static void finish() {
        if (owner == null) return;
        Consumer<String> commit = done;
        String value = text;
        boolean changed = !untouched;
        cancel();
        if (changed) commit.accept(value.trim());
    }

    public static void cancel() {
        owner = null;
        done = null;
        text = "";
    }

    /** True when the key was used. */
    public static boolean key(boolean escape, boolean enter, boolean backspace) {
        if (owner == null) return false;
        if (escape) cancel();
        else if (enter) finish();
        else if (backspace) {
            text = untouched || text.isEmpty() ? "" : text.substring(0, text.length() - 1);
            untouched = false;
        }
        return true;
    }

    public static boolean typed(char character) {
        if (owner == null) return false;
        boolean usable = character >= '0' && character <= '9' || character >= 'a' && character <= 'f' || character >= 'A' && character <= 'F' || "-+.,:#".indexOf(character) >= 0;
        if (!usable) return true;
        if (untouched) text = "";
        untouched = false;
        if (text.length() < 12) text += character;
        return true;
    }

    /** The typed number inside the limits, or the fallback when it is not a number. */
    public static float number(String typed, float fallback, float minimum, float maximum) {
        try {
            float value = Float.parseFloat(typed.replace(',', '.'));
            return Float.isNaN(value) ? fallback : Math.max(minimum, Math.min(maximum, value));
        } catch (NumberFormatException ignored) {
            return fallback;
        }
    }

    /** "#8BE4FF", "8be4ff" or "8bf" as an opaque colour, or the fallback. */
    public static int color(String typed, int fallback) {
        String hex = typed.replace("#", "");
        if (hex.length() == 3) hex = "" + hex.charAt(0) + hex.charAt(0) + hex.charAt(1) + hex.charAt(1) + hex.charAt(2) + hex.charAt(2);
        return hex.matches("[0-9a-fA-F]{6}") ? 0xFF000000 | Integer.parseInt(hex, 16) : fallback;
    }

    private IcecoreValueInput() {
    }
}
