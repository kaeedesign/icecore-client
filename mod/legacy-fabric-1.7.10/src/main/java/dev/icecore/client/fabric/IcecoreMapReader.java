package dev.icecore.client.fabric;

import dev.icecore.client.mods.IcecoreMap;
import dev.icecore.client.mods.IcecoreMapKinds;
import net.minecraft.block.Block;
import net.minecraft.block.material.Material;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.world.ClientWorld;
import net.minecraft.entity.Entity;
import net.minecraft.entity.ItemEntity;
import net.minecraft.entity.mob.MobEntity;
import net.minecraft.entity.mob.Monster;
import net.minecraft.entity.player.PlayerEntity;
import net.minecraft.util.math.BlockPos;
import net.minecraft.world.LightType;
import net.minecraft.world.chunk.Chunk;

import java.io.InputStream;
import java.util.IdentityHashMap;

/** Reads loaded chunks and living things for the maps. Only used on the game's own thread. */
final class IcecoreMapReader implements IcecoreMap.Blocks {
    private static final IcecoreMapReader READER = new IcecoreMapReader();
    private final java.util.HashMap<Integer, Integer> kinds = new java.util.HashMap<Integer, Integer>();
    private Chunk chunk;
    private int chunkX, chunkZ;

    static IcecoreMap.Blocks chunk(int x, int z) {
        ClientWorld world = MinecraftClient.getInstance().world;
        if (world == null) return null;
        Chunk chunk = world.getChunk(x, z);
        if (chunk == null || chunk.isEmpty()) return null;
        READER.chunk = chunk;
        READER.chunkX = x << 4;
        READER.chunkZ = z << 4;
        return READER;
    }

    @Override
    public int bottom() {
        return 0;
    }

    @Override
    public int top(int x, int z) {
        return Math.min(255, chunk.getHighestNonEmptySectionYOffset() + 15);
    }

    @Override
    public int at(int x, int y, int z) {
        if (y < 0 || y > 255) return 0;
        Block block = chunk.getBlock(x, y, z);
        int data = chunk.getBlockData(x, y, z);
        int state = Block.REGISTRY.getRawId(block) << 4 | data;
        if (block.getMaterial() == Material.AIR) return 0;
        Integer known = kinds.get(state);
        if (known == null) kinds.put(state, known = kind(data, block));
        return known;
    }

    private static int kind(int data, Block block) {
        Material material = block.getMaterial();
        int color = block.getMapColor(data).color;
        if (color == 0) return 0;
        // Grass and flowers would only make the ground look bumpy.
        if (material == Material.PLANT || material == Material.REPLACEABLE_PLANT) return 0;
        return IcecoreMapKinds.id(Block.REGISTRY.getId(block) + "|" + picture(block, data), color, material.isFluid());
    }

    @Override
    public String plant(int x, int y, int z) {
        Block block = chunk.getBlock(x, y, z);
        if (block.getMaterial() != Material.PLANT) return null;
        String name = picture(block, chunk.getBlockData(x, y, z));
        // Tall grass would only make the ground look bumpy.
        return name.contains("double_plant_grass") || name.contains("double_plant_fern") ? null : name;
    }

    @Override
    public int tint(int x, int y, int z, int type) {
        return chunk.getBlock(x, y, z).getTint(MinecraftClient.getInstance().world, chunkX + x, y, chunkZ + z);
    }

    /** The name of the top texture, written like in later versions. */
    private static String picture(Block block, int data) {
        net.minecraft.client.Texture texture = block.getTexture(1, data);
        String name = texture == null ? "" : texture.getName();
        int colon = name.indexOf(':');
        return colon < 0 ? "minecraft:blocks/" + name : name.substring(0, colon + 1) + "blocks/" + name.substring(colon + 1);
    }

    static InputStream texture(String name) throws Exception {
        int colon = name.indexOf(':');
        return MinecraftClient.getInstance().getResourceManager().getResource(new net.minecraft.util.Identifier(name.substring(0, colon), "textures/" + name.substring(colon + 1) + ".png")).getInputStream();
    }

    static void scene(IcecoreMap.Scene scene) {
        MinecraftClient client = MinecraftClient.getInstance();
        ClientWorld world = client.world;
        if (world == null || client.field_3805 == null) return;
        int headX = (int) Math.floor(client.field_3805.x), headY = (int) Math.floor(client.field_3805.y), headZ = (int) Math.floor(client.field_3805.z);
        scene.roofed = client.field_3805.dimension == -1;
        scene.dark = client.field_3805.dimension == 0 && world.method_3667(LightType.SKY, headX, headY, headZ) == 0;
        scene.time = Math.floorMod(world.getTimeOfDay(), 24000L);
        scene.biome = world.getBiome(headX, headZ).name;
        for (Object entry : world.loadedEntities) {
            Entity entity = (Entity) entry;
            // Hiding players and mobs stay hidden.
            if (entity == client.field_3805 || entity.isInvisible()) continue;
            if (entity instanceof PlayerEntity) {
                if (!entity.isSneaking()) scene.add(entity.x, entity.y, entity.z, IcecoreMap.PLAYER, ((PlayerEntity) entity).getGameProfile().getName());
            } else if (entity instanceof Monster) scene.add(entity.x, entity.y, entity.z, IcecoreMap.HOSTILE, "");
            else if (entity instanceof MobEntity) scene.add(entity.x, entity.y, entity.z, IcecoreMap.PASSIVE, "");
            else if (entity instanceof ItemEntity) scene.add(entity.x, entity.y, entity.z, IcecoreMap.ITEM, "");
        }
    }
}
