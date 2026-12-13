package dev.icecore.client.modern;

import dev.icecore.client.mods.IcecoreModScreens;
import dev.icecore.client.mods.IcecoreYourMods;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.Screen;
import net.fabricmc.loader.api.FabricLoader;
import net.fabricmc.loader.api.ModContainer;
import net.fabricmc.loader.api.entrypoint.EntrypointContainer;
import net.fabricmc.loader.impl.launch.FabricLauncherBase;
import org.objectweb.asm.ClassWriter;
import org.objectweb.asm.Opcodes;

import java.lang.reflect.Method;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

/** The installed Fabric mods; their settings open the way Mod Menu opens them, also without Mod Menu. */
final class IcecoreModList {
    private static final String API = "com/terraformersmc/modmenu/api/";
    private static boolean prepared;

    static void list(List<IcecoreYourMods.Entry> target) {
        Map<String, EntrypointContainer<Object>> screens = new HashMap<>();
        try {
            prepare();
            for (EntrypointContainer<Object> container : FabricLoader.getInstance().getEntrypointContainers("modmenu", Object.class)) {
                screens.put(container.getProvider().getMetadata().getId(), container);
            }
        } catch (Throwable ignored) {
            // The list still works, only without the mods' own screens.
        }
        for (ModContainer mod : FabricLoader.getInstance().getAllMods()) {
            String id = mod.getMetadata().getId();
            if (mod.getContainingMod().isPresent() || id.equals("java") || id.equals("minecraft") || id.equals("fabricloader") || id.equals("mixinextras") || id.startsWith("icecore")) continue;
            EntrypointContainer<Object> screen = screens.get(id);
            target.add(new IcecoreYourMods.Entry(id, mod.getMetadata().getName(), mod.getMetadata().getVersion().getFriendlyString(), mod.getMetadata().getDescription(),
                screen == null ? null : () -> open(screen)).icon(() -> {
                java.util.Optional<java.nio.file.Path> picture = mod.getMetadata().getIconPath(64).flatMap(mod::findPath);
                return picture.isPresent() ? java.nio.file.Files.newInputStream(picture.get()) : null;
            }).search(() -> IcecoreModScreens.find(id, mod.getRootPaths(), Screen.class, () -> Minecraft.getInstance().gui.screen(), Minecraft.getInstance().options, found -> Minecraft.getInstance().gui.setScreen((Screen) found)))
                .library(library(mod)));
        }
    }

    /** The way mods tell Mod Menu that they are only there for other mods. */
    private static boolean library(ModContainer mod) {
        net.fabricmc.loader.api.metadata.CustomValue value = mod.getMetadata().getCustomValue("modmenu");
        if (value == null || value.getType() != net.fabricmc.loader.api.metadata.CustomValue.CvType.OBJECT) return false;
        net.fabricmc.loader.api.metadata.CustomValue badges = value.getAsObject().get("badges");
        if (badges == null || badges.getType() != net.fabricmc.loader.api.metadata.CustomValue.CvType.ARRAY) return false;
        for (net.fabricmc.loader.api.metadata.CustomValue badge : badges.getAsArray()) {
            if (badge.getType() == net.fabricmc.loader.api.metadata.CustomValue.CvType.STRING && badge.getAsString().equals("library")) return true;
        }
        return false;
    }

    private static void open(EntrypointContainer<Object> container) {
        Minecraft client = Minecraft.getInstance();
        try {
            Object entry = container.getEntrypoint();
            Object factory = method(entry, API + "ModMenuApi", "getModConfigScreenFactory").invoke(entry);
            Screen screen = (Screen) method(factory, API + "ConfigScreenFactory", "create").invoke(factory, client.gui.screen());
            if (screen == null) throw new IllegalStateException("no screen");
            client.gui.setScreen(screen);
        } catch (ReflectiveOperationException problem) {
            throw new IllegalStateException(problem);
        }
    }

    private static Method method(Object owner, String type, String name) throws ReflectiveOperationException {
        for (Method method : Class.forName(type.replace('/', '.'), false, owner.getClass().getClassLoader()).getMethods()) if (method.getName().equals(name)) return method;
        throw new NoSuchMethodException(name);
    }

    /** Mods with settings use two small interfaces of Mod Menu. When Mod Menu is not installed they are made here. */
    private static void prepare() throws Exception {
        if (prepared) return;
        prepared = true;
        if (FabricLoader.getInstance().isModLoaded("modmenu")) return;
        String screen = "L" + Screen.class.getName().replace('.', '/') + ";";
        Path jar = Files.createTempFile("icecore-modmenu", ".jar");
        jar.toFile().deleteOnExit();
        try (ZipOutputStream output = new ZipOutputStream(Files.newOutputStream(jar))) {
            add(output, "ModMenuApi", "getModConfigScreenFactory", "()L" + API + "ConfigScreenFactory;");
            add(output, "ConfigScreenFactory", "create", "(" + screen + ")" + screen);
        }
        FabricLauncherBase.getLauncher().addToClassPath(jar);
    }

    private static void add(ZipOutputStream output, String name, String method, String descriptor) throws Exception {
        ClassWriter writer = new ClassWriter(0);
        writer.visit(Opcodes.V1_8, Opcodes.ACC_PUBLIC | Opcodes.ACC_ABSTRACT | Opcodes.ACC_INTERFACE, API + name, null, "java/lang/Object", null);
        writer.visitMethod(Opcodes.ACC_PUBLIC | Opcodes.ACC_ABSTRACT, method, descriptor, null, null).visitEnd();
        writer.visitEnd();
        output.putNextEntry(new ZipEntry(API + name + ".class"));
        output.write(writer.toByteArray());
        output.closeEntry();
    }

    private IcecoreModList() {
    }
}
