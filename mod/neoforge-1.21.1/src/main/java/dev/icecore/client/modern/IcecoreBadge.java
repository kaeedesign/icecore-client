package dev.icecore.client.modern;

import com.mojang.blaze3d.platform.NativeImage;
import com.mojang.blaze3d.systems.RenderSystem;
import com.mojang.blaze3d.vertex.VertexConsumer;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.Font;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.client.renderer.RenderType;
import net.minecraft.client.renderer.texture.DynamicTexture;
import net.minecraft.network.chat.Component;
import net.minecraft.network.chat.FormattedText;
import net.minecraft.network.chat.MutableComponent;
import net.minecraft.network.chat.Style;
import net.minecraft.resources.ResourceLocation;
import org.joml.Matrix4f;

import javax.imageio.ImageIO;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.Optional;
import java.util.UUID;

/**
 * The ICEMEDIA logo shown before the player's own name in the tab list and on their name tag.
 * <p>
 * 1.21.1 has no inline text objects, so the name gets a few leading spaces marked with a private insertion; the
 * tab list and name tag mixins draw the logo over that gap wherever vanilla draws such a marked name.
 */
public final class IcecoreBadge {
    private static final String MARKER = "icecore:icemedia_badge";
    /** Three default-font spaces: 8px of logo plus the 4px gap the 1.21.11 badge leaves before the name. */
    private static final String PADDING = "   ";
    public static final int SIZE = 8;
    private static final ResourceLocation[] TEXTURES = new ResourceLocation[8];
    static {
        for (int i = 0; i < TEXTURES.length; i++) TEXTURES[i] = ResourceLocation.fromNamespaceAndPath("icecore", i == 0 ? "gui/icemedia_badge" : "gui/icecore_plus_" + (i - 1));
    }
    /** 0 for the ICECORE logo, 1 to 7 for IceCore+ in its first to seventh year. */
    private static int variant(UUID id) {
        return dev.icecore.client.mods.IcecoreTags.plus(id) ? 1 + dev.icecore.client.mods.IcecoreTags.years(id) : 0;
    }
    private static boolean loaded;
    private static boolean unavailable;

    public static boolean isSelf(UUID id) {
        Minecraft client = Minecraft.getInstance();
        if (!IcecoreModernClient.badgeEnabled || id == null) return false;
        if (client.player != null && id.equals(client.player.getUUID())) return true;
        return id.equals(client.getUser().getProfileId());
    }

    /** The logo and, with IceCore+, a green plus; ready to prepend to a name. */
    public static MutableComponent prefix(UUID id) {
        MutableComponent start = Component.empty().append(Component.literal(PADDING).withStyle(Style.EMPTY.withInsertion(variant(id) == 0 ? MARKER : MARKER + "/" + (variant(id) - 1))));
        return start;
    }

    /** True for this player and for everyone else who plays with ICECORE right now. */
    public static boolean shows(UUID id) {
        return isSelf(id) || IcecoreModernClient.badgeEnabled && dev.icecore.client.mods.IcecoreTags.icecore(id);
    }

    /** Puts the logo in front of a chat line written by a player who has it. */
    public static Component chat(Component message) {
        net.minecraft.client.multiplayer.ClientPacketListener connection = Minecraft.getInstance().getConnection();
        if (message == null || connection == null || !IcecoreModernClient.badgeEnabled) return message;
        UUID sender = dev.icecore.client.mods.IcecoreTags.sender(message.getString(), name -> {
            net.minecraft.client.multiplayer.PlayerInfo info = connection.getPlayerInfo(name);
            return info == null ? null : info.getProfile().getId();
        });
        return sender != null && shows(sender) ? prefix(sender).append(message) : message;
    }

    private static int ticks;

    /** Once per tick in a world: prepares the logo and asks who else plays with ICECORE. */
    public static void tick() {
        ensureTexture();
        net.minecraft.client.multiplayer.ClientPacketListener connection = Minecraft.getInstance().getConnection();
        if (connection == null || ++ticks % 40 != 0) return;
        for (net.minecraft.client.multiplayer.PlayerInfo info : connection.getOnlinePlayers()) dev.icecore.client.mods.IcecoreTags.seen(info.getProfile().getId());
    }

    public static Component decorate(UUID id, Component name) {
        return prefix(id).append(name);
    }

    /** The picture of the badge gap found last; the mixins draw right after asking, on the render thread. */
    private static int current;

    private static boolean mark(String insertion) {
        if (insertion == null || !insertion.startsWith(MARKER)) return false;
        int level = insertion.length() == MARKER.length() + 2 ? insertion.charAt(MARKER.length() + 1) - '0' : -1;
        current = level >= 0 && level <= 6 ? level + 1 : 0;
        return true;
    }

    /** True if the text starts with the badge gap, i.e. the logo should be drawn at the text's start. */
    public static boolean isMarked(FormattedText text) {
        if (text == null) return false;
        Optional<Boolean> first = text.visit((style, content) -> content.isEmpty() ? Optional.empty() : Optional.of(mark(style.getInsertion())), Style.EMPTY);
        return first.orElse(false);
    }

    /** The same for one line of chat. */
    public static boolean isMarked(net.minecraft.util.FormattedCharSequence line) {
        boolean[] marked = {false};
        line.accept((index, style, letter) -> {
            marked[0] = mark(style.getInsertion());
            return false;
        });
        return marked[0];
    }

    /** Draws the logo in a GUI at the start of a marked text drawn at (x, y) with the given text colour. */
    public static void drawGui(GuiGraphics graphics, int x, int y, int color) {
        if (!ensureTexture()) return;
        // Like Font, a colour without alpha bits is drawn opaque.
        float alpha = (color & 0xFC000000) == 0 ? 1.0F : ((color >>> 24) & 0xFF) / 255.0F;
        RenderSystem.enableBlend();
        RenderSystem.defaultBlendFunc();
        graphics.setColor(1.0F, 1.0F, 1.0F, alpha);
        graphics.blit(TEXTURES[current], x, y, SIZE, SIZE, 0.0F, 0.0F, 32, 32, 32, 32);
        graphics.setColor(1.0F, 1.0F, 1.0F, 1.0F);
        RenderSystem.disableBlend();
    }

    /** Draws the logo in world space (name tags) at the start of a marked text drawn at (x, y). */
    public static void drawWorld(Matrix4f pose, MultiBufferSource buffers, Font.DisplayMode mode, float x, float y, int color, int light) {
        if (!ensureTexture()) return;
        RenderType type = switch (mode) {
            case SEE_THROUGH -> RenderType.textSeeThrough(TEXTURES[current]);
            case POLYGON_OFFSET -> RenderType.textPolygonOffset(TEXTURES[current]);
            default -> RenderType.text(TEXTURES[current]);
        };
        // Keep the logo's own colours; only take the text's transparency (e.g. the see-through name tag pass).
        int tint = (color & 0xFC000000) == 0 ? 0xFFFFFFFF : (color & 0xFF000000) | 0x00FFFFFF;
        VertexConsumer consumer = buffers.getBuffer(type);
        float left = x;
        float right = x + SIZE;
        float top = y;
        float bottom = y + SIZE;
        consumer.addVertex(pose, left, top, 0.0F).setColor(tint).setUv(0.0F, 0.0F).setLight(light);
        consumer.addVertex(pose, left, bottom, 0.0F).setColor(tint).setUv(0.0F, 1.0F).setLight(light);
        consumer.addVertex(pose, right, bottom, 0.0F).setColor(tint).setUv(1.0F, 1.0F).setLight(light);
        consumer.addVertex(pose, right, top, 0.0F).setColor(tint).setUv(1.0F, 0.0F).setLight(light);
    }

    /** Uploads the logo texture; must run on the render thread (called every client tick until it succeeds). */
    public static boolean ensureTexture() {
        if (loaded) return true;
        if (unavailable) return false;
        for (int i = 0; i < TEXTURES.length; i++) try (InputStream stream = IcecoreBadge.class.getResourceAsStream(i == 0 ? "/assets/icecore/textures/gui/icemedia-logo.png" : "/assets/icecore/textures/gui/icecore-plus-" + (i - 1) + ".png")) {
            BufferedImage logo = stream == null ? null : ImageIO.read(stream);
            if (logo == null) {
                unavailable = true;
                return false;
            }
            // Textures here have no mipmaps, so shrink the large logo smoothly up front to keep the tiny icon crisp.
            BufferedImage small = new BufferedImage(32, 32, BufferedImage.TYPE_INT_ARGB);
            Graphics2D graphics = small.createGraphics();
            graphics.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
            graphics.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
            graphics.drawImage(logo, 0, 0, 32, 32, null);
            graphics.dispose();
            ByteArrayOutputStream png = new ByteArrayOutputStream();
            ImageIO.write(small, "png", png);
            NativeImage image = NativeImage.read(png.toByteArray());
            Minecraft.getInstance().getTextureManager().register(TEXTURES[i], new DynamicTexture(image));
        } catch (Exception error) {
            unavailable = true;
        }
        loaded = !unavailable;
        return loaded;
    }

    private IcecoreBadge() {
    }
}
