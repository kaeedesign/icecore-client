package dev.icecore.client.fabric;

import dev.icecore.client.mods.IcecoreMods;
import net.minecraft.entity.Entity;
import net.minecraft.entity.LivingEntity;
import net.minecraft.entity.decoration.ArmorStandEntity;
import net.minecraft.entity.ItemEntity;
import net.minecraft.entity.player.PlayerEntity;
import net.minecraft.entity.projectile.Projectile;

/** Which entities get a box and in what colour. */
public final class IcecoreHitboxes {
    /** 0 when there is no box. */
    public static int color(Entity entity) {
        IcecoreMods.Mod mod = IcecoreMods.HITBOXES;
        if (!mod.enabled || entity.isInvisible()) return 0;
        if (entity instanceof PlayerEntity) {
            PlayerEntity player = (PlayerEntity) entity;
            if (!mod.on("players")) return 0;
            return mod.get(mod.get("friends").contains(player.getGameProfile().getName()) ? "friend" : "player").color();
        }
        if (entity instanceof Projectile) return mod.on("projectiles") ? mod.get("projectile").color() : 0;
        if (entity instanceof ItemEntity) return mod.on("items") ? mod.get("mob").color() : 0;
        return entity instanceof LivingEntity && !(entity instanceof ArmorStandEntity) && mod.on("mobs") ? mod.get("mob").color() : 0;
    }

    private IcecoreHitboxes() {
    }
}
