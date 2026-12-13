package dev.icecore.client;

import dev.icecore.client.mods.IcecoreHud;
import dev.icecore.client.mods.IcecoreLegacyKeys;
import dev.icecore.client.mods.IcecoreMods;
import net.minecraft.client.Minecraft;
import net.minecraft.client.entity.EntityPlayerSP;
import net.minecraft.client.network.NetworkPlayerInfo;
import net.minecraft.client.resources.I18n;
import net.minecraft.client.settings.KeyBinding;
import net.minecraft.init.Items;
import net.minecraft.entity.EntityLivingBase;
import net.minecraft.entity.player.EntityPlayer;
import net.minecraft.item.ItemStack;
import net.minecraft.potion.Potion;
import net.minecraft.potion.PotionEffect;

/** Gives the built-in mods the values and keys of Minecraft 1.8.9. */
public final class IcecoreGame implements IcecoreHud.Game {
    @Override
    public void openMenu() {
        net.minecraft.client.Minecraft.getMinecraft().displayGuiScreen(new IcecoreMenuScreen());
    }

    @Override
    public void openMap() {
        Minecraft.getMinecraft().displayGuiScreen(new IcecoreMapScreen());
    }

    @Override
    public java.io.InputStream mapTexture(String name) throws Exception {
        return IcecoreMapReader.texture(name);
    }

    @Override
    public dev.icecore.client.mods.IcecoreMap.Blocks mapChunk(int x, int z) {
        return IcecoreMapReader.chunk(x, z);
    }

    @Override
    public void mapScene(dev.icecore.client.mods.IcecoreMap.Scene scene) {
        IcecoreMapReader.scene(scene);
    }

    @Override
    public String clipboard() {
        return net.minecraft.client.gui.GuiScreen.getClipboardString();
    }

    @Override
    public void clipboard(String text) {
        net.minecraft.client.gui.GuiScreen.setClipboardString(text);
    }

    @Override
    public void closeMenu() {
        net.minecraft.client.Minecraft.getMinecraft().displayGuiScreen(null);
    }

    static final ItemStack[] STACKS = new ItemStack[7];
    private float savedGamma = 1.0F;
    private int timer;

    @Override
    public boolean keyDown(String name) {
        return IcecoreLegacyKeys.down(IcecoreLegacyKeys.code(name));
    }

    @Override
    public float yaw() {
        EntityPlayerSP player = Minecraft.getMinecraft().thePlayer;
        return player == null ? 0.0F : player.rotationYaw;
    }

    private boolean cameraChanged;

    @Override
    public void fightCam(boolean on) {
        Minecraft client = Minecraft.getMinecraft();
        if (on && client.gameSettings.thirdPersonView == 0) {
            client.gameSettings.thirdPersonView = 1;
            cameraChanged = true;
        } else if (!on && cameraChanged) {
            if (client.gameSettings.thirdPersonView == 1) client.gameSettings.thirdPersonView = 0;
            cameraChanged = false;
        }
    }

    @Override
    public boolean firstPerson() {
        return Minecraft.getMinecraft().gameSettings.thirdPersonView == 0;
    }

    @Override
    public double guiScale() {
        return new net.minecraft.client.gui.ScaledResolution(Minecraft.getMinecraft()).getScaleFactor();
    }

    @Override
    public String keyLabel(String name) {
        return IcecoreClientMod.keyName(name);
    }

    @Override
    public void fill(IcecoreHud.Data data) {
        Minecraft client = Minecraft.getMinecraft();
        EntityPlayerSP player = client.thePlayer;
        data.fps = Minecraft.getDebugFPS();
        data.x = player.posX;
        data.y = player.posY;
        data.z = player.posZ;
        data.yaw = player.rotationYaw;
        data.world = client.getCurrentServerData() != null && !client.isSingleplayer() ? client.getCurrentServerData().serverIP
            : client.getIntegratedServer() != null ? client.getIntegratedServer().getFolderName() : "";
        data.dimension = player.dimension == 0 ? "minecraft:overworld" : player.dimension == -1 ? "minecraft:the_nether" : player.dimension == 1 ? "minecraft:the_end" : "dimension " + player.dimension;
        data.hurtTime = player.hurtTime;
        data.inScreen = client.currentScreen != null;
        data.forward = client.gameSettings.keyBindForward.isKeyDown();
        data.left = client.gameSettings.keyBindLeft.isKeyDown();
        data.back = client.gameSettings.keyBindBack.isKeyDown();
        data.right = client.gameSettings.keyBindRight.isKeyDown();
        data.jump = client.gameSettings.keyBindJump.isKeyDown();
        data.attack = client.gameSettings.keyBindAttack.isKeyDown();
        data.use = client.gameSettings.keyBindUseItem.isKeyDown();
        if (IcecoreMods.ARMOR.enabled) {
            for (int slot = 0; slot < 5; slot++) {
                ItemStack stack = STACKS[slot] = slot == 4 ? player.getHeldItem() : player.inventory.armorInventory[3 - slot];
                data.item[slot] = stack != null;
                if (stack == null) continue;
                data.count[slot] = stack.stackSize;
                data.maxDurability[slot] = stack.isItemStackDamageable() ? stack.getMaxDamage() : 0;
                data.durability[slot] = stack.getMaxDamage() - stack.getItemDamage();
            }
        }
        data.pitch = player.rotationPitch;
        data.health = player.getHealth() + player.getAbsorptionAmount();
        data.food = player.getFoodStats().getFoodLevel();
        data.saturation = player.getFoodStats().getSaturationLevel();
        data.motionY = player.motionY;
        data.onGround = player.onGround;
        data.aimLiving = client.pointedEntity instanceof EntityLivingBase;
        data.aimName = client.pointedEntity instanceof EntityPlayer ? ((EntityPlayer) client.pointedEntity).getGameProfile().getName() : "";
        // Brightness above the slider's maximum; the player's own value comes back when the mod is off.
        if (IcecoreMods.FULLBRIGHT.enabled) {
            if (client.gameSettings.gammaSetting < 10.0F) {
                savedGamma = client.gameSettings.gammaSetting;
                client.gameSettings.gammaSetting = 100.0F;
            }
        } else if (client.gameSettings.gammaSetting >= 10.0F) {
            client.gameSettings.gammaSetting = savedGamma;
        }
        // Slower values are read five times a second.
        if (timer++ % 4 != 0) return;
        NetworkPlayerInfo info = client.getNetHandler() == null ? null : client.getNetHandler().getPlayerInfo(player.getUniqueID());
        data.ping = info == null || client.isSingleplayer() ? -1 : info.getResponseTime();
        data.server = client.getCurrentServerData() == null ? "" : client.getCurrentServerData().serverIP;
        data.clearEffects();
        if (IcecoreMods.EFFECTS.enabled) {
            for (PotionEffect effect : player.getActivePotionEffects()) {
                data.effectNames.add(I18n.format(effect.getEffectName()) + IcecoreHud.level(effect.getAmplifier()));
                data.effectTicks.add(effect.getDuration());
                data.effectColors.add(Potion.potionTypes[effect.getPotionID()].getLiquidColor());
            }
        }
        data.pearls = data.apples = 0;
        for (ItemStack stack : player.inventory.mainInventory) {
            if (stack != null && stack.getItem() == Items.ender_pearl) data.pearls += stack.stackSize;
            else if (stack != null && stack.getItem() == Items.golden_apple) data.apples += stack.stackSize;
        }
        if (IcecoreMods.POTIONS.enabled) {
            data.potions = 0;
            for (ItemStack stack : player.inventory.mainInventory) {
                // The low four bits are the kind of potion; five is instant health.
                if (stack != null && stack.getItem() == Items.potionitem && (stack.getMetadata() & 15) == 5) data.potions += stack.stackSize;
            }
        }
    }

    @Override
    public void sprint(boolean down) {
        KeyBinding.setKeyBindState(Minecraft.getMinecraft().gameSettings.keyBindSprint.getKeyCode(), down);
    }

    @Override
    public void sneak(boolean down) {
        KeyBinding.setKeyBindState(Minecraft.getMinecraft().gameSettings.keyBindSneak.getKeyCode(), down);
    }

    @Override
    public void sound(String name) {
        EntityPlayerSP player = Minecraft.getMinecraft().thePlayer;
        if (player != null) player.playSound(name.equals("Bell") ? "note.bassattack" : name.equals("Orb") ? "random.orb" : name.equals("Arrow hit") ? "random.successful_hit"
            : name.equals("Anvil") ? "random.anvil_land" : name.equals("Click") ? "random.click" : "note.pling", 0.6F, 1.0F);
    }

    @Override
    public void pause() {
        Minecraft.getMinecraft().displayInGameMenu();
    }

    @Override
    public void smoothMouse(boolean on) {
        Minecraft.getMinecraft().gameSettings.smoothCamera = on;
    }
}
