package dev.icecore.client.mods;

import org.lwjgl.input.Keyboard;
import org.lwjgl.input.Mouse;

/** Keys and mouse buttons by name ("RSHIFT", "MOUSE4") on Minecraft 1.8.9. */
public final class IcecoreLegacyKeys {
    private static final int MOUSE = 1000;

    /** The code of a key or mouse button, or Keyboard.KEY_NONE. */
    public static int code(String name) {
        if (name == null) return Keyboard.KEY_NONE;
        if (name.equals("RALT")) return Keyboard.KEY_RMENU;
        if (name.matches("MOUSE[1-8]")) return MOUSE + name.charAt(5) - '0';
        return Keyboard.getKeyIndex(name);
    }

    public static boolean down(int code) {
        if (code > MOUSE) return Mouse.isCreated() && Mouse.isButtonDown(code - MOUSE - 1);
        return code != Keyboard.KEY_NONE && Keyboard.isKeyDown(code);
    }

    /** The same key or button as the game's own controls count it. */
    public static int binding(int code) {
        return code > MOUSE ? code - MOUSE - 101 : code;
    }

    /** Mouse button names; null for anything else. */
    public static String mouseLabel(String name) {
        if (name == null || !name.matches("MOUSE[1-8]")) return null;
        return name.equals("MOUSE1") ? "Left Click" : name.equals("MOUSE2") ? "Right Click" : name.equals("MOUSE3") ? "Middle Click" : "Mouse " + name.substring(5);
    }

    private IcecoreLegacyKeys() {
    }
}
