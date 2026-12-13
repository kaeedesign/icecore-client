package dev.icecore.client;

import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.ChatLine;
import net.minecraft.client.gui.GuiIngame;
import net.minecraft.client.gui.GuiNewChat;
import net.minecraft.client.renderer.GlStateManager;
import net.minecraft.entity.player.EntityPlayer;
import net.minecraft.util.MathHelper;
import net.minecraftforge.fml.relauncher.ReflectionHelper;

import java.util.List;

/** The vanilla chat with the ICECORE logo in front of marked lines. */
public final class IcecoreChatGui extends GuiNewChat {
    private static boolean tried;
    private final Minecraft client;

    private IcecoreChatGui(Minecraft client) {
        super(client);
        this.client = client;
    }

    static void install() {
        Minecraft client = Minecraft.getMinecraft();
        if (tried || client.ingameGUI == null) return;
        tried = true;
        // Another mod may have its own chat; leave that one alone.
        if (client.ingameGUI.getChatGUI().getClass() != GuiNewChat.class) return;
        try {
            ReflectionHelper.setPrivateValue(GuiIngame.class, client.ingameGUI, new IcecoreChatGui(client), "persistantChatGUI", "field_73840_e");
        } catch (RuntimeException error) {
            System.out.println("[ICECORE] the chat badge is unavailable: " + error);
        }
    }

    static boolean installed() {
        return Minecraft.getMinecraft().ingameGUI.getChatGUI() instanceof IcecoreChatGui;
    }

    private boolean unavailable;

    @Override
    public void drawChat(int updateCounter) {
        super.drawChat(updateCounter);
        if (unavailable) return;
        try {
            drawBadges(updateCounter);
        } catch (RuntimeException error) {
            // Without the logos the chat still works.
            unavailable = true;
            System.out.println("[ICECORE] the chat badge is unavailable: " + error);
        }
    }

    private void drawBadges(int updateCounter) {
        if (client.gameSettings.chatVisibility == EntityPlayer.EnumChatVisibility.HIDDEN) return;
        List<ChatLine> lines = ReflectionHelper.getPrivateValue(GuiNewChat.class, this, "drawnChatLines", "field_146253_i");
        int scroll = ReflectionHelper.<Integer, GuiNewChat>getPrivateValue(GuiNewChat.class, this, "scrollPos", "field_146250_j");
        float scale = getChatScale();
        float opacity = client.gameSettings.chatOpacity * 0.9F + 0.1F;
        GlStateManager.pushMatrix();
        GlStateManager.translate(2.0F, 20.0F, 0.0F);
        GlStateManager.scale(scale, scale, 1.0F);
        for (int i = 0; i + scroll < lines.size() && i < getLineCount(); i++) {
            ChatLine line = lines.get(i + scroll);
            if (line == null) continue;
            int age = updateCounter - line.getUpdatedCounter();
            if (age >= 200 && !getChatOpen() || !IcecoreForgeBadge.marked(line.getChatComponent().getFormattedText())) continue;
            double fade = MathHelper.clamp_double((1.0 - age / 200.0) * 10.0, 0.0, 1.0);
            float alpha = (getChatOpen() ? 1.0F : (float) (fade * fade)) * opacity;
            if (alpha > 0.015F) IcecoreForgeBadge.draw(0.0F, -i * 9 - 8, alpha);
        }
        GlStateManager.popMatrix();
    }
}
