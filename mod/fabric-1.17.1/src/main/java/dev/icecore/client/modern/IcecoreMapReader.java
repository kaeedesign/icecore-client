package dev.icecore.client.modern;

import dev.icecore.client.mods.IcecoreMap;
import dev.icecore.client.mods.IcecoreMapKinds;
import net.minecraft.client.Minecraft;
import net.minecraft.client.multiplayer.ClientLevel;
import net.minecraft.client.renderer.BiomeColors;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Registry;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.entity.item.ItemEntity;
import net.minecraft.world.entity.monster.Enemy;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.level.LightLayer;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.chunk.LevelChunk;
import net.minecraft.world.level.chunk.ChunkStatus;
import net.minecraft.world.level.levelgen.Heightmap;
import net.minecraft.world.level.material.Fluids;

import java.io.InputStream;
import java.util.IdentityHashMap;

/** Reads loaded chunks and living things for the maps. Only used on the game's own thread. */
final class IcecoreMapReader implements IcecoreMap.Blocks {
    private static final IcecoreMapReader READER = new IcecoreMapReader();
    private final BlockPos.MutableBlockPos place = new BlockPos.MutableBlockPos();
    private final IdentityHashMap<BlockState, Integer> kinds = new IdentityHashMap<>();
    private final IdentityHashMap<BlockState, String> plants = new IdentityHashMap<>();
    private ClientLevel level;
    private LevelChunk chunk;
    private int chunkX, chunkZ;

    static IcecoreMap.Blocks chunk(int x, int z) {
        ClientLevel level = Minecraft.getInstance().level;
        LevelChunk chunk = level == null ? null : level.getChunkSource().getChunk(x, z, ChunkStatus.FULL, false);
        if (chunk == null) return null;
        READER.level = level;
        READER.chunk = chunk;
        READER.chunkX = x << 4;
        READER.chunkZ = z << 4;
        return READER;
    }

    @Override
    public int bottom() {
        return level.getMinBuildHeight();
    }

    @Override
    public int top(int x, int z) {
        return chunk.getHeight(Heightmap.Types.WORLD_SURFACE, x, z);
    }

    @Override
    public int at(int x, int y, int z) {
        place.set(chunkX + x, y, chunkZ + z);
        BlockState state = chunk.getBlockState(place);
        if (state.isAir()) return 0;
        Integer known = kinds.get(state);
        if (known == null) kinds.put(state, known = kind(state));
        return known;
    }

    private int kind(BlockState state) {
        boolean fluid = !state.getFluidState().isEmpty() && (state.getMaterial().isReplaceable() || !state.canOcclude());
        // Plants in water look like water.
        if (fluid) state = (state.getFluidState().getType() == Fluids.LAVA || state.getFluidState().getType() == Fluids.FLOWING_LAVA ? Blocks.LAVA : Blocks.WATER).defaultBlockState();
        int color = state.getMapColor(level, place).col;
        if (color == 0) return 0;
        // Grass and flowers would only make the ground look bumpy.
        if (!fluid && (state.getMaterial().isReplaceable() && !state.is(Blocks.SNOW) || small(state))) return 0;
        return IcecoreMapKinds.id(Registry.BLOCK.getKey(state.getBlock()) + "|" + sprite(state), color, fluid);
    }

    private static String sprite(BlockState state) {
        return Minecraft.getInstance().getBlockRenderer().getBlockModelShaper().getParticleIcon(state).getName().toString();
    }

    /** Flowers, crops, saplings and whatever else one can walk through. */
    private boolean small(BlockState state) {
        return state.is(Blocks.LILY_PAD) || !state.is(Blocks.POWDER_SNOW) && !state.is(Blocks.SNOW) && state.getCollisionShape(level, place).isEmpty();
    }

    @Override
    public String plant(int x, int y, int z) {
        place.set(chunkX + x, y, chunkZ + z);
        BlockState state = chunk.getBlockState(place);
        if (state.isAir()) return null;
        String known = plants.get(state);
        if (known == null) {
            boolean shown = state.getFluidState().isEmpty() && !state.getMaterial().isReplaceable() && small(state) && state.getMapColor(level, place).col != 0;
            plants.put(state, known = shown ? sprite(state) : "");
        }
        return known.isEmpty() ? null : known;
    }

    @Override
    public int tint(int x, int y, int z, int type) {
        place.set(chunkX + x, y, chunkZ + z);
        return type == 1 ? BiomeColors.getAverageGrassColor(level, place) : type == 2 ? BiomeColors.getAverageFoliageColor(level, place) : BiomeColors.getAverageWaterColor(level, place);
    }

    static InputStream texture(String name) throws Exception {
        int colon = name.indexOf(':');
        return Minecraft.getInstance().getResourceManager().getResource(new ResourceLocation(name.substring(0, colon), "textures/" + name.substring(colon + 1) + ".png")).getInputStream();
    }

    static void scene(IcecoreMap.Scene scene) {
        Minecraft client = Minecraft.getInstance();
        ClientLevel level = client.level;
        if (level == null || client.player == null) return;
        BlockPos head = new BlockPos(client.player.getEyePosition());
        scene.roofed = level.dimensionType().hasCeiling();
        scene.dark = level.dimensionType().hasSkyLight() && level.getBrightness(LightLayer.SKY, head) == 0;
        scene.time = Math.floorMod(level.getDayTime(), 24000L);
        String biome = level.registryAccess().registryOrThrow(net.minecraft.core.Registry.BIOME_REGISTRY).getResourceKey(level.getBiome(head)).map(key -> key.location().getPath()).orElse("");
        StringBuilder name = new StringBuilder();
        for (String word : biome.split("_")) if (!word.isEmpty()) name.append(name.isEmpty() ? "" : " ").append(Character.toUpperCase(word.charAt(0))).append(word, 1, word.length());
        scene.biome = name.toString();
        for (Entity entity : level.entitiesForRendering()) {
            // Hiding players and mobs stay hidden.
            if (entity == client.player || entity.isInvisible() || entity.distanceTo(client.player) > 160.0F) continue;
            if (entity instanceof Player player) {
                if (!player.isCrouching() && !player.isSpectator()) scene.add(entity.getX(), entity.getY(), entity.getZ(), IcecoreMap.PLAYER, player.getGameProfile().getName());
            } else if (entity instanceof Enemy) scene.add(entity.getX(), entity.getY(), entity.getZ(), IcecoreMap.HOSTILE, "");
            else if (entity instanceof Mob) scene.add(entity.getX(), entity.getY(), entity.getZ(), IcecoreMap.PASSIVE, "");
            else if (entity instanceof ItemEntity) scene.add(entity.getX(), entity.getY(), entity.getZ(), IcecoreMap.ITEM, "");
        }
    }
}
