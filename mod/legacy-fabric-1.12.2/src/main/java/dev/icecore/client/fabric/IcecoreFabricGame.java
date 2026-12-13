package dev.icecore.client.fabric;

import dev.icecore.client.mods.IcecoreHud;
import dev.icecore.client.mods.IcecoreLegacyKeys;
import dev.icecore.client.mods.IcecoreMods;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.network.PlayerListEntry;
import net.minecraft.client.option.KeyBinding;
import net.minecraft.client.resource.language.I18n;
import net.minecraft.entity.effect.StatusEffectInstance;
import net.minecraft.entity.EquipmentSlot;
import net.minecraft.entity.LivingEntity;
import net.minecraft.entity.player.ClientPlayerEntity;
import net.minecraft.entity.player.PlayerEntity;
import net.minecraft.item.ItemStack;
import net.minecraft.item.Items;
import net.minecraft.sound.Sounds;

/** Gives the built-in mods the values and keys of Minecraft 1.8.9. */
public final class IcecoreFabricGame implements IcecoreHud.Game {
    @Override
    public void openMenu() {
        net.minecraft.client.MinecraftClient.getInstance().setScreen(new IcecoreFabricScreen());
    }

    @Override
    public void openMap() {
        MinecraftClient.getInstance().setScreen(new IcecoreFabricMapScreen());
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
        return net.minecraft.client.gui.screen.Screen.getClipboard();
    }

    @Override
    public void clipboard(String text) {
        net.minecraft.client.gui.screen.Screen.setClipboard(text);
    }

    @Override
    public void closeMenu() {
        net.minecraft.client.MinecraftClient.getInstance().setScreen(null);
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
        ClientPlayerEntity player = MinecraftClient.getInstance().player;
        return player == null ? 0.0F : player.yaw;
    }

    @Override
    public boolean firstPerson() {
        return MinecraftClient.getInstance().options.perspective == 0;
    }

    @Override
    public double guiScale() {
        return new net.minecraft.client.util.Window(MinecraftClient.getInstance()).getScaleFactor();
    }

    @Override
    public String keyLabel(String name) {
        return IcecoreFabricClient.keyName(name);
    }

    @Override
    public void fill(IcecoreHud.Data data) {
        MinecraftClient client = MinecraftClient.getInstance();
        ClientPlayerEntity player = client.player;
        data.fps = MinecraftClient.getCurrentFps();
        data.x = player.x;
        data.y = player.y;
        data.z = player.z;
        data.yaw = player.yaw;
        data.world = client.getCurrentServerEntry() != null ? client.getCurrentServerEntry().address
            : client.getServer() != null ? client.getServer().getLevelName() : "";
        data.dimension = player.dimension == 0 ? "minecraft:overworld" : player.dimension == -1 ? "minecraft:the_nether" : player.dimension == 1 ? "minecraft:the_end" : "dimension " + player.dimension;
        data.hurtTime = player.hurtTime;
        data.inScreen = client.currentScreen != null;
        data.forward = client.options.forwardKey.isPressed();
        data.left = client.options.leftKey.isPressed();
        data.back = client.options.backKey.isPressed();
        data.right = client.options.rightKey.isPressed();
        data.jump = client.options.jumpKey.isPressed();
        data.attack = client.options.attackKey.isPressed();
        data.use = client.options.useKey.isPressed();
        if (IcecoreMods.ARMOR.enabled) {
            for (int slot = 0; slot < 5; slot++) {
                ItemStack stack = STACKS[slot] = slot == 4 ? player.getMainHandStack() : player.inventory.field_15083.get(3 - slot);
                data.item[slot] = !stack.isEmpty();
                data.count[slot] = stack.getCount();
                data.maxDurability[slot] = stack.isDamageable() ? stack.getMaxDamage() : 0;
                data.durability[slot] = stack.getMaxDamage() - stack.getDamage();
            }
        }
        data.pitch = player.pitch;
        data.health = player.getHealth() + player.getAbsorption();
        data.food = player.getHungerManager().getFoodLevel();
        data.saturation = player.getHungerManager().getSaturationLevel();
        data.motionY = player.velocityY;
        data.onGround = player.onGround;
        data.strength = player.method_13275(0.0F);
        data.gliding = player.method_13055();
        net.minecraft.item.Item held = player.getMainHandStack().getItem();
        data.axe = held instanceof net.minecraft.item.AxeItem;
        data.weapon = data.axe || held instanceof net.minecraft.item.SwordItem;
        ItemStack chest = STACKS[5] = player.getStack(EquipmentSlot.CHEST);
        data.elytra = chest.getItem() == Items.ELYTRA;
        data.elytraDurability = data.elytra ? (chest.getMaxDamage() - chest.getDamage()) * 100 / Math.max(1, chest.getMaxDamage()) : 0;
        if (STACKS[6] == null) STACKS[6] = new ItemStack(Items.SHIELD);
        data.aimBlocking = client.targetedEntity instanceof LivingEntity && ((LivingEntity) client.targetedEntity).method_13054();
        data.aimLiving = client.targetedEntity instanceof LivingEntity;
        data.aimName = client.targetedEntity instanceof PlayerEntity ? ((PlayerEntity) client.targetedEntity).getGameProfile().getName() : "";
        // Brightness above the slider's maximum; the player's own value comes back when the mod is off.
        if (IcecoreMods.FULLBRIGHT.enabled) {
            if (client.options.gamma < 10.0F) {
                savedGamma = client.options.gamma;
                client.options.gamma = 100.0F;
            }
        } else if (client.options.gamma >= 10.0F) {
            client.options.gamma = savedGamma;
        }
        // Slower values are read five times a second.
        if (timer++ % 4 != 0) return;
        PlayerListEntry info = client.getNetworkHandler() == null ? null : client.getNetworkHandler().getPlayerListEntry(player.getUuid());
        data.ping = info == null || client.isIntegratedServerRunning() ? -1 : info.getLatency();
        data.server = client.getCurrentServerEntry() == null ? "" : client.getCurrentServerEntry().address;
        data.clearEffects();
        if (IcecoreMods.EFFECTS.enabled) {
            for (StatusEffectInstance effect : player.getStatusEffectInstances()) {
                data.effectNames.add(I18n.translate(effect.getTranslationKey()) + IcecoreHud.level(effect.getAmplifier()));
                data.effectTicks.add(effect.isPermanent() ? -1 : effect.getDuration());
                data.effectColors.add(effect.getStatusEffect().getColor());
            }
        }
        data.pearls = data.apples = 0;
        for (int slot = 0; slot < player.inventory.getInvSize(); slot++) {
            ItemStack stack = player.inventory.getInvStack(slot);
            if (stack.getItem() == Items.ENDER_PEARL) data.pearls += stack.getCount();
            else if (stack.getItem() == Items.GOLDEN_APPLE) data.apples += stack.getCount();
        }
        if (IcecoreMods.POTIONS.enabled) {
            data.potions = 0;
            for (int slot = 0; slot < player.inventory.getInvSize(); slot++) {
                net.minecraft.potion.Potion potion = net.minecraft.potion.PotionUtil.getPotion(player.inventory.getInvStack(slot));
                if (potion == net.minecraft.potion.Potions.HEALING || potion == net.minecraft.potion.Potions.STRONG_HEALING) data.potions++;
            }
        }
    }

    @Override
    public void sprint(boolean down) {
        KeyBinding.setKeyPressed(MinecraftClient.getInstance().options.sprintKey.getCode(), down);
    }

    @Override
    public void sneak(boolean down) {
        KeyBinding.setKeyPressed(MinecraftClient.getInstance().options.sneakKey.getCode(), down);
    }

    @Override
    public void sound(String name) {
        ClientPlayerEntity player = MinecraftClient.getInstance().player;
        if (player != null) player.playSound(name.equals("Bell") ? Sounds.BLOCK_NOTE_BELL : name.equals("Orb") ? Sounds.ENTITY_EXPERIENCE_ORB_PICKUP : name.equals("Arrow hit") ? Sounds.ENTITY_ARROW_HIT_PLAYER
            : name.equals("Anvil") ? Sounds.BLOCK_ANVIL_LAND : name.equals("Click") ? Sounds.UI_BUTTON_CLICK : Sounds.BLOCK_NOTE_PLING, 0.6F, 1.0F);
    }

    @Override
    public void pause() {
        MinecraftClient.getInstance().openGameMenuScreen();
    }

    private boolean cameraChanged;

    @Override
    public void fightCam(boolean on) {
        MinecraftClient client = MinecraftClient.getInstance();
        if (on && client.options.perspective == 0) {
            client.options.perspective = 1;
            cameraChanged = true;
        } else if (!on && cameraChanged) {
            if (client.options.perspective == 1) client.options.perspective = 0;
            cameraChanged = false;
        }
    }

    /** Uses the same clicks as a player in the inventory. */
    @Override
    public boolean elytraSwap() {
        MinecraftClient client = MinecraftClient.getInstance();
        ClientPlayerEntity player = client.player;
        if (client.interactionManager == null || player.openScreenHandler != player.playerScreenHandler || !player.inventory.getCursorStack().isEmpty()) return false;
        ItemStack worn = player.getStack(EquipmentSlot.CHEST);
        if (!worn.isEmpty() && !player.playerScreenHandler.getSlot(6).canTakeItems(player)) return false;
        boolean wantElytra = worn.getItem() != Items.ELYTRA;
        int best = -1;
        int bestValue = -1;
        // 9 to 35 is the inventory, 36 to 44 the hotbar and 45 the offhand.
        for (int slot = 9; slot <= 45; slot++) {
            ItemStack stack = player.playerScreenHandler.getSlot(slot).getStack();
            if (stack.isEmpty()) continue;
            boolean elytra = stack.getItem() == Items.ELYTRA;
            if (elytra != wantElytra || !elytra && (!stack.isDamageable() || net.minecraft.entity.mob.MobEntity.method_13083(stack) != EquipmentSlot.CHEST)) continue;
            int value = elytra ? stack.getMaxDamage() - stack.getDamage() : stack.getMaxDamage();
            if (value <= bestValue) continue;
            best = slot;
            bestValue = value;
        }
        if (best < 0) return false;
        // This version can swap with the hotbar only; the offhand goes through the cursor like the inventory.
        if (best >= 36 && best < 45) {
            click(client, 6, best - 36, true);
            return true;
        }
        click(client, best, 0, false);
        click(client, 6, 0, false);
        if (!worn.isEmpty()) click(client, best, 0, false);
        return true;
    }

    private static void click(MinecraftClient client, int slot, int button, boolean swap) {
        client.interactionManager.method_1224(client.player.playerScreenHandler.syncId, slot, button, swap ? net.minecraft.util.ItemAction.SWAP : net.minecraft.util.ItemAction.PICKUP, client.player);
    }

    @Override
    public void smoothMouse(boolean on) {
        MinecraftClient.getInstance().options.smoothCameraEnabled = on;
    }
}
