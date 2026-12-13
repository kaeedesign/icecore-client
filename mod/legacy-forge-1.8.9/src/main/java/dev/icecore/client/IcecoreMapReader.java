package dev.icecore.client;

import dev.icecore.client.mods.IcecoreMap;
import dev.icecore.client.mods.IcecoreMapKinds;
import net.minecraft.block.Block;
import net.minecraft.block.material.Material;
import net.minecraft.block.state.IBlockState;
import net.minecraft.client.Minecraft;
import net.minecraft.client.multiplayer.WorldClient;
import net.minecraft.entity.Entity;
import net.minecraft.entity.EntityLiving;
import net.minecraft.entity.item.EntityItem;
import net.minecraft.entity.monster.IMob;
import net.minecraft.entity.player.EntityPlayer;
import net.minecraft.util.BlockPos;
import net.minecraft.world.EnumSkyBlock;
import net.minecraft.world.chunk.Chunk;

import java.io.InputStream;
import java.util.IdentityHashMap;

/** Reads loaded chunks and living things for the maps. Only used on the game's own thread. */
final class IcecoreMapReader implements IcecoreMap.Blocks {
    private static final IcecoreMapReader READER = new IcecoreMapReader();
    private final IdentityHashMap<IBlockState, Integer> kinds = new IdentityHashMap<IBlockState, Integer>();
    private Chunk chunk;
    private int chunkX, chunkZ;

    static IcecoreMap.Blocks chunk(int x, int z) {
        WorldClient world = Minecraft.getMinecraft().theWorld;
        if (world == null) return null;
        Chunk chunk = world.getChunkFromChunkCoords(x, z);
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
        return Math.min(255, chunk.getTopFilledSegment() + 15);
    }

    @Override
    public int at(int x, int y, int z) {
        if (y < 0 || y > 255) return 0;
        BlockPos place = new BlockPos(chunkX + x, y, chunkZ + z);
        IBlockState state = chunk.getBlockState(place);
        Block block = state.getBlock();
        if (block.getMaterial() == Material.air) return 0;
        Integer known = kinds.get(state);
        if (known == null) kinds.put(state, known = kind(state, block));
        return known;
    }

    private static int kind(IBlockState state, Block block) {
        Material material = block.getMaterial();
        int color = block.getMapColor(state).colorValue;
        if (color == 0) return 0;
        // Grass and flowers would only make the ground look bumpy.
        if (material == Material.plants || material == Material.vine) return 0;
        return IcecoreMapKinds.id(Block.blockRegistry.getNameForObject(block) + "|" + Minecraft.getMinecraft().getBlockRendererDispatcher().getBlockModelShapes().getTexture(state).getIconName(), color, material.isLiquid());
    }

    @Override
    public String plant(int x, int y, int z) {
        IBlockState state = chunk.getBlockState(new BlockPos(chunkX + x, y, chunkZ + z));
        if (state.getBlock().getMaterial() != Material.plants) return null;
        String name = Minecraft.getMinecraft().getBlockRendererDispatcher().getBlockModelShapes().getTexture(state).getIconName();
        // Tall grass would only make the ground look bumpy.
        return name.contains("double_plant_grass") || name.contains("double_plant_fern") ? null : name;
    }

    @Override
    public int tint(int x, int y, int z, int type) {
        BlockPos place = new BlockPos(chunkX + x, y, chunkZ + z);
        return chunk.getBlockState(place).getBlock().colorMultiplier(Minecraft.getMinecraft().theWorld, place, 0);
    }

    static InputStream texture(String name) throws Exception {
        int colon = name.indexOf(':');
        return Minecraft.getMinecraft().getResourceManager().getResource(new net.minecraft.util.ResourceLocation(name.substring(0, colon), "textures/" + name.substring(colon + 1) + ".png")).getInputStream();
    }

    static void scene(IcecoreMap.Scene scene) {
        Minecraft client = Minecraft.getMinecraft();
        WorldClient world = client.theWorld;
        if (world == null || client.thePlayer == null) return;
        BlockPos head = new BlockPos(client.thePlayer.posX, client.thePlayer.posY + 1.6, client.thePlayer.posZ);
        scene.roofed = client.thePlayer.dimension == -1;
        scene.dark = client.thePlayer.dimension == 0 && world.getLightFor(EnumSkyBlock.SKY, head) == 0;
        scene.time = Math.floorMod(world.getWorldTime(), 24000L);
        scene.biome = world.getBiomeGenForCoords(head).biomeName;
        for (Entity entity : world.loadedEntityList) {
            // Hiding players and mobs stay hidden.
            if (entity == client.thePlayer || entity.isInvisible()) continue;
            if (entity instanceof EntityPlayer) {
                if (!entity.isSneaking()) scene.add(entity.posX, entity.posY, entity.posZ, IcecoreMap.PLAYER, ((EntityPlayer) entity).getGameProfile().getName());
            } else if (entity instanceof IMob) scene.add(entity.posX, entity.posY, entity.posZ, IcecoreMap.HOSTILE, "");
            else if (entity instanceof EntityLiving) scene.add(entity.posX, entity.posY, entity.posZ, IcecoreMap.PASSIVE, "");
            else if (entity instanceof EntityItem) scene.add(entity.posX, entity.posY, entity.posZ, IcecoreMap.ITEM, "");
        }
    }
}
