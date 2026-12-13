package dev.icecore.client.mods;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * Writes the frame rate of this session to a small file the launcher reads after the game closes (its FPS history).
 * One sample per 10 seconds in a world: average and lowest FPS. Nothing leaves the computer.
 */
final class IcecoreFps {
    private static final String FILE = System.getProperty("icecore.fpsFile", "");
    private static final long STEP = 10000L;
    private static final int MAX_SAMPLES = 2160; // 6 hours

    private static final StringBuilder SAMPLES = new StringBuilder();
    private static int count;
    private static long startedAt;
    private static long stepStart;
    private static long sum;
    private static int frames;
    private static int lowest = Integer.MAX_VALUE;
    private static long lastWrite;

    private IcecoreFps() {
    }

    /** Once per client tick while in a world. */
    static void sample(int fps, long now) {
        if (FILE.isEmpty() || fps <= 0) return;
        if (startedAt == 0L) {
            startedAt = now;
            stepStart = now;
        }
        sum += fps;
        frames++;
        if (fps < lowest) lowest = fps;
        if (now - stepStart < STEP) return;
        if (count < MAX_SAMPLES) {
            if (count > 0) SAMPLES.append(',');
            SAMPLES.append('[').append((stepStart - startedAt) / 1000L).append(',').append(Math.round((double) sum / frames)).append(',').append(lowest).append(']');
            count++;
        }
        stepStart = now;
        sum = 0L;
        frames = 0;
        lowest = Integer.MAX_VALUE;
        if (now - lastWrite >= 30000L) {
            lastWrite = now;
            write();
        }
    }

    private static void write() {
        File target = new File(FILE);
        File part = new File(FILE + ".part");
        byte[] bytes = ("{\"samples\":[" + SAMPLES + "]}").getBytes(StandardCharsets.UTF_8);
        try (OutputStream output = new FileOutputStream(part)) {
            output.write(bytes);
        } catch (IOException ignored) {
            return;
        }
        if (!part.renameTo(target)) {
            target.delete();
            part.renameTo(target);
        }
    }
}
