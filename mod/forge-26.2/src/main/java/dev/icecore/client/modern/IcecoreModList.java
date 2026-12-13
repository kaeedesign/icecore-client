package dev.icecore.client.modern;

import dev.icecore.client.mods.IcecoreModScreens;
import dev.icecore.client.mods.IcecoreYourMods;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.Screen;
import net.minecraftforge.client.ConfigScreenHandler;
import net.minecraftforge.fml.ModList;
import net.minecraftforge.forgespi.language.IModInfo;

import java.util.List;
import java.util.function.BiFunction;

/** The installed Forge mods and their own settings screens. */
final class IcecoreModList {
    static void list(List<IcecoreYourMods.Entry> target) {
        Minecraft client = Minecraft.getInstance();
        for (IModInfo mod : ModList.getMods()) {
            String id = mod.getModId();
            if (id.equals("minecraft") || id.startsWith("icecore")) continue;
            BiFunction<Minecraft, Screen, Screen> factory = ConfigScreenHandler.getScreenFactoryFor(mod).orElse(null);
            target.add(new IcecoreYourMods.Entry(id, mod.getDisplayName(), mod.getVersion().toString(), mod.getDescription(), factory == null ? null : () -> {
                Screen screen = factory.apply(client, client.gui.screen());
                if (screen == null) throw new IllegalStateException("no screen");
                client.gui.setScreen(screen);
            }).icon(() -> IcecoreYourMods.fromJar(mod.getOwningFile().getFile().getFilePath(), mod.getLogoFile().orElse(null)))
                .search(() -> IcecoreModScreens.find(id, List.of(mod.getOwningFile().getFile().getFilePath()), Screen.class, () -> client.gui.screen(), client.options, screen -> client.gui.setScreen((Screen) screen))));
        }
    }

    private IcecoreModList() {
    }
}
