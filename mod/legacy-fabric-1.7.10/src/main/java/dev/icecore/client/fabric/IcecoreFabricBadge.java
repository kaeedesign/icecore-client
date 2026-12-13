package dev.icecore.client.fabric;

import dev.icecore.client.fabric.GlStateManager;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.DrawableHelper;
import net.minecraft.client.texture.NativeImageBackedTexture;
import net.minecraft.util.Identifier;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.InputStream;
import java.util.UUID;

/** The small ICEMEDIA logo shown next to the names of ICECORE players. */
public final class IcecoreFabricBadge {
    /** Invisible formatting codes plus three spaces that reserve room for the 8px logo in front of a name. */
    public static final String MARKER = "\u00a7r\u00a7r   ";
    public static final int SPACE = 12;
    private static final Identifier[] TEXTURES = new Identifier[8];
    private static boolean unavailable;

    public static boolean isSelf(UUID id) {
        MinecraftClient client = MinecraftClient.getInstance();
        return IcecoreFabricClient.badgeEnabled && id != null && client.getSession().getProfile() != null
            && id.equals(client.getSession().getProfile().getId());
    }

    /** True for this player and for everyone else who plays with ICECORE right now. */
    public static boolean shows(UUID id) {
        return isSelf(id) || IcecoreFabricClient.badgeEnabled && dev.icecore.client.mods.IcecoreTags.icecore(id);
    }

    /** Room for the picture: the ICECORE logo, or with IceCore+ the logo in the colour of the player's years. */
    public static String prefix(UUID id) {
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


    /** A chat line with the logo when the player who wrote it has it. */
    public static net.minecraft.text.Text chat(net.minecraft.text.Text message) {
        MinecraftClient client = MinecraftClient.getInstance();
        if (message == null || client.world == null || !IcecoreFabricClient.badgeEnabled) return message;
        UUID sender = dev.icecore.client.mods.IcecoreTags.sender(message.asUnformattedString(), IcecoreFabricBadge::player);
        return sender != null && shows(sender) ? new net.minecraft.text.LiteralText(prefix(sender)).append(message) : message;
    }

    private static UUID player(String name) {
        MinecraftClient client = MinecraftClient.getInstance();
        for (Object entry : client.world.playerEntities) {
            net.minecraft.entity.player.PlayerEntity player = (net.minecraft.entity.player.PlayerEntity) entry;
            if (player.getGameProfile().getName().equals(name)) return player.getGameProfile().getId();
        }
        return null;
    }

    private static int ticks;

    /** Once per tick: asks who else plays with ICECORE. */
    public static void tick() {
        MinecraftClient client = MinecraftClient.getInstance();
        if (client.world == null || ++ticks % 40 != 0) return;
        for (Object entry : client.world.playerEntities) dev.icecore.client.mods.IcecoreTags.seen(((net.minecraft.entity.player.PlayerEntity) entry).getGameProfile().getId());
    }

    /** Draws the 8x8 logo with its top-left corner at (x, y) in the current GL space; alpha is 0-1. */
    /** Draws the picture of a player's badge. */
    public static void draw(float x, float y, float alpha, int variant) {
        current = variant;
        draw(x, y, alpha);
    }

    public static void draw(float x, float y, float alpha) {
        Identifier logo = texture(current);
        if (logo == null) return;
        MinecraftClient.getInstance().getTextureManager().bindTexture(logo);
        GlStateManager.enableTexture();
        GlStateManager.enableBlend();
        GlStateManager.blendFuncSeparate(770, 771, 1, 0);
        GlStateManager.color(1.0F, 1.0F, 1.0F, alpha);
        DrawableHelper.drawTexture(Math.round(x), Math.round(y), 0.0F, 0.0F, 8, 8, 8, 8, 8.0F, 8.0F);
        GlStateManager.color(1.0F, 1.0F, 1.0F, 1.0F);
    }

    private static Identifier texture(int variant) {
        if (TEXTURES[variant] != null) return TEXTURES[variant];
        if (unavailable) return TEXTURES[0];
        try (InputStream stream = IcecoreFabricBadge.class.getResourceAsStream(variant == 0 ? "/assets/icecore/textures/gui/icemedia-logo.png" : "/assets/icecore/textures/gui/icecore-plus-" + (variant - 1) + ".png")) {
            BufferedImage source = stream == null ? null : ImageIO.read(stream);
            if (source == null) {
                if (variant == 0) unavailable = true;
                return TEXTURES[0];
            }
            // Minecraft textures have no mipmaps, so shrink the logo smoothly up front to keep the tiny icon crisp.
            BufferedImage image = new BufferedImage(32, 32, BufferedImage.TYPE_INT_ARGB);
            java.awt.Graphics2D graphics = image.createGraphics();
            graphics.setRenderingHint(java.awt.RenderingHints.KEY_INTERPOLATION, java.awt.RenderingHints.VALUE_INTERPOLATION_BICUBIC);
            graphics.setRenderingHint(java.awt.RenderingHints.KEY_RENDERING, java.awt.RenderingHints.VALUE_RENDER_QUALITY);
            graphics.drawImage(source, 0, 0, 32, 32, null);
            graphics.dispose();
            TEXTURES[variant] = MinecraftClient.getInstance().getTextureManager().registerDynamicTexture("icecore_badge" + variant, new NativeImageBackedTexture(image));
        } catch (Exception error) {
            unavailable = true;
        }
        return TEXTURES[variant] != null ? TEXTURES[variant] : TEXTURES[0];
    }

    private IcecoreFabricBadge() {
    }
}
