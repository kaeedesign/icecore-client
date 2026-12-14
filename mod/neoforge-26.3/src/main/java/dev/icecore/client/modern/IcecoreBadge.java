package dev.icecore.client.modern;

import com.mojang.blaze3d.font.GlyphInfo;
import com.mojang.renderpearl.api.pipeline.RenderPipeline;
import com.mojang.blaze3d.platform.NativeImage;
import com.mojang.renderpearl.api.textures.GpuTextureView;
import com.mojang.blaze3d.vertex.VertexConsumer;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.Font;
import net.minecraft.client.gui.GlyphSource;
import net.minecraft.client.gui.font.GlyphRenderTypes;
import net.minecraft.client.gui.font.PlainTextRenderable;
import net.minecraft.client.gui.font.SingleSpriteSource;
import net.minecraft.client.gui.font.TextRenderable;
import net.minecraft.client.gui.font.glyphs.BakedGlyph;
import net.minecraft.client.renderer.rendertype.RenderType;
import net.minecraft.client.renderer.texture.DynamicTexture;
import net.minecraft.network.chat.Component;
import net.minecraft.network.chat.FontDescription;
import net.minecraft.network.chat.MutableComponent;
import net.minecraft.network.chat.Style;
import net.minecraft.network.chat.contents.objects.PlayerSprite;
import net.minecraft.resources.Identifier;
import net.minecraft.world.item.component.ResolvableProfile;
import org.joml.Matrix4fc;

import javax.imageio.ImageIO;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.UUID;

/**
 * The ICEMEDIA logo shown before the player's own name in the tab list and on their name tag.
 * <p>
 * It's an inline text "player head" object whose profile is a private marker: {@code PlayerGlyphProviderMixin}
 * swaps the head glyph for the logo, so it renders anywhere vanilla draws text, including world-space name tags.
 */
public final class IcecoreBadge {
    private static final UUID MARKER_ID = UUID.fromString("1cec0e00-1ced-4ed1-a000-000000000001");
    public static final ResolvableProfile MARKER = ResolvableProfile.createUnresolved(MARKER_ID);
    private static final UUID[] MARKER_IDS = new UUID[8];
    private static final ResolvableProfile[] MARKERS = new ResolvableProfile[8];
    static {
        for (int i = 0; i < MARKERS.length; i++) {
            MARKER_IDS[i] = new UUID(MARKER_ID.getMostSignificantBits(), MARKER_ID.getLeastSignificantBits() + i);
            MARKERS[i] = i == 0 ? MARKER : ResolvableProfile.createUnresolved(MARKER_IDS[i]);
        }
    }
    /** The picture of the marker found last; the glyph provider asks for its source right after. */
    private static int current;
    private static final Identifier[] TEXTURES = new Identifier[8];
    static {
        for (int i = 0; i < TEXTURES.length; i++) TEXTURES[i] = Identifier.fromNamespaceAndPath("icecore", i == 0 ? "gui/icemedia_badge" : "gui/icecore_plus_" + (i - 1));
    }
    /** 0 for the ICECORE logo, 1 to 7 for IceCore+ in its first to seventh year. */
    private static int variant(UUID id) {
        return dev.icecore.client.mods.IcecoreTags.plus(id) ? 1 + dev.icecore.client.mods.IcecoreTags.years(id) : 0;
    }
    private static final GlyphInfo INFO = GlyphInfo.simple(8.0F);
    private static final GlyphRenderTypes[] RENDER_TYPES = new GlyphRenderTypes[8];
    private static boolean loaded;
    private static boolean unavailable;
    private static final GlyphSource[] SOURCES = new GlyphSource[8];
    static {
        for (int i = 0; i < SOURCES.length; i++) SOURCES[i] = new SingleSpriteSource(new LogoGlyph(i));
    }

    public static boolean isSelf(UUID id) {
        Minecraft client = Minecraft.getInstance();
        if (!IcecoreModernClient.badgeEnabled || id == null) return false;
        if (client.player != null && id.equals(client.player.getUUID())) return true;
        return id.equals(client.getUser().getProfileId());
    }

    public static boolean isMarker(FontDescription.PlayerSprite sprite) {
        for (int i = 0; i < MARKERS.length; i++) if (sprite.profile() == MARKERS[i]) { current = i; return true; }
        try {
            UUID found = sprite.profile().partialProfile().id();
            for (int i = 0; i < MARKER_IDS.length; i++) if (MARKER_IDS[i].equals(found)) { current = i; return true; }
            return false;
        } catch (RuntimeException error) {
            return false;
        }
    }

    /** The logo and, with IceCore+, a green plus; ready to prepend to a name. */
    public static MutableComponent prefix(UUID id) {
        MutableComponent start = Component.empty().append(Component.object(new PlayerSprite(MARKERS[variant(id)], false)));
        return start.append(" ");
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
            return info == null ? null : info.getProfile().id();
        });
        return sender != null && shows(sender) ? prefix(sender).append(message) : message;
    }

    private static int ticks;

    /** Once per tick in a world: prepares the logo and asks who else plays with ICECORE. */
    public static void tick() {
        ensureTexture();
        net.minecraft.client.multiplayer.ClientPacketListener connection = Minecraft.getInstance().getConnection();
        if (connection == null || ++ticks % 40 != 0) return;
        for (net.minecraft.client.multiplayer.PlayerInfo info : connection.getOnlinePlayers()) dev.icecore.client.mods.IcecoreTags.seen(info.getProfile().id());
    }

    public static Component decorate(UUID id, Component name) {
        return prefix(id).append(name);
    }

    /** The glyph source drawing the logo in place of the marker profile's player head. */
    public static GlyphSource glyphSource() {
        return SOURCES[current];
    }

    private static GlyphRenderTypes renderTypes(int variant) {
        if (RENDER_TYPES[variant] == null) RENDER_TYPES[variant] = GlyphRenderTypes.createForColorTexture(TEXTURES[variant]);
        return RENDER_TYPES[variant];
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
            Minecraft.getInstance().getTextureManager().register(TEXTURES[i], new DynamicTexture(() -> "ICEMEDIA badge", image));
        } catch (Exception error) {
            unavailable = true;
        }
        loaded = !unavailable;
        return loaded;
    }

    private static final class LogoGlyph implements BakedGlyph {
        private final int variant;

        LogoGlyph(int variant) {
            this.variant = variant;
        }

        @Override
        public GlyphInfo info() {
            return INFO;
        }

        @Override
        public TextRenderable.Styled createGlyph(float x, float y, int color, int shadowColor, Style style, float boldOffset, float shadowOffset) {
            // Sit on the letters of the font actually in use: resource packs with their own (TrueType) fonts put the
            // letters lower or make them taller than the built-in one, and a fixed box then floats above the name.
            float top = y - 1.0F, size = 8.0F;
            TextRenderable letter = referenceLetter(x, y, color, style);
            if (letter != null) {
                float height = letter.bottom() - letter.top();
                if (height > 2.0F && height < 40.0F) {
                    size = Math.max(8.0F, Math.min(height + 1.0F, 12.0F));
                    top = (letter.top() + letter.bottom()) / 2.0F - size / 2.0F;
                }
            }
            return new LogoInstance(x, y, color, style, variant, top, size);
        }
    }

    private static java.lang.reflect.Field providerField;
    private static boolean providerMissing;

    /** A capital H of the font the name is written in, placed where the logo goes. */
    private static TextRenderable referenceLetter(float x, float y, int color, Style style) {
        if (providerMissing) return null;
        try {
            Font font = Minecraft.getInstance().font;
            if (providerField == null) {
                for (java.lang.reflect.Field field : Font.class.getDeclaredFields()) {
                    if (field.getType() == Font.Provider.class) { field.setAccessible(true); providerField = field; break; }
                }
                if (providerField == null) { providerMissing = true; return null; }
            }
            Font.Provider provider = (Font.Provider) providerField.get(font);
            FontDescription description = style.getFont() instanceof FontDescription.Resource resource ? resource : FontDescription.DEFAULT;
            BakedGlyph glyph = provider.glyphs(description).getGlyph('H');
            return glyph == null ? null : glyph.createGlyph(x, y, color, 0, Style.EMPTY.withFont(description), 0.0F, 0.0F);
        } catch (ReflectiveOperationException | RuntimeException error) {
            providerMissing = true;
            return null;
        }
    }

    private record LogoInstance(float x, float y, int color, Style style, int variant, float boxTop, float size) implements PlainTextRenderable {
        @Override
        public float width() {
            return size;
        }

        @Override
        public float top() {
            return boxTop;
        }

        @Override
        public float bottom() {
            return boxTop + size;
        }

        @Override
        public int shadowColor() {
            return 0;
        }

        @Override
        public float shadowOffset() {
            return 0.0F;
        }

        @Override
        public int color() {
            // Keep the logo's own colours; only take the text's transparency (e.g. the see-through name tag pass).
            return (color & 0xFF000000) | 0x00FFFFFF;
        }

        @Override
        public void renderSprite(Matrix4fc pose, VertexConsumer consumer, int light, float offsetX, float offsetY, float z, int tint) {
            float left = offsetX + left();
            float right = offsetX + right();
            float top = offsetY + top();
            float bottom = offsetY + bottom();
            consumer.addVertex(pose, left, top, z).setUv(0.0F, 0.0F).setColor(tint).setLight(light);
            consumer.addVertex(pose, left, bottom, z).setUv(0.0F, 1.0F).setColor(tint).setLight(light);
            consumer.addVertex(pose, right, bottom, z).setUv(1.0F, 1.0F).setColor(tint).setLight(light);
            consumer.addVertex(pose, right, top, z).setUv(1.0F, 0.0F).setColor(tint).setLight(light);
        }

        @Override
        public RenderType renderType(Font.DisplayMode mode) {
            return renderTypes(variant).select(mode);
        }

        @Override
        public RenderPipeline guiPipeline() {
            return renderTypes(variant).guiPipeline();
        }

        @Override
        public GpuTextureView textureView() {
            ensureTexture();
            return Minecraft.getInstance().getTextureManager().getTexture(TEXTURES[variant]).getTextureView();
        }
    }

    private IcecoreBadge() {
    }
}
