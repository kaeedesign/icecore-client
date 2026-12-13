package dev.icecore.client.modern;

import com.mojang.blaze3d.platform.InputConstants;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Key names shared with the 1.8.9 clients' config (LWJGL 2 style names such as RSHIFT or LMENU), mapped to SDL scancodes (the key codes used by InputConstants in 26.x).
 */
public final class IcecoreKeys {
    public static final int UNKNOWN = -1;
    private static final Map<String, Integer> CODES = new LinkedHashMap<>();

    static {
        // 26.x uses SDL: InputConstants key codes are SDL scancodes, not GLFW key codes.
        for (char letter = 'A'; letter <= 'Z'; letter++) CODES.put(String.valueOf(letter), InputConstants.KEY_A + (letter - 'A'));
        put("0", InputConstants.KEY_0);
        for (int digit = 1; digit <= 9; digit++) CODES.put(Integer.toString(digit), InputConstants.KEY_1 + digit - 1);
        for (int index = 1; index <= 12; index++) CODES.put("F" + index, InputConstants.KEY_F1 + index - 1);
        for (int index = 13; index <= 24; index++) CODES.put("F" + index, InputConstants.KEY_F13 + index - 13);
        put("NUMPAD0", InputConstants.KEY_NUMPAD0);
        for (int digit = 1; digit <= 9; digit++) CODES.put("NUMPAD" + digit, InputConstants.KEY_NUMPAD1 + digit - 1);
        put("SPACE", InputConstants.KEY_SPACE);
        put("APOSTROPHE", InputConstants.KEY_APOSTROPHE);
        put("COMMA", InputConstants.KEY_COMMA);
        put("MINUS", InputConstants.KEY_MINUS);
        put("PERIOD", InputConstants.KEY_PERIOD);
        put("SLASH", InputConstants.KEY_SLASH);
        put("SEMICOLON", InputConstants.KEY_SEMICOLON);
        put("EQUALS", InputConstants.KEY_EQUALS);
        put("LBRACKET", InputConstants.KEY_LBRACKET);
        put("BACKSLASH", InputConstants.KEY_BACKSLASH);
        put("RBRACKET", InputConstants.KEY_RBRACKET);
        put("GRAVE", InputConstants.KEY_GRAVE);
        put("ESCAPE", InputConstants.KEY_ESCAPE);
        put("RETURN", InputConstants.KEY_RETURN);
        put("TAB", InputConstants.KEY_TAB);
        put("BACK", InputConstants.KEY_BACKSPACE);
        put("INSERT", InputConstants.KEY_INSERT);
        put("DELETE", InputConstants.KEY_DELETE);
        put("RIGHT", InputConstants.KEY_RIGHT);
        put("LEFT", InputConstants.KEY_LEFT);
        put("DOWN", InputConstants.KEY_DOWN);
        put("UP", InputConstants.KEY_UP);
        put("PRIOR", InputConstants.KEY_PAGEUP);
        put("NEXT", InputConstants.KEY_PAGEDOWN);
        put("HOME", InputConstants.KEY_HOME);
        put("END", InputConstants.KEY_END);
        put("CAPITAL", InputConstants.KEY_CAPSLOCK);
        put("SCROLL", InputConstants.KEY_SCROLLLOCK);
        put("NUMLOCK", InputConstants.KEY_NUMLOCK);
        put("SYSRQ", InputConstants.KEY_PRINTSCREEN);
        put("PAUSE", InputConstants.KEY_PAUSE);
        put("DECIMAL", 99);
        put("DIVIDE", 84);
        put("MULTIPLY", InputConstants.KEY_MULTIPLY);
        put("SUBTRACT", 86);
        put("ADD", InputConstants.KEY_ADD);
        put("NUMPADENTER", InputConstants.KEY_NUMPADENTER);
        put("NUMPADEQUALS", InputConstants.KEY_NUMPADEQUALS);
        put("LSHIFT", InputConstants.KEY_LSHIFT);
        put("LCONTROL", InputConstants.KEY_LCONTROL);
        put("LMENU", InputConstants.KEY_LALT);
        put("LMETA", InputConstants.KEY_LGUI);
        put("RSHIFT", InputConstants.KEY_RSHIFT);
        put("RCONTROL", InputConstants.KEY_RCONTROL);
        put("RMENU", InputConstants.KEY_RALT);
        put("RMETA", InputConstants.KEY_RGUI);
    }
    private static final int MOUSE = 1000;
    private static final boolean[] PRESSED = new boolean[9];
    private static final long[] PRESSED_AT = new long[9];

    /** 1 left, 2 right, 3 middle, 4 and up at the side; 0 when there is no such button. */
    public static int button(int nativeButton) {
        int button = nativeButton == 2 ? 3 : nativeButton == 3 ? 2 : nativeButton;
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
        return InputConstants.isKeyDown(code);
    }

    private static void put(String name, int code) {
        CODES.put(name, code);
    }

    /** The SDL scancode for a config key name, or {@link #UNKNOWN}. */
    public static int code(String name) {
        if (name == null) return UNKNOWN;
        if ("RALT".equals(name)) return InputConstants.KEY_RALT;
        if (name.matches("MOUSE[1-8]")) return MOUSE + name.charAt(5) - '0';
        Integer code = CODES.get(name);
        return code == null ? UNKNOWN : code;
    }

    /** The config name for an SDL scancode, or null if it can't be bound. */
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
