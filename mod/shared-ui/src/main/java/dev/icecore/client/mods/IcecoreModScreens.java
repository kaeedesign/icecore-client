package dev.icecore.client.mods;

import java.lang.reflect.Constructor;
import java.lang.reflect.Method;
import java.lang.reflect.Modifier;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Enumeration;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.function.Consumer;
import java.util.function.Supplier;
import java.util.stream.Stream;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;

/** Finds the settings screens of mods that do not tell the loader about them. */
public final class IcecoreModScreens {
    private static final String SODIUM = "net.caffeinemc.mods.sodium.client.";
    private static final Set<String> LIBRARIES = new HashSet<String>(Arrays.asList("fabric-api", "fabric", "fabric-language-kotlin", "cloth-config", "cloth_config", "architectury",
        "searchables", "konkrete", "melody", "geckolib", "yet_another_config_lib_v3", "forgeconfigapiport", "balm", "placeholder-api", "kotlinforforge", "puzzleslib", "collective",
        "oneconfigbootstrap", "essential-container", "bookshelf", "moonlight", "creativecore", "legacy-fabric-api", "forge", "neoforge", "fml", "owo", "resourcefulconfig", "resourcefullib"));
    private static final List<String> NAMES = Arrays.asList("configscreen", "configgui", "configurationscreen", "settingsscreen", "optionsscreen", "modconfigscreen", "customconfigscreen",
        "settingsgui", "optionsgui", "guiconfig", "guisettings", "configscreenimpl");

    static boolean library(String id) {
        return LIBRARIES.contains(id.toLowerCase(Locale.ROOT));
    }

    /** What opens the settings of a mod; null when nothing was found. Takes a moment, so not on the game's thread. */
    public static Runnable find(String id, List<Path> roots, Class<?> screen, Supplier<Object> parent, Object options, Consumer<Object> show) {
        ClassLoader loader = screen.getClassLoader();
        ClassLoader context = IcecoreModScreens.class.getClassLoader();
        Supplier<Object> made = sodium(id, screen, parent, context);
        if (made == null) made = own(id, roots, screen, parent, options, context == null ? loader : context);
        if (made != null) {
            Supplier<Object> from = made;
            return () -> {
                Object result = from.get();
                if (result == null) throw new IllegalStateException("no screen");
                show.accept(result);
            };
        }
        return oneConfig(roots, context);
    }

    /** Sodium, and the mods that have their pages inside it. */
    private static Supplier<Object> sodium(String id, Class<?> screen, Supplier<Object> parent, ClassLoader loader) {
        try {
            if (pages(id, loader) == null) return id.equals("sodium") ? oldSodium(screen, parent, loader) : null;
            Method plain = Class.forName(SODIUM + "gui.VideoSettingsScreen", false, loader).getMethod("createScreen", screen);
            return () -> {
                try {
                    for (Object page : pages(id, loader)) {
                        if (!page.getClass().getName().equals(SODIUM + "config.structure.OptionPage")) continue;
                        return plain.getDeclaringClass().getMethod("createScreen", screen, page.getClass()).invoke(null, parent.get(), page);
                    }
                } catch (ReflectiveOperationException first) {
                    // The first page is fine too.
                }
                try {
                    return plain.invoke(null, parent.get());
                } catch (ReflectiveOperationException problem) {
                    throw new IllegalStateException(problem);
                }
            };
        } catch (Throwable missing) {
            return id.equals("sodium") ? oldSodium(screen, parent, loader) : null;
        }
    }

    private static Iterable<?> pages(String id, ClassLoader loader) throws ReflectiveOperationException {
        Object config = Class.forName(SODIUM + "config.ConfigManager", true, loader).getField("CONFIG").get(null);
        if (config == null) return null;
        for (Object mod : (Iterable<?>) config.getClass().getMethod("getModOptions").invoke(config)) {
            if (id.equals(mod.getClass().getMethod("configId").invoke(mod))) return (Iterable<?>) mod.getClass().getMethod("pages").invoke(mod);
        }
        return null;
    }

    private static Supplier<Object> oldSodium(Class<?> screen, Supplier<Object> parent, ClassLoader loader) {
        for (String name : new String[] {SODIUM + "gui.VideoSettingsScreen", SODIUM + "gui.SodiumOptionsGUI", "me.jellysquid.mods.sodium.client.gui.SodiumOptionsGUI"}) {
            Supplier<Object> found = maker(name, screen, parent, null, loader);
            if (found != null) return found;
        }
        return null;
    }

    private static Supplier<Object> own(String id, List<Path> roots, Class<?> screen, Supplier<Object> parent, Object options, ClassLoader loader) {
        if (id.equals("controlling")) {
            for (String name : new String[] {"com.blamejared.controlling.client.NewKeyBindsScreen", "com.blamejared.controlling.client.gui.GuiNewControls", "us.getfluxed.controlsearch.client.gui.GuiNewControls"}) {
                Supplier<Object> found = maker(name, screen, parent, options, loader);
                if (found != null) return found;
            }
        }
        if (library(id)) return null;
        String plain = id.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]", "");
        for (String name : classes(roots)) {
            if (name.contains(".mixin") || name.indexOf('$') >= 0) continue;
            String simple = name.substring(name.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
            if (!plain.isEmpty() && simple.startsWith(plain)) simple = simple.substring(plain.length());
            if (!NAMES.contains(simple)) continue;
            Supplier<Object> found = maker(name, screen, parent, options, loader);
            if (found != null) return found;
        }
        return null;
    }

    /** A method or constructor that only needs the screen to go back to (and perhaps the options of the game). */
    private static Supplier<Object> maker(String name, Class<?> screen, Supplier<Object> parent, Object options, ClassLoader loader) {
        try {
            Class<?> type = Class.forName(name, false, loader);
            for (Method method : type.getDeclaredMethods()) {
                if (!Modifier.isStatic(method.getModifiers()) || !Modifier.isPublic(method.getModifiers()) || !screen.isAssignableFrom(method.getReturnType()) || method.getParameterCount() != 1 || method.getParameterTypes()[0] != screen) continue;
                if (!method.getName().startsWith("create") && !method.getName().equals("getConfigScreen")) continue;
                method.setAccessible(true);
                return () -> {
                    try {
                        return method.invoke(null, parent.get());
                    } catch (ReflectiveOperationException problem) {
                        throw new IllegalStateException(problem);
                    }
                };
            }
            if (!screen.isAssignableFrom(type) || Modifier.isAbstract(type.getModifiers())) return null;
            for (Constructor<?> constructor : type.getConstructors()) {
                Class<?>[] wanted = constructor.getParameterTypes();
                boolean two = wanted.length == 2 && options != null && wanted[1].isInstance(options);
                if (wanted.length < 1 || wanted[0] != screen || wanted.length != 1 && !two) continue;
                constructor.setAccessible(true);
                return () -> {
                    try {
                        return two ? constructor.newInstance(parent.get(), options) : constructor.newInstance(parent.get());
                    } catch (ReflectiveOperationException problem) {
                        throw new IllegalStateException(problem);
                    }
                };
            }
        } catch (Throwable unusable) {
            // Not a screen of this game.
        }
        return null;
    }

    /** Mods made with OneConfig for Minecraft 1.8.9: their settings belong to the classes in their jar. */
    private static Runnable oneConfig(List<Path> roots, ClassLoader loader) {
        try {
            Class<?> core = Class.forName("cc.polyfrost.oneconfig.internal.config.core.ConfigCore", true, loader);
            Set<String> names = null;
            for (Object mod : new ArrayList<Object>((List<?>) core.getField("mods").get(null))) {
                Object config = mod.getClass().getField("config").get(mod);
                if (config == null) continue;
                if (names == null) names = new HashSet<String>(classes(roots));
                if (!names.contains(config.getClass().getName())) continue;
                Method open = config.getClass().getMethod("openGui");
                return () -> {
                    try {
                        open.invoke(config);
                    } catch (ReflectiveOperationException problem) {
                        throw new IllegalStateException(problem);
                    }
                };
            }
        } catch (Throwable missing) {
            // No OneConfig.
        }
        return null;
    }

    private static List<String> classes(List<Path> roots) {
        List<String> result = new ArrayList<String>();
        for (Path root : roots) {
            try {
                if (Files.isDirectory(root)) {
                    try (Stream<Path> files = Files.walk(root)) {
                        for (Iterator<Path> all = files.iterator(); all.hasNext(); ) add(result, root.relativize(all.next()).toString());
                    }
                } else {
                    try (ZipFile zip = new ZipFile(root.toFile())) {
                        for (Enumeration<? extends ZipEntry> all = zip.entries(); all.hasMoreElements(); ) add(result, all.nextElement().getName());
                    }
                }
            } catch (Exception unreadable) {
                // The other places may still work.
            }
        }
        return result;
    }

    private static void add(List<String> target, String file) {
        if (file.endsWith(".class")) target.add(file.substring(0, file.length() - 6).replace('\\', '/').replace('/', '.'));
    }

    private IcecoreModScreens() {
    }
}
