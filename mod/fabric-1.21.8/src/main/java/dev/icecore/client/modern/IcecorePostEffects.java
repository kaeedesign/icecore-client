package dev.icecore.client.modern;

import com.mojang.blaze3d.buffers.GpuBuffer;
import com.mojang.blaze3d.pipeline.BlendFunction;
import com.mojang.blaze3d.pipeline.RenderPipeline;
import com.mojang.blaze3d.pipeline.RenderTarget;
import com.mojang.blaze3d.platform.DepthTestFunction;
import java.util.function.BiFunction;
import com.mojang.blaze3d.shaders.ShaderType;
import com.mojang.blaze3d.shaders.UniformType;
import com.mojang.blaze3d.systems.CommandEncoder;
import com.mojang.blaze3d.systems.GpuDevice;
import com.mojang.blaze3d.systems.RenderPass;
import com.mojang.blaze3d.systems.RenderSystem;
import com.mojang.blaze3d.textures.FilterMode;
import com.mojang.blaze3d.textures.GpuTexture;
import com.mojang.blaze3d.textures.GpuTextureView;
import com.mojang.blaze3d.vertex.DefaultVertexFormat;
import com.mojang.blaze3d.vertex.VertexFormat;
import dev.icecore.client.mods.IcecorePost;
import java.nio.ByteBuffer;
import java.util.OptionalInt;
import net.minecraft.client.Minecraft;
import net.minecraft.resources.ResourceLocation;
import org.lwjgl.system.MemoryStack;

/** Motion Blur and Vibrance on Minecraft 1.21.11: drawn over the finished world, before the HUD. */
public final class IcecorePostEffects {
    private static final String VERTEX = "#version 330\n"
        + "out vec2 texCoord;\n"
        + "void main() {\n    vec2 uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);\n    gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);\n    texCoord = uv;\n}\n";
    private static final String FRAGMENT = "#version 330\n"
        + "uniform sampler2D InSampler;\nlayout(std140) uniform IcecorePost {\n    vec4 first;\n    vec4 second;\n    vec4 third;\n};\n"
        + "in vec2 texCoord;\nout vec4 fragColor;\n"
        + "void main() {\n" + IcecorePost.sample("texture") + IcecorePost.FORMULA + "    fragColor = vec4(color, first.x);\n}\n";
    private static final ResourceLocation ID = ResourceLocation.fromNamespaceAndPath("icecore", "core/post");
    private static final BiFunction<ResourceLocation, ShaderType, String> SOURCE = (id, type) -> type == ShaderType.VERTEX ? VERTEX : FRAGMENT;
    private static RenderPipeline pipeline;
    private static GpuTexture history;
    private static GpuTextureView historyView;
    /** One for the blur, one for the colours: both are used in the same frame. */
    private static final GpuBuffer[] VALUES = new GpuBuffer[2];

    public static void render(RenderTarget target) {
        Minecraft client = Minecraft.getInstance();
        if (client.level == null) return;
        boolean inScreen = client.screen != null;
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
            .withSampler("InSampler").withUniform("IcecorePost", UniformType.UNIFORM_BUFFER)
            .withBlend(BlendFunction.TRANSLUCENT).withDepthWrite(false).withDepthTestFunction(DepthTestFunction.NO_DEPTH_TEST)
            .withColorWrite(true, false).withCull(false)
            .withVertexFormat(DefaultVertexFormat.EMPTY, VertexFormat.Mode.TRIANGLES).build();
        // Forgotten by the game when resource packs are reloaded, so it is asked for every time.
        if (!device.precompilePipeline(pipeline, SOURCE).isValid()) throw new IllegalStateException("the shader does not compile");
        boolean fresh = history == null || history.getWidth(0) != width || history.getHeight(0) != height;
        if (fresh) {
            if (history != null) {
                historyView.close();
                history.close();
            }
            history = device.createTexture("icecore post", 15, main.getFormat(), width, height, 1, 1);
            history.setTextureFilter(FilterMode.NEAREST, false);
            history.setAddressMode(com.mojang.blaze3d.textures.AddressMode.CLAMP_TO_EDGE);
            historyView = device.createTextureView(history);
        }
        CommandEncoder encoder = device.createCommandEncoder();
        Minecraft client = Minecraft.getInstance();
        net.minecraft.client.Camera camera = client.gameRenderer.getMainCamera();
        IcecorePost.look(camera.getYRot(), camera.getXRot(), IcecorePost.zoomed(client.options.fov().get()), width / (float) Math.max(1, height));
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
            if (VALUES[index] == null) VALUES[index] = device.createBuffer(() -> "icecore post", GpuBuffer.USAGE_UNIFORM | GpuBuffer.USAGE_COPY_DST, 48);
            encoder.writeToBuffer(VALUES[index].slice(), data);
        }
        try (RenderPass pass = encoder.createRenderPass(() -> "icecore post", target, OptionalInt.empty())) {
            pass.setPipeline(pipeline);
            pass.bindSampler("InSampler", historyView);
            pass.setUniform("IcecorePost", VALUES[index].slice());
            pass.draw(0, 3);
        }
    }

    private IcecorePostEffects() {
    }
}
