package dev.icecore.client;

import dev.icecore.client.mods.IcecoreHud;
import dev.icecore.client.mods.IcecoreMods;
import net.minecraft.client.Minecraft;
import net.minecraft.entity.EntityLivingBase;
import net.minecraft.util.MovingObjectPosition;
import net.minecraftforge.client.GuiIngameForge;
import net.minecraftforge.client.event.EntityViewRenderEvent;
import net.minecraftforge.client.event.MouseEvent;
import net.minecraftforge.client.event.RenderGameOverlayEvent;
import net.minecraftforge.event.entity.player.AttackEntityEvent;
import net.minecraftforge.fml.common.eventhandler.SubscribeEvent;
import net.minecraftforge.fml.common.gameevent.TickEvent;

/** Connects the built-in mods to Forge. */
public final class IcecoreModEvents {
    private boolean scoreboardHidden;

    @SubscribeEvent
    public void onTick(TickEvent.ClientTickEvent event) {
        if (event.phase != TickEvent.Phase.START) return;
        Minecraft client = Minecraft.getMinecraft();
        IcecoreTabList.install();
        IcecoreChatGui.install();
        IcecoreForgeBadge.tick();
        IcecoreHud.tick(client.theWorld != null && client.thePlayer != null);
        if (IcecoreMods.SCOREBOARD.enabled != scoreboardHidden) {
            scoreboardHidden = IcecoreMods.SCOREBOARD.enabled;
            GuiIngameForge.renderObjective = !scoreboardHidden;
        }
    }

    @SubscribeEvent
    public void onOutline(net.minecraftforge.client.event.DrawBlockHighlightEvent event) {
        if (!dev.icecore.client.mods.IcecoreOutline.on() || event.target.typeOfHit != MovingObjectPosition.MovingObjectType.BLOCK) return;
        event.setCanceled(true);
        net.minecraft.world.World world = event.player.worldObj;
        net.minecraft.util.BlockPos place = event.target.getBlockPos();
        net.minecraft.block.Block block = world.getBlockState(place).getBlock();
        if (block.getMaterial() == net.minecraft.block.material.Material.air || !world.getWorldBorder().contains(place)) return;
        block.setBlockBoundsBasedOnState(world, place);
        net.minecraft.util.AxisAlignedBB box = block.getSelectedBoundingBox(world, place);
        if (box == null) return;
        double x = event.player.lastTickPosX + (event.player.posX - event.player.lastTickPosX) * event.partialTicks;
        double y = event.player.lastTickPosY + (event.player.posY - event.player.lastTickPosY) * event.partialTicks;
        double z = event.player.lastTickPosZ + (event.player.posZ - event.player.lastTickPosZ) * event.partialTicks;
        box = box.expand(0.002, 0.002, 0.002).offset(-x, -y, -z);
        dev.icecore.client.ui.IcecoreOutlineBox.draw(box.minX, box.minY, box.minZ, box.maxX, box.maxY, box.maxZ);
    }

    private net.minecraft.client.multiplayer.WorldClient timeWorld;
    private long realTime;

    /** Shows another time of day while a frame is drawn. */
    @SubscribeEvent
    public void onFrame(TickEvent.RenderTickEvent event) {
        if (timeWorld != null) timeWorld.getWorldInfo().setWorldTime(realTime);
        timeWorld = null;
        net.minecraft.client.multiplayer.WorldClient world = Minecraft.getMinecraft().theWorld;
        if (event.phase != TickEvent.Phase.START || world == null) return;
        long real = world.getWorldInfo().getWorldTime();
        long shown = dev.icecore.client.mods.IcecoreTime.time(real);
        if (shown == real) return;
        timeWorld = world;
        realTime = real;
        world.getWorldInfo().setWorldTime(shown);
    }

    @SubscribeEvent
    public void onMouse(MouseEvent event) {
        if (event.button < 0 || !event.buttonstate) return;
        Minecraft client = Minecraft.getMinecraft();
        if (event.button - 100 == client.gameSettings.keyBindAttack.getKeyCode()) IcecoreHud.clicked(true);
        else if (event.button - 100 == client.gameSettings.keyBindUseItem.getKeyCode()) IcecoreHud.clicked(false);
    }

    @SubscribeEvent
    public void onAttack(AttackEntityEvent event) {
        Minecraft client = Minecraft.getMinecraft();
        MovingObjectPosition aim = client.objectMouseOver;
        if (event.entityPlayer != client.thePlayer || aim == null || aim.hitVec == null || !(event.target instanceof EntityLivingBase) || ((EntityLivingBase) event.target).hurtTime > 2) return;
        IcecoreHud.hit(aim.hitVec.distanceTo(event.entityPlayer.getPositionEyes(1.0F)));
    }

    @SubscribeEvent
    public void onNameTag(net.minecraftforge.client.event.RenderLivingEvent.Specials.Post<EntityLivingBase> event) {
        if (event.entity instanceof net.minecraft.entity.player.EntityPlayer) IcecoreForgeBadge.nameTag((net.minecraft.entity.player.EntityPlayer) event.entity, event.x, event.y, event.z);
    }

    @SubscribeEvent
    public void onChat(net.minecraftforge.client.event.ClientChatReceivedEvent event) {
        if (event.type != 2 && IcecoreChatGui.installed()) event.message = IcecoreForgeBadge.chat(event.message);
    }

    /** The boxes of Hitboxes; the world's depth is still there, so nothing shows through walls. */
    @SubscribeEvent
    public void onWorld(net.minecraftforge.client.event.RenderWorldLastEvent event) {
        Minecraft client = Minecraft.getMinecraft();
        if (!IcecoreMods.HITBOXES.enabled || client.theWorld == null || client.gameSettings.hideGUI) return;
        net.minecraft.client.renderer.entity.RenderManager manager = client.getRenderManager();
        float width = IcecoreMods.HITBOXES.get("width").decimal();
        for (net.minecraft.entity.Entity entity : client.theWorld.loadedEntityList) {
            if (entity == client.getRenderViewEntity() && client.gameSettings.thirdPersonView == 0) continue;
            int color = boxColor(entity);
            if (color == 0) continue;
            double x = entity.lastTickPosX + (entity.posX - entity.lastTickPosX) * event.partialTicks - manager.viewerPosX;
            double y = entity.lastTickPosY + (entity.posY - entity.lastTickPosY) * event.partialTicks - manager.viewerPosY;
            double z = entity.lastTickPosZ + (entity.posZ - entity.lastTickPosZ) * event.partialTicks - manager.viewerPosZ;
            double side = entity.width / 2.0;
            dev.icecore.client.ui.IcecoreOutlineBox.lines(x - side, y, z - side, x + side, y + entity.height, z + side, color, width);
        }
    }

    private static int boxColor(net.minecraft.entity.Entity entity) {
        IcecoreMods.Mod mod = IcecoreMods.HITBOXES;
        if (entity.isInvisible()) return 0;
        if (entity instanceof net.minecraft.entity.player.EntityPlayer) {
            if (!mod.on("players")) return 0;
            return mod.get(mod.get("friends").contains(((net.minecraft.entity.player.EntityPlayer) entity).getGameProfile().getName()) ? "friend" : "player").color();
        }
        if (entity instanceof net.minecraft.entity.IProjectile) return mod.on("projectiles") ? mod.get("projectile").color() : 0;
        if (entity instanceof net.minecraft.entity.item.EntityItem) return mod.on("items") ? mod.get("mob").color() : 0;
        return entity instanceof EntityLivingBase && !(entity instanceof net.minecraft.entity.item.EntityArmorStand) && mod.on("mobs") ? mod.get("mob").color() : 0;
    }

    private boolean cameraMoved;

    /** Fight Cam: the closer third-person camera. */
    @SubscribeEvent
    public void onCamera(EntityViewRenderEvent.FOVModifier event) {
        float distance = IcecoreHud.cameraDistance(4.0F);
        if (distance >= 4.0F && !cameraMoved) return;
        cameraMoved = distance < 4.0F;
        try {
            net.minecraft.client.renderer.EntityRenderer renderer = Minecraft.getMinecraft().entityRenderer;
            net.minecraftforge.fml.relauncher.ReflectionHelper.setPrivateValue(net.minecraft.client.renderer.EntityRenderer.class, renderer, distance, "thirdPersonDistance", "field_78490_B");
            net.minecraftforge.fml.relauncher.ReflectionHelper.setPrivateValue(net.minecraft.client.renderer.EntityRenderer.class, renderer, distance, "thirdPersonDistanceTemp", "field_78491_C");
        } catch (RuntimeException ignored) {
            // The camera then keeps the game's own distance.
        }
    }

    @SubscribeEvent
    public void onHand(net.minecraftforge.client.event.RenderHandEvent event) {
        if (IcecoreHud.handHidden()) event.setCanceled(true);
    }

    @SubscribeEvent
    public void onFov(EntityViewRenderEvent.FOVModifier event) {
        float zoom = IcecoreHud.zoom();
        Minecraft client = Minecraft.getMinecraft();
        if (IcecoreHud.viewChanged(zoom, (float) client.displayWidth / Math.max(1, client.displayHeight)) && client.renderGlobal != null) client.renderGlobal.setDisplayListEntitiesDirty();
        if (zoom > 1.0F) event.setFOV(event.getFOV() / zoom);
    }

    @SubscribeEvent
    public void onCrosshair(RenderGameOverlayEvent.Pre event) {
        if (event.type != RenderGameOverlayEvent.ElementType.CROSSHAIRS || !IcecoreHud.customCrosshair()) return;
        Minecraft client = Minecraft.getMinecraft();
        if (client.gameSettings.thirdPersonView != 0 && !IcecoreHud.thirdPersonCrosshair() || client.gameSettings.showDebugInfo) return;
        event.setCanceled(true);
        IcecoreHud.crosshair(IcecoreCanvas.INSTANCE, event.resolution.getScaledWidth(), event.resolution.getScaledHeight());
        // The bars drawn next expect the game's icon texture.
        net.minecraft.client.renderer.GlStateManager.enableBlend();
        net.minecraft.client.renderer.GlStateManager.color(1.0F, 1.0F, 1.0F, 1.0F);
        client.getTextureManager().bindTexture(net.minecraft.client.gui.Gui.icons);
        org.lwjgl.opengl.GL11.glBindTexture(org.lwjgl.opengl.GL11.GL_TEXTURE_2D, client.getTextureManager().getTexture(net.minecraft.client.gui.Gui.icons).getGlTextureId());
    }
}
