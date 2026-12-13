package dev.icecore.client.modern;

import com.mojang.blaze3d.vertex.MeshData;
import com.mojang.blaze3d.vertex.VertexFormat;
import dev.icecore.client.mods.IcecoreMods;
import dev.icecore.client.mods.IcecoreOutline;
import java.util.function.Supplier;
import net.minecraft.client.renderer.RenderType;

/** The game's lines with their own thickness. */
public final class IcecoreLines extends RenderType {
    public static final IcecoreLines OUTLINE = new IcecoreLines("icecore_outline", IcecoreOutline::width);
    public static final IcecoreLines HITBOXES = new IcecoreLines("icecore_hitboxes", () -> (float) IcecoreMods.HITBOXES.get("width").number());
    /** In use while one of these is drawn. */
    public static float width;
    private final Supplier<Float> wanted;

    private IcecoreLines(String name, Supplier<Float> wanted) {
        super(name, 1536, false, false, () -> {}, () -> {});
        this.wanted = wanted;
    }

    @Override
    public void draw(MeshData mesh) {
        width = wanted.get();
        try {
            RenderType.lines().draw(mesh);
        } finally {
            width = 0.0F;
        }
    }

    @Override
    public com.mojang.blaze3d.pipeline.RenderTarget getRenderTarget() {
        return RenderType.lines().getRenderTarget();
    }

    @Override
    public com.mojang.blaze3d.pipeline.RenderPipeline getRenderPipeline() {
        return RenderType.lines().getRenderPipeline();
    }

    @Override
    public VertexFormat format() {
        return RenderType.lines().format();
    }

    @Override
    public VertexFormat.Mode mode() {
        return RenderType.lines().mode();
    }
}
