package dev.icecore.client.modern;

import com.mojang.blaze3d.platform.InputConstants;
import net.minecraft.client.Minecraft;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Key names shared with the 1.8.9 clients' config (LWJGL 2 style names such as RSHIFT or LMENU), mapped to GLFW key codes.
 */
public final class IcecoreKeys {
    public static final int UNKNOWN = -1;
    private static final Map<String, Integer> CODES = new LinkedHashMap<>();

    static {
        for (char letter = 'A'; letter <= 'Z'; letter++) CODES.put(String.valueOf(letter), (int) letter);
        for (int digit = 0; digit <= 9; digit++) CODES.put(Integer.toString(digit), 48 + digit);
        for (int index = 1; index <= 25; index++) CODES.put("F" + index, 289 + index);
        for (int digit = 0; digit <= 9; digit++) CODES.put("NUMPAD" + digit, 320 + digit);
        put("SPACE", 32);
        put("APOSTROPHE", 39);
        put("COMMA", 44);
        put("MINUS", 45);
        put("PERIOD", 46);
        put("SLASH", 47);
        put("SEMICOLON", 59);
        put("EQUALS", 61);
        put("LBRACKET", 91);
        put("BACKSLASH", 92);
        put("RBRACKET", 93);
        put("GRAVE", 96);
        put("ESCAPE", 256);
        put("RETURN", 257);
        put("TAB", 258);
        put("BACK", 259);
        put("INSERT", 260);
        put("DELETE", 261);
        put("RIGHT", 262);
        put("LEFT", 263);
        put("DOWN", 264);
        put("UP", 265);
        put("PRIOR", 266);
        put("NEXT", 267);
        put("HOME", 268);
        put("END", 269);
        put("CAPITAL", 280);
        put("SCROLL", 281);
        put("NUMLOCK", 282);
        put("SYSRQ", 283);
        put("PAUSE", 284);
        put("DECIMAL", 330);
        put("DIVIDE", 331);
        put("MULTIPLY", 332);
        put("SUBTRACT", 333);
        put("ADD", 334);
        put("NUMPADENTER", 335);
        put("NUMPADEQUALS", 336);
        put("LSHIFT", 340);
        put("LCONTROL", 341);
        put("LMENU", 342);
        put("LMETA", 343);
        put("RSHIFT", 344);
        put("RCONTROL", 345);
        put("RMENU", 346);
        put("RMETA", 347);
    }

    private static final int MOUSE = 1000;
    private static final boolean[] PRESSED = new boolean[9];
    private static final long[] PRESSED_AT = new long[9];

    /** 1 left, 2 right, 3 middle, 4 and up at the side; 0 when there is no such button. */
    public static int button(int nativeButton) {
        int button = nativeButton + 1;
        return button >= 1 && button <= 8 ? button : 0;
    }

    public static void mouse(int nativeButton, boolean pressed) {
        int button = button(nativeButton);
        PRESSED[button] = pressed;
        if (pressed) PRESSED_AT[button] = System.currentTimeMillis();
    }

    /** True while this key or mouse button is held. */
    public static boolean down(int code) {
        if (code == UNKNOWN) return false;
        // A click shorter than one tick counts too.
        if (code > MOUSE) return PRESSED[code - MOUSE] || System.currentTimeMillis() - PRESSED_AT[code - MOUSE] < 60L;
        return InputConstants.isKeyDown(Minecraft.getInstance().getWindow().getWindow(), code);
    }

    private static void put(String name, int code) {
        CODES.put(name, code);
    }

    /** The GLFW key code for a config key name, or {@link #UNKNOWN}. */
    public static int code(String name) {
        if (name == null) return UNKNOWN;
        if ("RALT".equals(name)) return 346;
        if (name.matches("MOUSE[1-8]")) return MOUSE + name.charAt(5) - '0';
        Integer code = CODES.get(name);
        return code == null ? UNKNOWN : code;
    }

    /** The config name for a GLFW key code, or null if it can't be bound. */
    public static String name(int code) {
        for (Map.Entry<String, Integer> entry : CODES.entrySet()) if (entry.getValue() == code) return entry.getKey();
        return null;
    }

    public static String label(String key) {
        switch (key) {
            case "MOUSE1": return "Left Click";
            case "MOUSE2": return "Right Click";
            case "MOUSE3": return "Middle Click";
            case "LMENU": return "Left Alt";
            case "RMENU": case "RALT": return "Right Alt";
            case "LSHIFT": return "Left Shift";
            case "RSHIFT": return "Right Shift";
            case "LCONTROL": return "Left Ctrl";
            case "RCONTROL": return "Right Ctrl";
            case "LMETA": return "Left Win";
            case "RMETA": return "Right Win";
            case "GRAVE": return "`";
            case "CAPITAL": return "Caps Lock";
            case "RETURN": return "Enter";
            case "BACK": return "Backspace";
            case "NEXT": return "Page Down";
            case "PRIOR": return "Page Up";
            case "NUMPADENTER": return "Num Enter";
            default:
                if (key.startsWith("MOUSE")) return "Mouse " + key.substring(5);
                if (key.startsWith("NUMPAD")) return "Num " + key.substring(6);
                return key.length() <= 1 ? key : key.charAt(0) + key.substring(1).toLowerCase();
        }
    }

    private IcecoreKeys() {
    }
}
