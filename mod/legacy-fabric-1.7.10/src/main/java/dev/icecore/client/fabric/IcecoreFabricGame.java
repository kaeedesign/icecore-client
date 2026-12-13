package dev.icecore.client.fabric;

import dev.icecore.client.mods.IcecoreHud;
import dev.icecore.client.mods.IcecoreLegacyKeys;
import dev.icecore.client.mods.IcecoreMods;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.option.KeyBinding;
import net.minecraft.client.resource.language.I18n;
import net.minecraft.entity.effect.StatusEffect;
import net.minecraft.entity.effect.StatusEffectInstance;
import net.minecraft.entity.LivingEntity;
import net.minecraft.entity.player.ClientPlayerEntity;
import net.minecraft.entity.player.PlayerEntity;
import net.minecraft.item.ItemStack;
import net.minecraft.item.Items;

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
        ClientPlayerEntity player = MinecraftClient.getInstance().field_3805;
        return player == null ? 0.0F : player.yaw;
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

    @Override
    public boolean firstPerson() {
        return MinecraftClient.getInstance().options.perspective == 0;
    }

    @Override
    public double guiScale() {
        return new net.minecraft.client.util.Window(MinecraftClient.getInstance(), MinecraftClient.getInstance().width, MinecraftClient.getInstance().height).getScaleFactor();
    }

    @Override
    public String keyLabel(String name) {
        return IcecoreFabricClient.keyName(name);
    }

    @Override
    public void fill(IcecoreHud.Data data) {
        MinecraftClient client = MinecraftClient.getInstance();
        ClientPlayerEntity player = client.field_3805;
        int space = client.fpsDebugString.indexOf(' ');
        data.fps = space > 0 ? Integer.parseInt(client.fpsDebugString.substring(0, space)) : 0;
        data.x = player.x;
        data.y = player.boundingBox.minY;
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
                ItemStack stack = STACKS[slot] = slot == 4 ? player.inventory.getMainHandStack() : player.inventory.armor[3 - slot];
                data.item[slot] = stack != null;
                if (stack == null) continue;
                data.count[slot] = stack.count;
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
        data.ping = -1;
        if (client.getNetworkHandler() != null && !client.isIntegratedServerRunning()) {
            for (Object entry : client.getNetworkHandler().field_7911) {
                net.minecraft.client.class_482 info = (net.minecraft.client.class_482) entry;
                if (info.field_1679.equals(player.getGameProfile().getName())) data.ping = info.field_1680;
            }
        }
        data.server = client.getCurrentServerEntry() == null ? "" : client.getCurrentServerEntry().address;
        data.clearEffects();
        if (IcecoreMods.EFFECTS.enabled) {
            for (Object entry : player.getStatusEffectInstances()) {
                StatusEffectInstance effect = (StatusEffectInstance) entry;
                data.effectNames.add(I18n.translate(effect.getTranslationKey()) + IcecoreHud.level(effect.getAmplifier()));
                data.effectTicks.add(effect.getDuration());
                data.effectColors.add(StatusEffect.STATUS_EFFECTS[effect.getEffectId()].getColor());
            }
        }
        data.pearls = data.apples = 0;
        for (ItemStack stack : player.inventory.main) {
            if (stack != null && stack.getItem() == Items.ENDER_PEARL) data.pearls += stack.count;
            else if (stack != null && stack.getItem() == Items.GOLDEN_APPLE) data.apples += stack.count;
        }
        if (IcecoreMods.POTIONS.enabled) {
            data.potions = 0;
            for (ItemStack stack : player.inventory.main) {
                // The low four bits are the kind of potion; five is instant health.
                if (stack != null && stack.getItem() == Items.POTION && (stack.getData() & 15) == 5) data.potions += stack.count;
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
        ClientPlayerEntity player = MinecraftClient.getInstance().field_3805;
        if (player != null) player.playSound(name.equals("Bell") ? "note.bassattack" : name.equals("Orb") ? "random.orb" : name.equals("Arrow hit") ? "random.successful_hit"
            : name.equals("Anvil") ? "random.anvil_land" : name.equals("Click") ? "random.click" : "note.pling", 0.6F, 1.0F);
    }

    @Override
    public void pause() {
        MinecraftClient.getInstance().openGameMenuScreen();
    }

    @Override
    public void smoothMouse(boolean on) {
        MinecraftClient.getInstance().options.smoothCameraEnabled = on;
    }
}
