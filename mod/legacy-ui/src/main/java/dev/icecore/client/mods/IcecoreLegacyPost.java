package dev.icecore.client.mods;

import org.lwjgl.opengl.GL11;
import org.lwjgl.opengl.GL13;
import org.lwjgl.opengl.GL14;
import org.lwjgl.opengl.GL20;

import java.nio.ByteBuffer;

/** Motion Blur and Vibrance on Minecraft 1.8.9: drawn over the finished world, before the HUD. Leaves the GL state as it was. */
public final class IcecoreLegacyPost {
    private static final String VERTEX = "#version 120\nvarying vec2 texCoord;\n"
        + "void main() {\n    gl_Position = vec4(gl_Vertex.xy, 0.0, 1.0);\n    texCoord = gl_Vertex.xy * 0.5 + 0.5;\n}\n";
    private static final String FRAGMENT = "#version 120\nuniform sampler2D InSampler;\nuniform vec4 first;\nuniform vec4 second;\nuniform vec4 third;\nvarying vec2 texCoord;\n"
        + "void main() {\n" + IcecorePost.sample("texture2D") + IcecorePost.FORMULA + "    gl_FragColor = vec4(color, first.x);\n}\n";
    private static int program, texture, textureWidth, textureHeight, first, second, third;

    public static void render(int width, int height, boolean inScreen, float yaw, float pitch, float fov) {
        boolean blur = IcecorePost.blurWanted(inScreen);
        boolean colors = IcecorePost.vibrance();
        if (!blur && !colors) {
            IcecorePost.blur(true, inScreen);
            return;
        }
        int oldProgram = 0;
        boolean saved = false;
        try {
            oldProgram = GL11.glGetInteger(GL20.GL_CURRENT_PROGRAM);
            GL11.glPushAttrib(GL11.GL_ALL_ATTRIB_BITS);
            saved = true;
            GL13.glActiveTexture(GL13.GL_TEXTURE0);
            if (program == 0) create();
            GL11.glBindTexture(GL11.GL_TEXTURE_2D, texture);
            boolean fresh = textureWidth != width || textureHeight != height;
            if (fresh) {
                GL11.glTexImage2D(GL11.GL_TEXTURE_2D, 0, GL11.GL_RGBA8, width, height, 0, GL11.GL_RGBA, GL11.GL_UNSIGNED_BYTE, (ByteBuffer) null);
                textureWidth = width;
                textureHeight = height;
            }
            GL20.glUseProgram(program);
            GL11.glViewport(0, 0, width, height);
            GL11.glEnable(GL11.GL_BLEND);
            GL14.glBlendFuncSeparate(GL11.GL_SRC_ALPHA, GL11.GL_ONE_MINUS_SRC_ALPHA, GL11.GL_ZERO, GL11.GL_ONE);
            GL11.glDisable(GL11.GL_ALPHA_TEST);
            GL11.glDisable(GL11.GL_DEPTH_TEST);
            GL11.glDisable(GL11.GL_CULL_FACE);
            GL11.glDisable(GL11.GL_SCISSOR_TEST);
            GL11.glDisable(GL11.GL_FOG);
            GL11.glDepthMask(false);
            IcecorePost.look(yaw, pitch, IcecorePost.zoomed(fov), width / (float) Math.max(1, height));
            float alpha = IcecorePost.blur(fresh, inScreen);
            if (alpha > 0.0F) pass(IcecorePost.values(alpha, false, false));
            GL11.glCopyTexSubImage2D(GL11.GL_TEXTURE_2D, 0, 0, 0, 0, 0, width, height);
            boolean smooth = IcecorePost.smooth();
            if (colors || smooth) pass(IcecorePost.values(1.0F, colors, smooth));
        } catch (Throwable problem) {
            IcecorePost.fail(problem);
        } finally {
            if (saved) {
                GL11.glPopAttrib();
                try {
                    GL20.glUseProgram(oldProgram);
                } catch (Throwable problem) {
                    IcecorePost.fail(problem);
                }
            }
        }
    }

    private static void pass(float[] values) {
        GL20.glUniform4f(first, values[0], values[1], values[2], values[3]);
        GL20.glUniform4f(second, values[4], values[5], values[6], values[7]);
        GL20.glUniform4f(third, values[8], values[9], values[10], values[11]);
        GL11.glBegin(GL11.GL_QUADS);
        GL11.glVertex2f(-1.0F, -1.0F);
        GL11.glVertex2f(1.0F, -1.0F);
        GL11.glVertex2f(1.0F, 1.0F);
        GL11.glVertex2f(-1.0F, 1.0F);
        GL11.glEnd();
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
        GL20.glLinkProgram(created);
        if (GL20.glGetProgrami(created, GL20.GL_LINK_STATUS) == 0) throw new IllegalStateException(GL20.glGetProgramInfoLog(created, 2000));
        GL20.glUseProgram(created);
        GL20.glUniform1i(GL20.glGetUniformLocation(created, "InSampler"), 0);
        first = GL20.glGetUniformLocation(created, "first");
        second = GL20.glGetUniformLocation(created, "second");
        third = GL20.glGetUniformLocation(created, "third");
        texture = GL11.glGenTextures();
        GL11.glBindTexture(GL11.GL_TEXTURE_2D, texture);
        GL11.glTexParameteri(GL11.GL_TEXTURE_2D, GL11.GL_TEXTURE_MIN_FILTER, GL11.GL_NEAREST);
        GL11.glTexParameteri(GL11.GL_TEXTURE_2D, GL11.GL_TEXTURE_MAG_FILTER, GL11.GL_NEAREST);
        GL11.glTexParameteri(GL11.GL_TEXTURE_2D, GL11.GL_TEXTURE_WRAP_S, 0x812F);
        GL11.glTexParameteri(GL11.GL_TEXTURE_2D, GL11.GL_TEXTURE_WRAP_T, 0x812F);
        program = created;
    }

    private IcecoreLegacyPost() {
    }
}
