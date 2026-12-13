package dev.icecore.client.fabric.mixin;

import net.minecraft.client.render.Frustum;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.gen.Accessor;

/** The frustum vanilla already worked out for this frame; asking for a new one would stall the graphics driver. */
@Mixin(Frustum.class)
public interface FrustumAccessor {
    @Accessor("instance")
    static Frustum icecore$current() {
        throw new AssertionError();
    }
}
