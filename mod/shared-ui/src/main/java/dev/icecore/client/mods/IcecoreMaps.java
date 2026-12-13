package dev.icecore.client.mods;

import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;

/** Finds map mods, so their minimap can be moved in Edit HUD. Everything goes through reflection: none of them has to be installed. */
public final class IcecoreMaps {
    /** One thing another mod draws on the screen, in GUI pixels. */
    public abstract static class Element {
        public String name = "Minimap";
        public float x, y, width, height;

        /** Reads its current place; false when it is not on the screen. */
        abstract boolean read(int screenWidth, int screenHeight, double guiScale) throws Exception;
        abstract void move(float left, float top, int screenWidth, int screenHeight, double guiScale) throws Exception;
        abstract void hide() throws Exception;
        abstract void save() throws Exception;
    }

    private static final List<Element> ELEMENTS = new ArrayList<Element>();
    private static boolean searched;

    /** The elements that are visible right now. */
    public static List<Element> visible(int width, int height, double guiScale) {
        if (!searched) {
            searched = true;
            ELEMENTS.clear();
            try { xaero(); } catch (Throwable ignored) { }
            try { oldXaero(); } catch (Throwable ignored) { }
            try { journeyMap(); } catch (Throwable ignored) { }
        }
        List<Element> result = new ArrayList<Element>();
        for (int index = 0; index < ELEMENTS.size(); index++) {
            try {
                if (ELEMENTS.get(index).read(width, height, guiScale)) result.add(ELEMENTS.get(index));
            } catch (Throwable ignored) {
                // Another version of that mod; it just cannot be moved here.
            }
        }
        return result;
    }

    static void move(Element element, float left, float top, int width, int height, double guiScale) {
        try {
            element.move(Math.max(0.0F, Math.min(width - element.width, left)), Math.max(0.0F, Math.min(height - element.height, top)), width, height, guiScale);
        } catch (Throwable ignored) {
        }
    }

    static void save(Element element) {
        try { element.save(); } catch (Throwable ignored) { }
    }

    static void hide(Element element) {
        try { element.hide(); } catch (Throwable ignored) { }
        save(element);
    }

    private static Object call(Object target, String name, Object... values) throws Exception {
        for (Class<?> type = target.getClass(); type != null; type = type.getSuperclass()) {
            for (Method method : type.getDeclaredMethods()) {
                if (!method.getName().equals(name) || method.getParameterTypes().length != values.length || method.isBridge()) continue;
                method.setAccessible(true);
                return method.invoke(target, values);
            }
        }
        throw new NoSuchMethodException(name);
    }

    private static Object get(Object target, String name) throws Exception {
        return field(target.getClass(), name).get(target);
    }

    private static Field field(Class<?> type, String name) throws Exception {
        for (Class<?> current = type; current != null; current = current.getSuperclass()) {
            try {
                Field field = current.getDeclaredField(name);
                field.setAccessible(true);
                return field;
            } catch (NoSuchFieldException ignored) {
            }
        }
        throw new NoSuchFieldException(name);
    }

    private static String pretty(String id) {
        String text = id.substring(Math.max(id.indexOf(':'), id.lastIndexOf('.')) + 1).replace("gui_", "").replace('_', ' ').trim();
        return text.isEmpty() ? "Map" : Character.toUpperCase(text.charAt(0)) + text.substring(1);
    }

    /** Xaero's Minimap for new Minecraft versions. */
    private static void xaero() throws Exception {
        final Object mod = field(Class.forName("xaero.common.HudMod"), "INSTANCE").get(null);
        if (mod == null) {
            searched = false;
            return;
        }
        Iterable<?> modules = (Iterable<?>) call(call(call(mod, "getHud"), "getModuleManager"), "getModules");
        for (final Object module : modules) {
            Element element = new Element() {
                @Override
                boolean read(int screenWidth, int screenHeight, double guiScale) throws Exception {
                    Object session = call(module, "getCurrentSession");
                    if (session == null || !(Boolean) call(session, "isActive")) return false;
                    width = ((Number) call(session, "getWidth", guiScale)).floatValue();
                    height = ((Number) call(session, "getHeight", guiScale)).floatValue();
                    x = ((Number) call(session, "getEffectiveX", screenWidth, guiScale)).floatValue();
                    y = ((Number) call(session, "getEffectiveY", screenHeight, guiScale)).floatValue();
                    return width > 0.0F && height > 0.0F;
                }

                @Override
                void move(float left, float top, int screenWidth, int screenHeight, double guiScale) throws Exception {
                    Object place = call(call(module, "getUsedTransform"), "copy");
                    boolean right = left + width / 2.0F > screenWidth / 2.0F;
                    boolean bottom = top + height / 2.0F > screenHeight / 2.0F;
                    field(place.getClass(), "centered").setBoolean(place, false);
                    field(place.getClass(), "fromOldSystem").setBoolean(place, false);
                    field(place.getClass(), "fromRight").setBoolean(place, right);
                    field(place.getClass(), "fromBottom").setBoolean(place, bottom);
                    // Measured from the nearest edge, so it stays there when the window changes.
                    field(place.getClass(), "x").setInt(place, Math.round(right ? screenWidth - left - width : left));
                    field(place.getClass(), "y").setInt(place, Math.round(bottom ? screenHeight - top - height : top));
                    call(module, "setTransform", place);
                }

                @Override
                void hide() throws Exception {
                    call(module, "setActive", call(call(mod, "getHudConfigs"), "getClientConfigManager"), false);
                }

                @Override
                void save() throws Exception {
                    call(call(mod, "getSettings"), "saveSettings");
                }
            };
            element.name = "Xaero: " + pretty(String.valueOf(call(module, "getId")));
            ELEMENTS.add(element);
        }
    }

    /** Xaero's Minimap for Minecraft 1.8.9. */
    private static void oldXaero() throws Exception {
        final Object mod = field(Class.forName("xaero.minimap.XaeroMinimap"), "instance").get(null);
        if (mod == null) {
            searched = false;
            return;
        }
        Iterator<?> parts = (Iterator<?>) call(call(mod, "getInterfaces"), "getInterfaceIterator");
        while (parts.hasNext()) {
            final Object part = parts.next();
            Element element = new Element() {
                @Override
                boolean read(int screenWidth, int screenHeight, double guiScale) throws Exception {
                    if (!(Boolean) call(call(mod, "getSettings"), "getBooleanValue", call(part, "getOption"))) return false;
                    width = ((Number) call(part, "getW", guiScale)).floatValue();
                    height = ((Number) call(part, "getH", guiScale)).floatValue();
                    x = ((Number) call(part, "getX")).floatValue();
                    y = ((Number) call(part, "getY")).floatValue();
                    if ((Boolean) call(part, "isFromRight")) x = screenWidth - x;
                    if ((Boolean) call(part, "isFromBottom")) y = screenHeight - y;
                    if ((Boolean) call(part, "isCentered")) x = (screenWidth - width) / 2.0F;
                    x = Math.max(0.0F, Math.min(screenWidth - width, x));
                    y = Math.max(0.0F, Math.min(screenHeight - height, y));
                    return width > 0.0F && height > 0.0F;
                }

                @Override
                void move(float left, float top, int screenWidth, int screenHeight, double guiScale) throws Exception {
                    call(part, "setCentered", false);
                    call(part, "setFromRight", false);
                    call(part, "setFromBottom", false);
                    call(part, "setX", Math.round(left));
                    call(part, "setY", Math.round(top));
                }

                @Override
                void hide() throws Exception {
                    call(call(mod, "getSettings"), "setOptionValue", call(part, "getOption"), 0);
                }

                @Override
                void save() throws Exception {
                    call(call(mod, "getSettings"), "saveSettings");
                }
            };
            element.name = "Xaero: " + pretty(String.valueOf(call(part, "getIname")));
            ELEMENTS.add(element);
        }
    }

    private static void journeyMap() throws Exception {
        final Class<?> client = Class.forName("journeymap.client.JourneymapClient");
        final Object manager = field(Class.forName("journeymap.client.ui.UIManager"), "INSTANCE").get(null);
        Element element = new Element() {
            private Object properties() throws Exception {
                return call(client.getMethod("getInstance").invoke(null), "getActiveMiniMapProperties");
            }

            private void set(String name, Object value) throws Exception {
                Object option = get(properties(), name);
                for (Method method : option.getClass().getMethods()) {
                    if (!method.getName().equals("set") || method.getParameterTypes().length != 1) continue;
                    method.setAccessible(true);
                    method.invoke(option, value);
                    return;
                }
            }

            @Override
            boolean read(int screenWidth, int screenHeight, double guiScale) throws Exception {
                if (!(Boolean) call(get(properties(), "enabled"), "get")) return false;
                Object shown = call(call(manager, "getMiniMap"), "getDisplayVars");
                if (shown == null) return false;
                width = (float) (((Number) call(shown, "getMinimapWidth")).floatValue() / guiScale);
                height = (float) (((Number) call(shown, "getMinimapHeight")).floatValue() / guiScale);
                x = (float) (((Number) call(shown, "getTextureX")).floatValue() / guiScale);
                y = (float) (((Number) call(shown, "getTextureY")).floatValue() / guiScale);
                return width > 0.0F && height > 0.0F;
            }

            @Override
            @SuppressWarnings({"unchecked", "rawtypes"})
            void move(float left, float top, int screenWidth, int screenHeight, double guiScale) throws Exception {
                Class position = Class.forName("journeymap.client.ui.minimap.Position");
                set("position", Enum.valueOf(position, "Custom"));
                set("positionX", left / screenWidth);
                set("positionY", top / screenHeight);
                call(call(manager, "getMiniMap"), "updateDisplayVars", true);
            }

            @Override
            void hide() throws Exception {
                set("enabled", false);
            }

            @Override
            void save() throws Exception {
                call(properties(), "save");
            }
        };
        element.name = "JourneyMap";
        ELEMENTS.add(element);
    }

    private IcecoreMaps() {
    }
}
