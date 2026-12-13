package dev.icecore.client.modern;

import dev.icecore.client.mods.IcecoreHud;
import dev.icecore.client.mods.IcecoreMods;
import net.minecraft.client.Minecraft;
import net.minecraft.client.player.LocalPlayer;
import net.minecraft.core.Holder;
import net.minecraft.resources.ResourceKey;
import net.minecraft.tags.ItemTags;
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
        return stack.is(ItemTags.SWORDS) || axe(stack) || stack.getItem() == Items.MACE || stack.getItem() == Items.TRIDENT || stack.is(ItemTags.SPEARS);
    }

    static boolean axe(ItemStack stack) {
        return stack.is(ItemTags.AXES);
    }

    /** Right before the game handles an attack click. */
    public static void before(Minecraft client) {
        if (!IcecoreHud.swapping() || previous >= 0 || slam > 0 || client.player == null) return;
        if (!(client.hitResult instanceof EntityHitResult hit) || !(hit.getEntity() instanceof LivingEntity living) || !living.isAlive()) return;
        ItemStack held = client.player.getMainHandItem();
        boolean axe = axe(held) && IcecoreMods.SWAP.on("axe");
        if (!axe && !(held.is(ItemTags.SWORDS) && IcecoreMods.SWAP.on("sword"))) return;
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
            boolean aimed = client.hitResult instanceof EntityHitResult hit && hit.getEntity() == slamTarget;
            if (aimed && slamTarget.isAlive() && IcecoreHud.swapping() && client.gui.screen() == null && client.gameMode != null && axe(player.getMainHandItem()) && take(player)) {
                client.gameMode.attack(player, slamTarget);
                player.swing(InteractionHand.MAIN_HAND, player.getMainHandItem().getAttackAnimation(), false);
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
        if (has(player.getInventory().getItem(slot), Enchantments.BREACH)) IcecoreHud.toast("Breach swap", 0xFF8BE4FF);
        previous = player.getInventory().getSelectedSlot();
        mace = slot;
        select(player, slot);
        return true;
    }

    /** A slot the player chose in the meantime is kept. */
    private static void restore(LocalPlayer player) {
        if (player.getInventory().getSelectedSlot() == mace) select(player, previous);
        previous = mace = -1;
        back = 0;
    }

    private static void select(LocalPlayer player, int slot) {
        player.getInventory().setSelectedSlot(slot);
    }

    private static int find(LocalPlayer player) {
        int first = -1;
        boolean dynamic = IcecoreMods.SWAP.on("dynamic");
        ResourceKey<Enchantment> wanted = player.fallDistance >= IcecoreMods.SWAP.get("height").decimal() ? Enchantments.WIND_BURST : Enchantments.BREACH;
        for (int slot = 0; slot < 9; slot++) {
            ItemStack stack = player.getInventory().getItem(slot);
            if (stack.getItem() != Items.MACE) continue;
            if (!dynamic || has(stack, wanted)) return slot;
            if (first < 0) first = slot;
        }
        return first;
    }

    private static boolean has(ItemStack stack, ResourceKey<Enchantment> wanted) {
        for (Holder<Enchantment> enchantment : stack.getEnchantments().keySet()) if (enchantment.is(wanted)) return true;
        return false;
    }

    private IcecoreSwap() {
    }
}
