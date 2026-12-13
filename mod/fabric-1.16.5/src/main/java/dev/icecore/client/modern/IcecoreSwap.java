package dev.icecore.client.modern;

import dev.icecore.client.mods.IcecoreHud;
import dev.icecore.client.mods.IcecoreMods;
import net.minecraft.client.Minecraft;
import net.minecraft.client.player.LocalPlayer;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.item.enchantment.Enchantment;
import net.minecraft.world.item.enchantment.Enchantments;
import net.minecraft.world.phys.EntityHitResult;

import java.util.concurrent.ThreadLocalRandom;

/** Swap Helper: attacks with a mace from the hotbar and goes back to the weapon held before. Off unless the player turns it on. */
public final class IcecoreSwap {
    private static int previous = -1;
    private static int mace = -1;
    private static int back;
    private static int slam;
    private static Entity slamTarget;

    static boolean weapon(ItemStack stack) {
        return stack.getItem() instanceof net.minecraft.world.item.SwordItem || axe(stack) || stack.getItem() == Items.TRIDENT;
    }

    static boolean axe(ItemStack stack) {
        return stack.getItem() instanceof net.minecraft.world.item.AxeItem;
    }

    /** Right before the game handles an attack click. */
    public static void before(Minecraft client) {
        if (!IcecoreHud.swapping() || previous >= 0 || slam > 0 || client.player == null) return;
        if (!(client.hitResult instanceof EntityHitResult)) return;
        Entity entity = ((EntityHitResult) client.hitResult).getEntity();
        if (!(entity instanceof LivingEntity) || !entity.isAlive()) return;
        LivingEntity living = (LivingEntity) entity;
        ItemStack held = client.player.getMainHandItem();
        boolean axe = axe(held) && IcecoreMods.SWAP.on("axe");
        if (!axe && !(held.getItem() instanceof net.minecraft.world.item.SwordItem && IcecoreMods.SWAP.on("sword"))) return;
        if (axe && living instanceof Player && living.isBlocking()) {
            // The axe must break the shield first; the mace follows.
            if (IcecoreMods.SWAP.on("slam") && find(client.player) >= 0) {
                slam = 1 + random();
                slamTarget = living;
            }
            return;
        }
        take(client.player);
    }

    /** Right after the attack click. */
    public static void after(Minecraft client) {
        if (previous < 0 || back > 0 || client.player == null) return;
        if (IcecoreMods.SWAP.on("visible")) back = IcecoreMods.SWAP.get("delay").number() + random();
        else restore(client.player);
    }

    static void tick(Minecraft client) {
        LocalPlayer player = client.player;
        if (slam > 0 && --slam == 0) {
            boolean aimed = client.hitResult instanceof EntityHitResult && ((EntityHitResult) client.hitResult).getEntity() == slamTarget;
            if (aimed && slamTarget.isAlive() && IcecoreHud.swapping() && client.screen == null && client.gameMode != null && axe(player.getMainHandItem()) && take(player)) {
                client.gameMode.attack(player, slamTarget);
                player.swing(InteractionHand.MAIN_HAND);
                after(client);
            }
            slamTarget = null;
        }
        if (back > 0 && --back == 0) restore(player);
    }

    private static int random() {
        return ThreadLocalRandom.current().nextInt(IcecoreMods.SWAP.get("random").number() + 1);
    }

    private static boolean take(LocalPlayer player) {
        int slot = find(player);
        if (slot < 0) return false;
        previous = player.inventory.selected;
        mace = slot;
        select(player, slot);
        return true;
    }

    /** A slot the player chose in the meantime is kept. */
    private static void restore(LocalPlayer player) {
        if (player.inventory.selected == mace) select(player, previous);
        previous = mace = -1;
        back = 0;
    }

    private static void select(LocalPlayer player, int slot) {
        player.inventory.selected = slot;
    }

    /** This version has no mace yet. */
    private static int find(LocalPlayer player) {
        return -1;
    }

    private IcecoreSwap() {
    }
}
