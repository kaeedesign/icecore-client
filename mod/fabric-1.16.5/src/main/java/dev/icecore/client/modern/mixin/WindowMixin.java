package dev.icecore.client.modern.mixin;

import com.mojang.blaze3d.platform.Monitor;
import com.mojang.blaze3d.platform.VideoMode;
import com.mojang.blaze3d.platform.Window;
import org.lwjgl.glfw.GLFW;
import org.spongepowered.asm.mixin.Final;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.Unique;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * Borderless fullscreen (like Lunar Client): fullscreen is a window without a frame that covers the screen, instead of
 * taking the screen over. Alt-Tab is instant, the mouse cursor behaves, and the launcher's clips (Desktop Duplication,
 * like OBS display capture) can record the game: Windows gives recorders nothing from a game that took the screen over.
 */
@Mixin(Window.class)
public abstract class WindowMixin {
    @Shadow @Final private long window;
    @Shadow private boolean fullscreen;
    @Shadow private int windowedX;
    @Shadow private int windowedY;
    @Shadow private int windowedWidth;
    @Shadow private int windowedHeight;
    @Shadow private int x;
    @Shadow private int y;
    @Shadow private int width;
    @Shadow private int height;

    @Unique private boolean icecore$borderless;

    @Inject(method = "setMode()V", at = @At("HEAD"), cancellable = true)
    private void icecore$setMode(CallbackInfo callback) {
        if (!fullscreen) {
            // Back to a normal window: the frame returns and vanilla puts the old size back.
            if (icecore$borderless) {
                icecore$borderless = false;
                GLFW.glfwSetWindowAttrib(window, GLFW.GLFW_DECORATED, GLFW.GLFW_TRUE);
            }
            return;
        }
        if (!System.getProperty("os.name", "").startsWith("Windows")) return;
        Monitor monitor = ((Window) (Object) this).findBestMonitor();
        if (monitor == null) return;
        boolean taken = GLFW.glfwGetWindowMonitor(window) != 0L;
        if (!icecore$borderless && !taken) {
            windowedX = x;
            windowedY = y;
            windowedWidth = width;
            windowedHeight = height;
        }
        VideoMode mode = monitor.getCurrentMode();
        x = monitor.getX();
        y = monitor.getY();
        width = mode.getWidth();
        height = mode.getHeight();
        icecore$borderless = true;
        GLFW.glfwSetWindowAttrib(window, GLFW.GLFW_DECORATED, GLFW.GLFW_FALSE);
        GLFW.glfwSetWindowMonitor(window, 0L, x, y, width, height, GLFW.GLFW_DONT_CARE);
        callback.cancel();
    }
}
