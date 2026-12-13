package dev.icecore.client.modern;

import com.mojang.blaze3d.pipeline.RenderTarget;
import com.mojang.blaze3d.systems.RenderSystem;
import com.mojang.renderpearl.api.buffers.GpuBuffer;
import com.mojang.renderpearl.api.commands.CommandEncoder;
import com.mojang.renderpearl.api.commands.RenderPass;
import com.mojang.renderpearl.api.device.GpuDevice;
import com.mojang.renderpearl.api.pipeline.BindGroupLayout;
import com.mojang.renderpearl.api.pipeline.BlendFunction;
import com.mojang.renderpearl.api.pipeline.ColorTargetState;
import com.mojang.renderpearl.api.pipeline.CompiledRenderPipeline;
import com.mojang.renderpearl.api.pipeline.PrimitiveTopology;
import com.mojang.renderpearl.api.pipeline.RenderPipeline;
import com.mojang.renderpearl.api.pipeline.ShaderSource;
import com.mojang.renderpearl.api.pipeline.ShaderType;
import com.mojang.renderpearl.api.pipeline.UniformType;
import com.mojang.renderpearl.api.textures.FilterMode;
import com.mojang.renderpearl.api.textures.GpuTexture;
import com.mojang.renderpearl.api.textures.GpuTextureView;
import dev.icecore.client.mods.IcecorePost;
import java.nio.ByteBuffer;
import java.util.Optional;
import net.minecraft.client.Minecraft;
import net.minecraft.resources.Identifier;
import org.lwjgl.system.MemoryStack;

/** Motion Blur and Vibrance on Minecraft 26.3: drawn over the finished world, before the HUD. */
public final class IcecorePostEffects {
    private static final String VERTEX = "#version 330\n#extension GL_ARB_separate_shader_objects : require\n"
        + "layout(location = 0) out vec2 texCoord;\n"
        + "void main() {\n    vec2 uv = vec2((gl_VertexIndex << 1) & 2, gl_VertexIndex & 2);\n    gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);\n    texCoord = uv;\n}\n";
    private static final String FRAGMENT = "#version 330\n#extension GL_ARB_separate_shader_objects : require\n"
        + "uniform sampler2D InSampler;\nlayout(std140) uniform IcecorePost {\n    vec4 first;\n    vec4 second;\n    vec4 third;\n};\n"
        + "layout(location = 0) in vec2 texCoord;\nlayout(location = 0) out vec4 fragColor;\n"
        + "void main() {\n" + IcecorePost.sample("texture") + IcecorePost.FORMULA + "    fragColor = vec4(color, first.x);\n}\n";
    private static final Identifier ID = Identifier.fromNamespaceAndPath("icecore", "core/post");
    private static final ShaderSource SOURCE = new ShaderSource() {
        @Override
        public String getShader(Identifier id, ShaderType type) {
            return type == ShaderType.VERTEX ? VERTEX : FRAGMENT;
        }

        @Override
        public CachedIncludeSource getInclude(Identifier id) {
            return null;
        }

        @Override
        public void close() {
        }
    };
    private static CompiledRenderPipeline compiled;
    private static RenderPipeline pipeline;
    private static GpuTexture history;
    private static GpuTextureView historyView;
    /** One for the blur, one for the colours: both are used in the same frame. */
    private static final GpuBuffer[] VALUES = new GpuBuffer[2];

    public static void render(RenderTarget target) {
        Minecraft client = Minecraft.getInstance();
        if (client.level == null) return;
        boolean inScreen = client.gui.screen() != null;
        boolean blur = IcecorePost.blurWanted(inScreen);
        boolean colors = IcecorePost.vibrance();
        if (!blur && !colors) {
            IcecorePost.blur(true, inScreen);
            return;
        }
        try {
            draw(target, inScreen, blur, colors);
        } catch (Throwable problem) {
            IcecorePost.fail(problem);
        }
    }

    private static void draw(RenderTarget target, boolean inScreen, boolean blur, boolean colors) {
        GpuTexture main = target.getColorTexture();
        GpuTextureView mainView = target.getColorTextureView();
        if (main == null || mainView == null) return;
        GpuDevice device = RenderSystem.getDevice();
        int width = main.getWidth(0), height = main.getHeight(0);
        if (pipeline == null) pipeline = RenderPipeline.builder()
            .withLocation(ID).withVertexShader(ID).withFragmentShader(ID)
            .withBindGroupLayout(BindGroupLayout.builder().withUniform("InSampler", UniformType.COMBINED_IMAGE_SAMPLER)
                .withUniform("IcecorePost", UniformType.UNIFORM_BUFFER).build())
            .withColorTargetState(new ColorTargetState(Optional.of(BlendFunction.TRANSLUCENT), target.getColorTexture().getFormat(), 7))
            .withCull(false).withPrimitiveTopology(PrimitiveTopology.TRIANGLES).build();
        if (compiled == null || compiled.isClosed()) {
            compiled = device.compilePipeline(pipeline, SOURCE, Runnable::run).join().finishCompile();
            if (compiled == null) throw new IllegalStateException("the shader does not compile");
        }
        boolean fresh = history == null || history.getWidth(0) != width || history.getHeight(0) != height;
        if (fresh) {
            if (history != null) {
                historyView.close();
                history.close();
            }
            history = device.createTexture("icecore post", 15, main.getFormat(), width, height, 1, 1);
            historyView = device.createTextureView(history);
        }
        CommandEncoder encoder = device.createCommandEncoder();
        Minecraft client = Minecraft.getInstance();
        net.minecraft.client.Camera camera = client.gameRenderer.mainCamera();
        IcecorePost.look(camera.yRot(), camera.xRot(), camera.getFov(), width / (float) Math.max(1, height));
        float alpha = IcecorePost.blur(fresh, inScreen);
        if (alpha > 0.0F) pass(device, encoder, mainView, 0, IcecorePost.values(alpha, false, false));
        if (blur || colors) encoder.copyTextureToTexture(main, history, 0, 0, 0, 0, 0, width, height);
        boolean smooth = IcecorePost.smooth();
        if (colors || smooth) pass(device, encoder, mainView, 1, IcecorePost.values(1.0F, colors, smooth));
    }

    private static void pass(GpuDevice device, CommandEncoder encoder, GpuTextureView target, int index, float[] values) {
        try (MemoryStack stack = MemoryStack.stackPush()) {
            ByteBuffer data = stack.malloc(48);
            for (float value : values) data.putFloat(value);
            data.flip();
            if (VALUES[index] == null) VALUES[index] = device.createBuffer(() -> "icecore post", GpuBuffer.USAGE_UNIFORM | GpuBuffer.USAGE_COPY_DST, 48L);
            encoder.writeToBuffer(VALUES[index].slice(), data);
        }
        try (RenderPass pass = encoder.createRenderPass(() -> "icecore post", target, Optional.empty())) {
            pass.setPipeline(compiled);
            pass.setUniform("InSampler", historyView, RenderSystem.getSamplerCache().getClampToEdge(FilterMode.NEAREST));
            pass.setUniform("IcecorePost", VALUES[index].slice());
            pass.draw(3, 1, 0, 0);
        }
    }

    private IcecorePostEffects() {
    }
}
