package dev.icecore.client.mods;

import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.LinkedHashMap;
import java.util.Map;

/** Values of other mods changed in Your Mods: used at once where the mod allows it, and kept when the mod writes its old ones on exit. */
final class IcecoreOverrides {
    private static final class Change {
        String id, file, group, label, before, wanted;
        int number;
    }

    private static final Map<String, Change> CHANGES = new LinkedHashMap<String, Change>();
    private static boolean hooked;

    static synchronized void remember(String id, IcecoreConfigFile.Entry entry, String before) {
        int number = entry.file.number(entry);
        String key = id + '\n' + entry.file.name + '\n' + entry.group + '\n' + entry.label + '\n' + number;
        Change change = CHANGES.get(key);
        if (change == null) {
            change = new Change();
            change.id = id;
            change.file = entry.file.name;
            change.group = entry.group;
            change.label = entry.label;
            change.number = number;
            // What the running mod still has.
            change.before = before;
            CHANGES.put(key, change);
        }
        change.wanted = entry.value;
        if (hooked) return;
        hooked = true;
        Runtime.getRuntime().addShutdownHook(new Thread(IcecoreOverrides::restore, "ICECORE mod settings"));
    }

    /** The player opens the mod's own settings: from now on those count. */
    static synchronized void forget(String id) {
        CHANGES.values().removeIf(change -> change.id.equals(id));
    }

    private static synchronized void restore() {
        for (Change change : CHANGES.values()) {
            try {
                IcecoreConfigFile.restore(IcecoreMods.directory(), change.id, change.file, change.group, change.label, change.number, change.before, change.wanted);
            } catch (Throwable ignored) {
                // One mod must not stop the others.
            }
        }
    }

    /** Asks the two common config libraries to read the file again; false when the mod uses neither. */
    static boolean reload(String id, String file) {
        return cloth(id, file) || midnight(id);
    }

    private static boolean cloth(String id, String file) {
        try {
            Class<?> type = Class.forName("me.shedaniel.autoconfig.AutoConfig");
            Field field = type.getDeclaredField("holders");
            field.setAccessible(true);
            for (Object holder : ((Map<?, ?>) field.get(null)).values()) {
                Field definition = holder.getClass().getDeclaredField("definition");
                definition.setAccessible(true);
                Object annotation = definition.get(holder);
                Method named = Class.forName("me.shedaniel.autoconfig.annotation.Config").getMethod("name");
                String name = (String) named.invoke(annotation);
                int end = name.length();
                boolean same = file.startsWith(name) && file.length() > end && (file.charAt(end) == '.' || file.charAt(end) == '/');
                if (!name.equals(id) && !same) continue;
                Method load = Class.forName("me.shedaniel.autoconfig.ConfigHolder").getMethod("load");
                return Boolean.TRUE.equals(load.invoke(holder));
            }
        } catch (Throwable ignored) {
            // Not installed, or another version of it.
        }
        return false;
    }

    private static boolean midnight(String id) {
        try {
            Class<?> type = Class.forName("eu.midnightdust.lib.config.MidnightConfig");
            boolean known = false;
            for (Field field : type.getDeclaredFields()) {
                if (!field.getName().equals("configClass") && !field.getName().equals("configInstances")) continue;
                field.setAccessible(true);
                known |= ((Map<?, ?>) field.get(null)).containsKey(id);
            }
            if (!known) return false;
            Method load = type.getDeclaredMethod("loadValuesFromJson", String.class);
            load.setAccessible(true);
            load.invoke(null, id);
            return true;
        } catch (Throwable ignored) {
            return false;
        }
    }

    private IcecoreOverrides() {
    }
}
