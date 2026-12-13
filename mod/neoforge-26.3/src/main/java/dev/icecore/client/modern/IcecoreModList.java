package dev.icecore.client.modern;

import dev.icecore.client.mods.IcecoreModScreens;
import dev.icecore.client.mods.IcecoreYourMods;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.Screen;
import net.neoforged.fml.ModContainer;
import net.neoforged.fml.ModList;
import net.neoforged.neoforge.client.gui.IConfigScreenFactory;
import net.neoforged.neoforgespi.language.IModInfo;

import java.util.List;

/** The installed NeoForge mods and their own settings screens. */
final class IcecoreModList {
    static void list(List<IcecoreYourMods.Entry> target) {
        Minecraft client = Minecraft.getInstance();
        for (IModInfo mod : ModList.get().getMods()) {
            String id = mod.getModId();
            if (id.equals("minecraft") || id.startsWith("icecore")) continue;
            ModContainer container = ModList.get().getModContainerById(id).orElse(null);
            IConfigScreenFactory factory = IConfigScreenFactory.getForMod(mod).orElse(null);
            target.add(new IcecoreYourMods.Entry(id, mod.getDisplayName(), mod.getVersion().toString(), mod.getDescription(), factory == null || container == null ? null : () -> {
                Screen screen = factory.createScreen(container, client.gui.screen());
                if (screen == null) throw new IllegalStateException("no screen");
                client.gui.setScreen(screen);
            }).icon(() -> IcecoreYourMods.fromJar(mod.getOwningFile().getFile().getFilePath(), mod.getLogoFile().orElse(null)))
                .search(() -> IcecoreModScreens.find(id, List.of(mod.getOwningFile().getFile().getFilePath()), Screen.class, () -> client.gui.screen(), client.options, screen -> client.gui.setScreen((Screen) screen))));
        }
    }

    private IcecoreModList() {
    }
}
