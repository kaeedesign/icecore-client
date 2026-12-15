package dev.icecore.client.ui;

import java.lang.reflect.Method;

/**
 * The system clipboard, through the game's own LWJGL: SDL on 26.3 and newer, GLFW before. Java's AWT clipboard is no
 * use here (the game runs headless). Call it on the game's thread, as key presses are.
 */
final class IcecoreClipboard {
    private static Method sdlGet, sdlSet, glfwGet, glfwSet, glfwWindow;
    private static boolean looked;

    private IcecoreClipboard() {
    }

    private static void look() {
        if (looked) return;
        looked = true;
        try {
            Class<?> sdl = Class.forName("org.lwjgl.sdl.SDLClipboard");
            sdlGet = sdl.getMethod("SDL_GetClipboardText");
            sdlSet = sdl.getMethod("SDL_SetClipboardText", CharSequence.class);
        } catch (Throwable ignored) {
            sdlGet = sdlSet = null;
        }
        try {
            Class<?> glfw = Class.forName("org.lwjgl.glfw.GLFW");
            glfwGet = glfw.getMethod("glfwGetClipboardString", long.class);
            glfwSet = glfw.getMethod("glfwSetClipboardString", long.class, CharSequence.class);
            glfwWindow = glfw.getMethod("glfwGetCurrentContext");
        } catch (Throwable ignored) {
            glfwGet = glfwSet = null;
        }
    }

    /** True when the game draws its window with SDL (26.3 and newer), where GLFW is never started. */
    private static Boolean sdl;

    private static boolean sdl() {
        if (sdl == null) sdl = sdlStarted();
        return sdl;
    }

    private static boolean sdlStarted() {
        if (sdlGet == null) return false;
        try {
            Class<?> init = Class.forName("org.lwjgl.sdl.SDLInit");
            Method was = init.getMethod("SDL_WasInit", int.class);
            return ((Number) was.invoke(null, 0x20)).intValue() != 0; // SDL_INIT_VIDEO
        } catch (Throwable ignored) {
            return false;
        }
    }

    /** The game window: GLFW before 3.3 needs a real one; with Vulkan there is no context, and 0 will do. */
    private static long window() {
        try {
            return glfwWindow == null ? 0L : ((Number) glfwWindow.invoke(null)).longValue();
        } catch (Throwable ignored) {
            return 0L;
        }
    }

    static String get() {
        look();
        try {
            Object text = sdl() && sdlGet != null ? sdlGet.invoke(null) : glfwGet != null ? glfwGet.invoke(null, window()) : null;
            return text == null ? "" : text.toString();
        } catch (Throwable error) {
            System.out.println("[ICECORE] Clipboard read failed: " + error);
            return "";
        }
    }

    static void set(String text) {
        look();
        try {
            if (sdl() && sdlSet != null) sdlSet.invoke(null, text);
            else if (glfwSet != null) glfwSet.invoke(null, window(), text);
        } catch (Throwable error) {
            System.out.println("[ICECORE] Clipboard write failed: " + error);
        }
    }
}
