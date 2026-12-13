package dev.icecore.client.modern;

import com.mojang.blaze3d.platform.InputConstants;
import dev.icecore.client.mods.IcecoreHud;
import dev.icecore.client.mods.IcecoreMap;
import dev.icecore.client.mods.IcecoreMods;
import net.minecraft.client.Minecraft;
import net.minecraft.client.OptionInstance;
import net.minecraft.client.multiplayer.PlayerInfo;
import net.minecraft.client.player.LocalPlayer;
import net.minecraft.core.component.DataComponents;
import net.minecraft.world.effect.MobEffectInstance;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.inventory.ContainerInput;
import net.minecraft.world.item.Items;
import net.minecraft.world.phys.EntityHitResult;
import net.minecraft.client.CameraType;
import net.minecraft.client.resources.sounds.SimpleSoundInstance;
import net.minecraft.sounds.SoundEvent;
import net.minecraft.sounds.SoundEvents;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.alchemy.PotionContents;
import net.minecraft.world.item.alchemy.Potions;

/** Gives the built-in mods this version's values and keys. */
public final class IcecoreGame implements IcecoreHud.Game {
    @Override
    public void openMenu() {
        Minecraft.getInstance().gui.setScreen(new IcecoreScreen());
    }

    @Override
    public void openMap() {
        Minecraft.getInstance().gui.setScreen(new IcecoreMapScreen());
    }

    @Override
    public java.io.InputStream mapTexture(String name) throws Exception {
        return IcecoreMapReader.texture(name);
    }

    @Override
    public IcecoreMap.Blocks mapChunk(int x, int z) {
        return IcecoreMapReader.chunk(x, z);
    }

    @Override
    public void mapScene(IcecoreMap.Scene scene) {
        IcecoreMapReader.scene(scene);
    }

    @Override
    public String clipboard() {
        return Minecraft.getInstance().keyboardHandler.getClipboard();
    }

    @Override
    public void clipboard(String text) {
        Minecraft.getInstance().keyboardHandler.setClipboard(text);
    }

    @Override
    public void closeMenu() {
        Minecraft.getInstance().gui.setScreen(null);
    }

    static final ItemStack[] STACKS = new ItemStack[7];
    private static final EquipmentSlot[] SLOTS = {EquipmentSlot.HEAD, EquipmentSlot.CHEST, EquipmentSlot.LEGS, EquipmentSlot.FEET, EquipmentSlot.MAINHAND};
    /** Stands in for the brightness option, so the player's own value is never changed or saved. */
    public static final OptionInstance<Double> BRIGHT = new OptionInstance<>("options.gamma", OptionInstance.noTooltip(),
        (caption, value) -> caption, OptionInstance.UnitDouble.INSTANCE, 16.0, value -> {});
    private int effectTimer;
    private boolean cameraChanged;

    @Override
    public boolean keyDown(String name) {
        return IcecoreKeys.down(IcecoreKeys.code(name));
    }

    @Override
    public float yaw() {
        Minecraft client = Minecraft.getInstance();
        return client.player == null ? 0.0F : client.player.getYRot();
    }

    @Override
    public boolean firstPerson() {
        return Minecraft.getInstance().options.getCameraType().isFirstPerson();
    }

    @Override
    public double guiScale() {
        return Minecraft.getInstance().getWindow().getGuiScale();
    }

    @Override
    public String keyLabel(String name) {
        return IcecoreKeys.label(name);
    }

    @Override
    public void fill(IcecoreHud.Data data) {
        Minecraft client = Minecraft.getInstance();
        LocalPlayer player = client.player;
        data.fps = client.getFps();
        data.x = player.getX();
        data.y = player.getY();
        data.z = player.getZ();
        data.yaw = player.getYRot();
        data.world = client.getCurrentServer() != null ? client.getCurrentServer().ip
            : client.getSingleplayerServer() != null ? client.getSingleplayerServer().getWorldData().getLevelName() : "";
        data.dimension = player.level().dimension().identifier().toString();
        data.hurtTime = player.hurtTime;
        data.inScreen = client.gui.screen() != null;
        data.forward = client.options.keyUp.isDown();
        data.left = client.options.keyLeft.isDown();
        data.back = client.options.keyDown.isDown();
        data.right = client.options.keyRight.isDown();
        data.jump = client.options.keyJump.isDown();
        data.attack = client.options.keyAttack.isDown();
        data.use = client.options.keyUse.isDown();
        if (IcecoreMods.ARMOR.enabled) {
            for (int slot = 0; slot < 5; slot++) {
                ItemStack stack = STACKS[slot] = player.getItemBySlot(SLOTS[slot]);
                data.item[slot] = !stack.isEmpty();
                data.count[slot] = stack.getCount();
                data.maxDurability[slot] = stack.isDamageableItem() ? stack.getMaxDamage() : 0;
                data.durability[slot] = stack.getMaxDamage() - stack.getDamageValue();
            }
        }
        data.pitch = player.getXRot();
        data.health = player.getHealth() + player.getAbsorptionAmount();
        data.saturation = player.getFoodData().getSaturationLevel();
        data.food = player.getFoodData().getFoodLevel();
        data.strength = player.getAttackStrengthScale(0.0F);
        data.motionY = player.getDeltaMovement().y;
        data.onGround = player.onGround();
        data.gliding = player.isFallFlying();
        data.weapon = IcecoreSwap.weapon(player.getMainHandItem());
        data.axe = IcecoreSwap.axe(player.getMainHandItem());
        ItemStack chest = STACKS[5] = player.getItemBySlot(EquipmentSlot.CHEST);
        data.elytra = chest.getItem() == Items.ELYTRA;
        data.elytraDurability = data.elytra ? (chest.getMaxDamage() - chest.getDamageValue()) * 100 / Math.max(1, chest.getMaxDamage()) : 0;
        if (STACKS[6] == null) STACKS[6] = new ItemStack(Items.SHIELD);
        LivingEntity aim = client.hitResult instanceof EntityHitResult hit && hit.getEntity() instanceof LivingEntity living ? living : null;
        data.aimLiving = aim != null;
        data.aimName = aim instanceof Player other ? other.getGameProfile().name() : "";
        data.aimBlocking = aim != null && aim.isBlocking();
        IcecoreSwap.tick(client);
        // Slower values are read five times a second.
        if (effectTimer++ % 4 != 0) return;
        PlayerInfo info = client.getConnection() == null ? null : client.getConnection().getPlayerInfo(player.getUUID());
        data.ping = info == null || client.hasSingleplayerServer() ? -1 : info.getLatency();
        data.server = client.getCurrentServer() == null ? "" : client.getCurrentServer().ip;
        data.clearEffects();
        if (IcecoreMods.EFFECTS.enabled) {
            for (MobEffectInstance effect : player.getActiveEffects()) {
                data.effectNames.add(effect.getEffect().value().getDisplayName().getString() + IcecoreHud.level(effect.getAmplifier()));
                data.effectTicks.add(effect.isInfiniteDuration() ? -1 : effect.getDuration());
                data.effectColors.add(effect.getEffect().value().getColor());
            }
        }
        data.pearls = data.windCharges = data.apples = 0;
        for (int slot = 0; slot < player.getInventory().getContainerSize(); slot++) {
            ItemStack stack = player.getInventory().getItem(slot);
            if (stack.getItem() == Items.ENDER_PEARL) data.pearls += stack.getCount();
            else if (stack.getItem() == Items.WIND_CHARGE) data.windCharges += stack.getCount();
            else if (stack.getItem() == Items.GOLDEN_APPLE || stack.getItem() == Items.ENCHANTED_GOLDEN_APPLE) data.apples += stack.getCount();
        }
        if (IcecoreMods.POTIONS.enabled) {
            data.potions = 0;
            for (int slot = 0; slot < player.getInventory().getContainerSize(); slot++) {
                PotionContents potion = player.getInventory().getItem(slot).get(DataComponents.POTION_CONTENTS);
                if (potion != null && (potion.is(Potions.HEALING) || potion.is(Potions.STRONG_HEALING))) data.potions++;
            }
        }
    }

    @Override
    public void sprint(boolean down) {
        // With Minecraft's own toggle option the key must not be pressed again and again.
        Minecraft client = Minecraft.getInstance();
        if (!client.options.toggleSprint().get()) client.options.keySprint.setDown(down);
    }

    @Override
    public void sneak(boolean down) {
        Minecraft client = Minecraft.getInstance();
        if (!client.options.toggleCrouch().get()) client.options.keyShift.setDown(down);
    }

    @Override
    public void smoothMouse(boolean on) {
        Minecraft.getInstance().options.smoothCamera = on;
    }

    @Override
    public void sound(String name) {
        SoundEvent sound = switch (name) {
            case "Bell" -> SoundEvents.NOTE_BLOCK_BELL.value();
            case "Orb" -> SoundEvents.EXPERIENCE_ORB_PICKUP;
            case "Arrow hit" -> SoundEvents.ARROW_HIT_PLAYER;
            case "Anvil" -> SoundEvents.ANVIL_LAND;
            case "Click" -> SoundEvents.UI_BUTTON_CLICK.value();
            default -> SoundEvents.NOTE_BLOCK_PLING.value();
        };
        Minecraft.getInstance().getSoundManager().play(SimpleSoundInstance.forUI(sound, 1.0F, 0.6F));
    }

    @Override
    public void pause() {
        Minecraft.getInstance().pauseGame(false);
    }

    @Override
    public void fightCam(boolean on) {
        Minecraft client = Minecraft.getInstance();
        if (on && client.options.getCameraType().isFirstPerson()) {
            client.options.setCameraType(CameraType.THIRD_PERSON_BACK);
            cameraChanged = true;
        } else if (!on && cameraChanged) {
            if (client.options.getCameraType() == CameraType.THIRD_PERSON_BACK) client.options.setCameraType(CameraType.FIRST_PERSON);
            cameraChanged = false;
        }
    }

    /** Uses the same clicks as a player in the inventory. */
    @Override
    public boolean elytraSwap() {
        Minecraft client = Minecraft.getInstance();
        LocalPlayer player = client.player;
        if (client.gameMode == null || player.containerMenu != player.inventoryMenu || !player.inventoryMenu.getCarried().isEmpty()) return false;
        ItemStack worn = player.getItemBySlot(EquipmentSlot.CHEST);
        if (!worn.isEmpty() && !player.inventoryMenu.getSlot(6).mayPickup(player)) return false;
        boolean wantElytra = worn.getItem() != Items.ELYTRA;
        int best = -1;
        int bestValue = -1;
        // 9 to 35 is the inventory, 36 to 44 the hotbar and 45 the offhand.
        for (int slot = 9; slot <= 45; slot++) {
            ItemStack stack = player.inventoryMenu.getSlot(slot).getItem();
            if (stack.isEmpty()) continue;
            boolean elytra = stack.getItem() == Items.ELYTRA;
            if (elytra != wantElytra || !elytra && (!stack.isDamageableItem() || player.getEquipmentSlotForItem(stack) != EquipmentSlot.CHEST)) continue;
            int value = elytra ? stack.getMaxDamage() - stack.getDamageValue() : stack.getMaxDamage();
            if (value <= bestValue) continue;
            best = slot;
            bestValue = value;
        }
        if (best < 0) return false;
        if (best >= 36) {
            click(client, 6, best == 45 ? 40 : best - 36, true);
            return true;
        }
        click(client, best, 0, false);
        click(client, 6, 0, false);
        if (!worn.isEmpty()) click(client, best, 0, false);
        return true;
    }

    private static void click(Minecraft client, int slot, int button, boolean swap) {
        int menu = client.player.inventoryMenu.containerId;
        client.gameMode.handleContainerInput(menu, slot, button, swap ? ContainerInput.SWAP : ContainerInput.PICKUP, client.player);
    }
}
