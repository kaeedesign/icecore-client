package dev.icecore.client.modern;

import com.mojang.blaze3d.systems.RenderSystem;
import com.mojang.blaze3d.vertex.DefaultVertexFormat;
import dev.icecore.client.mods.IcecoreOutline;
import net.minecraft.client.renderer.RenderType;

/** The game's lines with their own thickness. */
public final class IcecoreLines extends RenderType {
    public static final IcecoreLines TYPE = new IcecoreLines();

    private IcecoreLines() {
        super("icecore_outline", DefaultVertexFormat.POSITION_COLOR, 1, 1536, false, false, () -> {
            RenderType.lines().setupRenderState();
            RenderSystem.lineWidth(IcecoreOutline.width());
        }, () -> RenderType.lines().clearRenderState());
    }
}
