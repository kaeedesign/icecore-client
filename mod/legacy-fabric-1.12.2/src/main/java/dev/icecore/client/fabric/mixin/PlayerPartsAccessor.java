package dev.icecore.client.fabric.mixin;

import net.minecraft.entity.data.TrackedData;
import net.minecraft.entity.player.PlayerEntity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.gen.Accessor;

/** The outer skin layers a player shows. */
@Mixin(PlayerEntity.class)
public interface PlayerPartsAccessor {
    @Accessor("field_14796")
    static TrackedData<Byte> icecore$parts() {
        throw new AssertionError();
    }
}
