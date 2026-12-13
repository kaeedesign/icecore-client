package dev.icecore.client.fabric;

import com.mojang.authlib.GameProfile;
import com.mojang.blaze3d.platform.GLX;
import com.mojang.blaze3d.platform.GlStateManager;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.render.DiffuseLighting;
import net.minecraft.client.render.entity.EntityRenderDispatcher;
import net.minecraft.entity.player.OtherClientPlayerEntity;

import java.util.HashMap;
import java.util.IdentityHashMap;
import java.util.Map;
import java.util.UUID;

/** Lit, slowly turning 3D player models for the skin library cards. */
public final class IcecoreFabricSkinPreview {
    private static final Map<String, OtherClientPlayerEntity> ENTITIES = new HashMap<String, OtherClientPlayerEntity>();
    private static final Map<Object, IcecoreFabricSkins.Skin> SKINS = new IdentityHashMap<Object, IcecoreFabricSkins.Skin>();
    private static Object world;

    /** The library skin a preview entity is wearing, or null for real players. */
    public static IcecoreFabricSkins.Skin skinOf(Object entity) {
        return SKINS.isEmpty() ? null : SKINS.get(entity);
    }

    /**
     * Draws the skin standing on (centerX, feetY) in GUI pixels; {@code height} is the model height in pixels.
     * {@code spin} turns the model, {@code time} (seconds) drives the idle walk animation.
     */
    public static void render(IcecoreFabricSkins.Skin skin, float centerX, float feetY, float height, float spin, float time, float hover) {
        MinecraftClient client = MinecraftClient.getInstance();
        if (client.world == null || client.player == null) return;
        OtherClientPlayerEntity entity = entity(client, skin);
        entity.ticksAlive = (int) (time * 20.0F);
        float stride = 0.12F + hover * 0.28F;
        entity.field_6748 = stride;
        entity.field_6749 = stride;
        entity.field_6750 = time * (2.2F + hover * 2.0F);
        entity.bodyYaw = entity.prevBodyYaw = 0.0F;
        entity.headYaw = entity.prevHeadYaw = (float) Math.sin(time * 0.9F) * 12.0F;
        entity.yaw = entity.prevYaw = 0.0F;
        entity.pitch = entity.prevPitch = (float) Math.sin(time * 0.7F) * 4.0F;

        float scale = height / 1.8F;
        GlStateManager.enableColorMaterial();
        GlStateManager.enableDepthTest();
        GlStateManager.pushMatrix();
        GlStateManager.translate(centerX, feetY, 100.0F);
        GlStateManager.scale(-scale, scale, scale);
        GlStateManager.rotate(180.0F, 0.0F, 0.0F, 1.0F);
        // Light from the front-left like the inventory, but the model turns underneath it so the shading moves across it.
        GlStateManager.rotate(135.0F, 0.0F, 1.0F, 0.0F);
        DiffuseLighting.enableNormally();
        GlStateManager.rotate(-135.0F, 0.0F, 1.0F, 0.0F);
        GlStateManager.rotate(-8.0F, 1.0F, 0.0F, 0.0F);
        GlStateManager.rotate(spin, 0.0F, 1.0F, 0.0F);
        EntityRenderDispatcher dispatcher = client.getEntityRenderManager();
        dispatcher.setYaw(180.0F);
        dispatcher.setRenderShadows(false);
        dispatcher.render(entity, 0.0D, 0.0D, 0.0D, 0.0F, 1.0F);
        dispatcher.setRenderShadows(true);
        GlStateManager.popMatrix();
        DiffuseLighting.disable();
        GlStateManager.disableRescaleNormal();
        GlStateManager.activeTexture(GLX.lightmapTextureUnit);
        GlStateManager.disableTexture();
        GlStateManager.activeTexture(GLX.textureUnit);
        GlStateManager.enableTexture();
    }

    private static OtherClientPlayerEntity entity(MinecraftClient client, IcecoreFabricSkins.Skin skin) {
        if (world != client.world) {
            ENTITIES.clear();
            SKINS.clear();
            world = client.world;
        }
        OtherClientPlayerEntity entity = ENTITIES.get(skin.id);
        if (entity == null) {
            entity = new OtherClientPlayerEntity(client.world, new GameProfile(UUID.randomUUID(), skin.name.isEmpty() ? "Skin" : skin.name));
            // Show the hat, jacket, sleeve and trouser layers.
            entity.getDataTracker().setProperty(10, (byte) 127);
            // Far below the world so its name tag is never drawn.
            entity.refreshPositionAndAngles(client.player.x, -4096.0D, client.player.z, 0.0F, 0.0F);
            ENTITIES.put(skin.id, entity);
            SKINS.put(entity, skin);
        }
        return entity;
    }

    private IcecoreFabricSkinPreview() {
    }
}
