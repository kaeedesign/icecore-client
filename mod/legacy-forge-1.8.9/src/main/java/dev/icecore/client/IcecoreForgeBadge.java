package dev.icecore.client;

import dev.icecore.client.mods.IcecoreTags;
import net.minecraft.client.Minecraft;
import net.minecraft.client.entity.EntityPlayerSP;
import net.minecraft.client.gui.FontRenderer;
import net.minecraft.client.gui.Gui;
import net.minecraft.client.network.NetworkPlayerInfo;
import net.minecraft.client.renderer.GlStateManager;
import net.minecraft.client.renderer.entity.RenderManager;
import net.minecraft.client.renderer.texture.DynamicTexture;
import net.minecraft.entity.player.EntityPlayer;
import net.minecraft.scoreboard.Team;
import net.minecraft.util.ChatComponentText;
import net.minecraft.util.IChatComponent;
import net.minecraft.util.ResourceLocation;

import javax.imageio.ImageIO;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.InputStream;
import java.util.UUID;

/** The logo next to the names of players with ICECORE: tab list, name tag and chat. */
final class IcecoreForgeBadge {
    /** Invisible formatting codes plus three spaces that reserve room for the 8px logo. */
    static final String MARKER = "\u00a7r\u00a7r   ";
    private static final ResourceLocation[] TEXTURES = new ResourceLocation[8];
    private static boolean unavailable;
    private static int ticks;

    static boolean shows(UUID id) {
        Minecraft client = Minecraft.getMinecraft();
        return id != null && (id.equals(client.getSession().getProfile().getId()) || IcecoreTags.icecore(id));
    }

    /** Room for the picture: the ICECORE logo, or with IceCore+ the logo in the colour of the player's years. */
    static String prefix(UUID id) {
        return marker(variant(id));
    }

    /** 0 for the ICECORE logo, 1 to 7 for IceCore+ in its first to seventh year. */
    public static int variant(UUID id) {
        return dev.icecore.client.mods.IcecoreTags.plus(id) ? 1 + dev.icecore.client.mods.IcecoreTags.years(id) : 0;
    }

    /** The invisible gap for a picture: one "\u00a7r" more for each IceCore+ picture. */
    public static String marker(int variant) {
        StringBuilder gap = new StringBuilder();
        for (int i = 0; i < variant; i++) gap.append("\u00a7r");
        return gap.append(MARKER).toString();
    }

    private static final java.util.regex.Pattern GAP = java.util.regex.Pattern.compile("((?:\u00a7r){2,9})   ");
    /** The picture of the gap found last; drawing follows right after on the render thread. */
    private static int current;

    /** Finds a badge gap in the text and remembers its picture. */
    public static boolean marked(String text) {
        if (text == null) return false;
        java.util.regex.Matcher match = GAP.matcher(text);
        if (!match.find()) return false;
        current = Math.min(7, match.group(1).length() / 2 - 2);
        return true;
    }

    /** The same, only for a gap at the very start. */
    public static boolean startsMarked(String text) {
        return text != null && text.startsWith("\u00a7r\u00a7r") && marked(text) && GAP.matcher(text).lookingAt();
    }


    static void tick() {
        Minecraft client = Minecraft.getMinecraft();
        if (client.theWorld == null || client.getNetHandler() == null || ++ticks % 40 != 0) return;
        for (NetworkPlayerInfo info : client.getNetHandler().getPlayerInfoMap()) IcecoreTags.seen(info.getGameProfile().getId());
    }

    static IChatComponent chat(IChatComponent message) {
        Minecraft client = Minecraft.getMinecraft();
        if (message == null || client.getNetHandler() == null) return message;
        UUID sender = IcecoreTags.sender(message.getUnformattedText(), name -> {
            NetworkPlayerInfo info = client.getNetHandler().getPlayerInfo(name);
            return info == null ? null : info.getGameProfile().getId();
        });
        return sender != null && shows(sender) ? new ChatComponentText(prefix(sender)).appendSibling(message) : message;
    }

    /** Draws the picture of a player's badge. */
    static void draw(float x, float y, float alpha, int variant) {
        current = variant;
        draw(x, y, alpha);
    }

    static void draw(float x, float y, float alpha) {
        ResourceLocation logo = texture(current);
        if (logo == null) return;
        Minecraft.getMinecraft().getTextureManager().bindTexture(logo);
        GlStateManager.enableTexture2D();
        GlStateManager.enableBlend();
        GlStateManager.tryBlendFuncSeparate(770, 771, 1, 0);
        GlStateManager.color(1.0F, 1.0F, 1.0F, alpha);
        Gui.drawModalRectWithCustomSizedTexture(Math.round(x), Math.round(y), 0.0F, 0.0F, 8, 8, 8.0F, 8.0F);
        GlStateManager.color(1.0F, 1.0F, 1.0F, 1.0F);
    }

    /** Left of the name tag the game just drew at this place. */
    static void nameTag(EntityPlayer player, double x, double y, double z) {
        Minecraft client = Minecraft.getMinecraft();
        EntityPlayerSP self = client.thePlayer;
        RenderManager manager = client.getRenderManager();
        UUID id = player.getGameProfile().getId();
        if (self == null || player == manager.livingPlayer || !Minecraft.isGuiEnabled() || player.isSneaking() || player.isInvisibleToPlayer(self) || player.riddenByEntity != null || !shows(id) || !teamShows(player, self)) return;
        double distance = player.getDistanceSqToEntity(manager.livingPlayer);
        if (distance >= 4096.0) return;
        // A line with the health moves the name up.
        if (distance < 100.0 && player.getWorldScoreboard().getObjectiveInDisplaySlot(2) != null) y += 9.0F * 1.15F * 0.026666667F;
        FontRenderer font = client.fontRendererObj;
        int variant = variant(id);
        int left = -font.getStringWidth(player.getDisplayName().getFormattedText()) / 2 - 11;
        GlStateManager.pushMatrix();
        GlStateManager.translate((float) x, (float) y + player.height + 0.5F, (float) z);
        GlStateManager.rotate(-manager.playerViewY, 0.0F, 1.0F, 0.0F);
        GlStateManager.rotate(manager.playerViewX * (client.gameSettings.thirdPersonView == 2 ? -1 : 1), 1.0F, 0.0F, 0.0F);
        GlStateManager.scale(-0.026666668F, -0.026666668F, 0.026666668F);
        GlStateManager.disableLighting();
        GlStateManager.depthMask(false);
        GlStateManager.enableBlend();
        // First faintly through walls, then fully where nothing is in front: like the name itself.
        GlStateManager.disableDepth();
        draw(left, 0.0F, 0.125F, variant);
        GlStateManager.enableDepth();
        GlStateManager.depthMask(true);
        draw(left, 0.0F, 1.0F, variant);
        GlStateManager.enableLighting();
        GlStateManager.disableBlend();
        GlStateManager.color(1.0F, 1.0F, 1.0F, 1.0F);
        GlStateManager.popMatrix();
    }

    private static boolean teamShows(EntityPlayer player, EntityPlayerSP self) {
        Team team = player.getTeam();
        if (team == null) return true;
        Team own = self.getTeam();
        switch (team.getNameTagVisibility()) {
            case NEVER: return false;
            case HIDE_FOR_OTHER_TEAMS: return own == null || team.isSameTeam(own);
            case HIDE_FOR_OWN_TEAM: return own == null || !team.isSameTeam(own);
            default: return true;
        }
    }

    private static ResourceLocation texture(int variant) {
        if (TEXTURES[variant] != null) return TEXTURES[variant];
        if (unavailable) return TEXTURES[0];
        try (InputStream stream = IcecoreForgeBadge.class.getResourceAsStream(variant == 0 ? "/assets/icecore/textures/gui/icemedia-logo.png" : "/assets/icecore/textures/gui/icecore-plus-" + (variant - 1) + ".png")) {
            BufferedImage source = stream == null ? null : ImageIO.read(stream);
            if (source == null) {
                if (variant == 0) unavailable = true;
                return TEXTURES[0];
            }
            BufferedImage image = new BufferedImage(32, 32, BufferedImage.TYPE_INT_ARGB);
            Graphics2D graphics = image.createGraphics();
            graphics.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
            graphics.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
            graphics.drawImage(source, 0, 0, 32, 32, null);
            graphics.dispose();
            TEXTURES[variant] = Minecraft.getMinecraft().getTextureManager().getDynamicTextureLocation("icecore_badge" + variant, new DynamicTexture(image));
        } catch (Exception error) {
            unavailable = true;
        }
        return TEXTURES[variant] != null ? TEXTURES[variant] : TEXTURES[0];
    }

    private IcecoreForgeBadge() {
    }
}
