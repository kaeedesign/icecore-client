package dev.icecore.client;

import dev.icecore.client.mods.IcecoreTags;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiIngame;
import net.minecraft.client.gui.GuiPlayerTabOverlay;
import net.minecraft.client.network.NetworkPlayerInfo;
import net.minecraftforge.fml.relauncher.ReflectionHelper;

/** The vanilla tab list with group tags in front of the names. */
public final class IcecoreTabList extends GuiPlayerTabOverlay {
    private static boolean installed;

    private IcecoreTabList(Minecraft minecraft, GuiIngame hud) {
        super(minecraft, hud);
    }

    static void install() {
        Minecraft minecraft = Minecraft.getMinecraft();
        if (installed || minecraft.ingameGUI == null) return;
        installed = true;
        // Another mod may have its own tab list; leave that one alone.
        if (minecraft.ingameGUI.getTabList().getClass() != GuiPlayerTabOverlay.class) return;
        try {
            ReflectionHelper.setPrivateValue(GuiIngame.class, minecraft.ingameGUI, new IcecoreTabList(minecraft, minecraft.ingameGUI), "overlayPlayerList", "field_175196_v");
        } catch (RuntimeException error) {
            System.out.println("[ICECORE] group tags are unavailable: " + error);
        }
    }

    @Override
    public String getPlayerName(NetworkPlayerInfo info) {
        String name = super.getPlayerName(info);
        String tag = IcecoreTags.of(info.getGameProfile().getId());
        if (tag != null) name = "\u00a7b" + tag + "\u00a7r" + name;
        return IcecoreForgeBadge.shows(info.getGameProfile().getId()) ? IcecoreForgeBadge.prefix(info.getGameProfile().getId()) + name : name;
    }

    /** Runs once for every row, right after its name was drawn. */
    @Override
    protected void drawPing(int width, int x, int y, NetworkPlayerInfo info) {
        Minecraft client = Minecraft.getMinecraft();
        if (IcecoreForgeBadge.shows(info.getGameProfile().getId())) {
            boolean heads = client.isIntegratedServerRunning() || client.getNetHandler().getNetworkManager().getIsencrypted();
            IcecoreForgeBadge.draw(x + (heads ? 9 : 0), y, 1.0F, IcecoreForgeBadge.variant(info.getGameProfile().getId()));
        }
        super.drawPing(width, x, y, info);
    }
}
