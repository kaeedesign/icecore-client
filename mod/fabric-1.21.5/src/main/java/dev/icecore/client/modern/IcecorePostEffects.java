package dev.icecore.client.modern;

import dev.icecore.client.mods.IcecorePost;
import net.minecraft.client.Minecraft;
import org.lwjgl.opengl.GL11;
import org.lwjgl.opengl.GL13;
import org.lwjgl.opengl.GL14;
import org.lwjgl.opengl.GL20;
import org.lwjgl.opengl.GL30;

import java.nio.ByteBuffer;

/** Motion Blur and Vibrance on Minecraft 1.21.1: drawn over the finished world, before the HUD. Leaves the GL state as it was. */
public final class IcecorePostEffects {
    private static final String VERTEX = "#version 150\nout vec2 texCoord;\n"
        + "void main() {\n    vec2 uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);\n    gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);\n    texCoord = uv;\n}\n";
    private static final String FRAGMENT = "#version 150\nuniform sampler2D InSampler;\nuniform vec4 first;\nuniform vec4 second;\nuniform vec4 third;\nin vec2 texCoord;\nout vec4 fragColor;\n"
        + "void main() {\n" + IcecorePost.sample("texture") + IcecorePost.FORMULA + "    fragColor = vec4(color, first.x);\n}\n";
    private static int program, vertexArray, texture, textureWidth, textureHeight, first, second, third;

    public static void render(int width, int height) {
        boolean inScreen = Minecraft.getInstance().screen != null;
        boolean blur = IcecorePost.blurWanted(inScreen);
        boolean colors = IcecorePost.vibrance();
        if (!blur && !colors) {
            IcecorePost.blur(true, inScreen);
            return;
        }
        com.mojang.blaze3d.textures.GpuTexture target = Minecraft.getInstance().getMainRenderTarget().getColorTexture();
        if (!(target instanceof com.mojang.blaze3d.opengl.GlTexture main) || !(com.mojang.blaze3d.systems.RenderSystem.getDevice() instanceof com.mojang.blaze3d.opengl.GlDevice device)) return;
        int oldFrame = GL11.glGetInteger(GL30.GL_FRAMEBUFFER_BINDING);
        int oldReadFrame = GL11.glGetInteger(GL30.GL_READ_FRAMEBUFFER_BINDING);
        int[] oldView = new int[4];
        GL11.glGetIntegerv(GL11.GL_VIEWPORT, oldView);
        int oldProgram = GL11.glGetInteger(GL20.GL_CURRENT_PROGRAM);
        int oldArray = GL11.glGetInteger(GL30.GL_VERTEX_ARRAY_BINDING);
        int oldUnit = GL11.glGetInteger(GL13.GL_ACTIVE_TEXTURE);
        GL13.glActiveTexture(GL13.GL_TEXTURE0);
        int oldTexture = GL11.glGetInteger(GL11.GL_TEXTURE_BINDING_2D);
        boolean blend = GL11.glIsEnabled(GL11.GL_BLEND);
        boolean depth = GL11.glIsEnabled(GL11.GL_DEPTH_TEST);
        boolean cull = GL11.glIsEnabled(GL11.GL_CULL_FACE);
        boolean scissor = GL11.glIsEnabled(GL11.GL_SCISSOR_TEST);
        int sourceRgb = GL11.glGetInteger(GL14.GL_BLEND_SRC_RGB), targetRgb = GL11.glGetInteger(GL14.GL_BLEND_DST_RGB);
        int sourceAlpha = GL11.glGetInteger(GL14.GL_BLEND_SRC_ALPHA), targetAlpha = GL11.glGetInteger(GL14.GL_BLEND_DST_ALPHA);
        // A sampler object bound by another mod would override how the picture is read.
        int oldSampler = org.lwjgl.opengl.GL.getCapabilities().OpenGL33 ? GL11.glGetInteger(org.lwjgl.opengl.GL33.GL_SAMPLER_BINDING) : 0;
        if (oldSampler != 0) org.lwjgl.opengl.GL33.glBindSampler(0, 0);
        try {
            GL30.glBindFramebuffer(GL30.GL_FRAMEBUFFER, main.getFbo(device.directStateAccess(), null));
            GL11.glViewport(0, 0, width, height);
            if (program == 0) create();
            GL11.glBindTexture(GL11.GL_TEXTURE_2D, texture);
            boolean fresh = textureWidth != width || textureHeight != height;
            if (fresh) {
                GL11.glTexImage2D(GL11.GL_TEXTURE_2D, 0, GL11.GL_RGBA8, width, height, 0, GL11.GL_RGBA, GL11.GL_UNSIGNED_BYTE, (ByteBuffer) null);
                textureWidth = width;
                textureHeight = height;
            }
            GL20.glUseProgram(program);
            GL30.glBindVertexArray(vertexArray);
            GL11.glEnable(GL11.GL_BLEND);
            GL14.glBlendFuncSeparate(GL11.GL_SRC_ALPHA, GL11.GL_ONE_MINUS_SRC_ALPHA, GL11.GL_ZERO, GL11.GL_ONE);
            GL11.glDisable(GL11.GL_DEPTH_TEST);
            GL11.glDisable(GL11.GL_CULL_FACE);
            GL11.glDisable(GL11.GL_SCISSOR_TEST);
            Minecraft client = Minecraft.getInstance();
            net.minecraft.client.Camera camera = client.gameRenderer.getMainCamera();
            IcecorePost.look(camera.getYRot(), camera.getXRot(), IcecorePost.zoomed(client.options.fov().get()), width / (float) Math.max(1, height));
            float alpha = IcecorePost.blur(fresh, inScreen);
            if (alpha > 0.0F) pass(IcecorePost.values(alpha, false, false));
            GL11.glCopyTexSubImage2D(GL11.GL_TEXTURE_2D, 0, 0, 0, 0, 0, width, height);
            boolean smooth = IcecorePost.smooth();
            if (colors || smooth) pass(IcecorePost.values(1.0F, colors, smooth));
        } catch (Throwable problem) {
            IcecorePost.fail(problem);
        } finally {
            GL30.glBindFramebuffer(GL30.GL_DRAW_FRAMEBUFFER, oldFrame);
            GL30.glBindFramebuffer(GL30.GL_READ_FRAMEBUFFER, oldReadFrame);
            GL11.glViewport(oldView[0], oldView[1], oldView[2], oldView[3]);
            if (oldSampler != 0) org.lwjgl.opengl.GL33.glBindSampler(0, oldSampler);
            GL14.glBlendFuncSeparate(sourceRgb, targetRgb, sourceAlpha, targetAlpha);
            set(GL11.GL_BLEND, blend);
            set(GL11.GL_DEPTH_TEST, depth);
            set(GL11.GL_CULL_FACE, cull);
            set(GL11.GL_SCISSOR_TEST, scissor);
            GL30.glBindVertexArray(oldArray);
            GL20.glUseProgram(oldProgram);
            GL11.glBindTexture(GL11.GL_TEXTURE_2D, oldTexture);
            GL13.glActiveTexture(oldUnit);
        }
    }

    private static void set(int state, boolean on) {
        if (on) GL11.glEnable(state);
        else GL11.glDisable(state);
    }

    private static void pass(float[] values) {
        GL20.glUniform4f(first, values[0], values[1], values[2], values[3]);
        GL20.glUniform4f(second, values[4], values[5], values[6], values[7]);
        GL20.glUniform4f(third, values[8], values[9], values[10], values[11]);
        GL11.glDrawArrays(GL11.GL_TRIANGLES, 0, 3);
    }

    private static int shader(int type, String source) {
        int shader = GL20.glCreateShader(type);
        GL20.glShaderSource(shader, source);
        GL20.glCompileShader(shader);
        if (GL20.glGetShaderi(shader, GL20.GL_COMPILE_STATUS) == 0) throw new IllegalStateException(GL20.glGetShaderInfoLog(shader, 2000));
        return shader;
    }

    private static void create() {
        int vertex = shader(GL20.GL_VERTEX_SHADER, VERTEX);
        int fragment = shader(GL20.GL_FRAGMENT_SHADER, FRAGMENT);
        int created = GL20.glCreateProgram();
        GL20.glAttachShader(created, vertex);
        GL20.glAttachShader(created, fragment);
        GL30.glBindFragDataLocation(created, 0, "fragColor");
        GL20.glLinkProgram(created);
        if (GL20.glGetProgrami(created, GL20.GL_LINK_STATUS) == 0) throw new IllegalStateException(GL20.glGetProgramInfoLog(created, 2000));
        GL20.glDeleteShader(vertex);
        GL20.glDeleteShader(fragment);
        GL20.glUseProgram(created);
        GL20.glUniform1i(GL20.glGetUniformLocation(created, "InSampler"), 0);
        first = GL20.glGetUniformLocation(created, "first");
        second = GL20.glGetUniformLocation(created, "second");
        third = GL20.glGetUniformLocation(created, "third");
        vertexArray = GL30.glGenVertexArrays();
        texture = GL11.glGenTextures();
        GL11.glBindTexture(GL11.GL_TEXTURE_2D, texture);
        GL11.glTexParameteri(GL11.GL_TEXTURE_2D, GL11.GL_TEXTURE_MIN_FILTER, GL11.GL_NEAREST);
        GL11.glTexParameteri(GL11.GL_TEXTURE_2D, GL11.GL_TEXTURE_MAG_FILTER, GL11.GL_NEAREST);
        GL11.glTexParameteri(GL11.GL_TEXTURE_2D, GL11.GL_TEXTURE_WRAP_S, 0x812F);
        GL11.glTexParameteri(GL11.GL_TEXTURE_2D, GL11.GL_TEXTURE_WRAP_T, 0x812F);
        program = created;
    }

    private IcecorePostEffects() {
    }
}
