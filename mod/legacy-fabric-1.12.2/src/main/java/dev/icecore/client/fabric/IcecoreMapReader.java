package dev.icecore.client.fabric;

import dev.icecore.client.mods.IcecoreMap;
import dev.icecore.client.mods.IcecoreMapKinds;
import net.minecraft.block.Block;
import net.minecraft.block.BlockState;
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
    private final IdentityHashMap<BlockState, Integer> kinds = new IdentityHashMap<BlockState, Integer>();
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
        BlockPos place = new BlockPos(chunkX + x, y, chunkZ + z);
        BlockState state = chunk.getBlockState(place);
        Block block = state.getBlock();
        if (block.getMaterial(state) == Material.AIR) return 0;
        Integer known = kinds.get(state);
        if (known == null) kinds.put(state, known = kind(state, block));
        return known;
    }

    private static int kind(BlockState state, Block block) {
        Material material = block.getMaterial(state);
        int color = block.getMaterialColor(state, MinecraftClient.getInstance().world, BlockPos.ORIGIN).color;
        if (color == 0) return 0;
        // Grass and flowers would only make the ground look bumpy.
        if (material == Material.PLANT || material == Material.REPLACEABLE_PLANT) return 0;
        return IcecoreMapKinds.id(Block.REGISTRY.getIdentifier(block) + "|" + MinecraftClient.getInstance().getBlockRenderManager().getModels().getParticleSprite(state).getName(), color, material.isFluid());
    }

    @Override
    public String plant(int x, int y, int z) {
        BlockState state = chunk.getBlockState(new BlockPos(chunkX + x, y, chunkZ + z));
        if (state.getBlock().getMaterial(state) != Material.PLANT) return null;
        String name = MinecraftClient.getInstance().getBlockRenderManager().getModels().getParticleSprite(state).getName();
        // Tall grass would only make the ground look bumpy.
        return name.contains("double_plant_grass") || name.contains("double_plant_fern") ? null : name;
    }

    @Override
    public int tint(int x, int y, int z, int type) {
        BlockPos place = new BlockPos(chunkX + x, y, chunkZ + z);
        return MinecraftClient.getInstance().method_12144().method_12157(chunk.getBlockState(place), MinecraftClient.getInstance().world, place, 0) & 0xFFFFFF;
    }

    static InputStream texture(String name) throws Exception {
        int colon = name.indexOf(':');
        return MinecraftClient.getInstance().getResourceManager().getResource(new net.minecraft.util.Identifier(name.substring(0, colon), "textures/" + name.substring(colon + 1) + ".png")).getInputStream();
    }

    static void scene(IcecoreMap.Scene scene) {
        MinecraftClient client = MinecraftClient.getInstance();
        ClientWorld world = client.world;
        if (world == null || client.player == null) return;
        BlockPos head = new BlockPos(client.player.x, client.player.y + 1.6, client.player.z);
        scene.roofed = client.player.dimension == -1;
        scene.dark = client.player.dimension == 0 && world.getLightAtPos(LightType.SKY, head) == 0;
        scene.time = Math.floorMod(world.getTimeOfDay(), 24000L);
        scene.biome = world.getBiome(head).getName();
        for (Entity entity : world.loadedEntities) {
            // Hiding players and mobs stay hidden.
            if (entity == client.player || entity.isInvisible()) continue;
            if (entity instanceof PlayerEntity) {
                if (!entity.isSneaking()) scene.add(entity.x, entity.y, entity.z, IcecoreMap.PLAYER, ((PlayerEntity) entity).getGameProfile().getName());
            } else if (entity instanceof Monster) scene.add(entity.x, entity.y, entity.z, IcecoreMap.HOSTILE, "");
            else if (entity instanceof MobEntity) scene.add(entity.x, entity.y, entity.z, IcecoreMap.PASSIVE, "");
            else if (entity instanceof ItemEntity) scene.add(entity.x, entity.y, entity.z, IcecoreMap.ITEM, "");
        }
    }
}
