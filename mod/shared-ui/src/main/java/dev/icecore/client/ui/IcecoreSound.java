package dev.icecore.client.ui;

import javax.sound.sampled.AudioFormat;
import javax.sound.sampled.AudioSystem;
import javax.sound.sampled.SourceDataLine;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.concurrent.ConcurrentHashMap;

/**
 * The menu's sounds, made from nothing the same way the launcher makes its own: soft synth plucks with a glassy bell on
 * top, through an echo and a gentle reverb. They follow the launcher's sound theme. Each sound is computed once, in the
 * background, and then only mixed and played.
 */
public final class IcecoreSound {
    private static final int RATE = 44100;
    private static final double DECAY = 2.4;
    /** E major pentatonic, so any two clicks in a row sound good together. */
    private static final double[] TAPS = {329.63, 369.99, 415.30, 493.88, 554.37};
    private static final String OPEN = "open", CLOSE = "close", UNFOLD = "unfold", FOLD = "fold", DONE = "done", TAP = "tap";

    private static final Map<String, short[]> READY = new ConcurrentHashMap<>();
    private static final Random RANDOM = new Random();
    private static final List<Voice> VOICES = new ArrayList<>();
    private static volatile boolean broken = Boolean.getBoolean("icecore.silent"), computing;
    private static boolean playing;
    private static long usedAt, otherAt;
    private static int lastTap = -1;

    private static final class Voice {
        final short[] sound;
        final float volume;
        int at;

        Voice(short[] sound, float volume) {
            this.sound = sound;
            this.volume = volume;
        }
    }

    /** The menu opened. */
    public static void opened() {
        play(OPEN);
    }

    public static void closed() {
        play(CLOSE);
    }

    /** Something unfolded inside the menu, or folded again. */
    static void unfold(boolean opening) {
        play(opening ? UNFOLD : FOLD);
    }

    /** Something was saved or put on. */
    static void done() {
        play(DONE);
    }

    /** An ordinary click. False when this PC cannot play it, so the game's own click is used instead. */
    public static boolean click() {
        if (broken) return false;
        // Whatever was clicked already made its own sound.
        if (System.currentTimeMillis() - otherAt < 60L) return true;
        int pick = RANDOM.nextInt(TAPS.length);
        if (pick == lastTap) pick = (pick + 1 + RANDOM.nextInt(TAPS.length - 1)) % TAPS.length;
        lastTap = pick;
        play(TAP + pick);
        return true;
    }

    private static void play(String name) {
        if (broken) return;
        if (!name.startsWith(TAP)) otherAt = System.currentTimeMillis();
        String theme = IcecoreLook.soundTheme();
        float volume = IcecoreLook.sound() / 100.0F;
        if (theme.equals("off") || volume <= 0.0F) return;
        short[] sound = READY.get(theme + name);
        if (sound == null) {
            compute(theme, name, volume);
            return;
        }
        synchronized (VOICES) {
            // Clicking very fast never piles up into noise.
            if (VOICES.size() > 11) VOICES.remove(0);
            VOICES.add(new Voice(sound, volume));
            usedAt = System.currentTimeMillis();
            if (playing) return;
            playing = true;
        }
        Thread thread = new Thread(IcecoreSound::run, "ICECORE menu sounds");
        thread.setDaemon(true);
        thread.setPriority(Thread.MAX_PRIORITY - 1);
        thread.start();
    }

    /** Makes the sounds of a theme, the wanted one first, and plays that one when it is done at once. */
    private static void compute(String theme, String wanted, float volume) {
        if (computing) return;
        computing = true;
        long asked = System.currentTimeMillis();
        Thread thread = new Thread(() -> {
            try {
                READY.put(theme + wanted, render(theme, wanted));
                if (System.currentTimeMillis() - asked < 400L) play(wanted);
                String[] names = {TAP + 0, TAP + 1, TAP + 2, TAP + 3, TAP + 4, UNFOLD, FOLD, DONE, CLOSE, OPEN};
                for (String name : names) if (!READY.containsKey(theme + name)) READY.put(theme + name, render(theme, name));
            } catch (Throwable error) {
                broken = true;
            } finally {
                computing = false;
            }
        }, "ICECORE menu sound maker");
        thread.setDaemon(true);
        thread.setPriority(Thread.MIN_PRIORITY);
        thread.start();
    }

    private static void run() {
        AudioFormat format = new AudioFormat(RATE, 16, 2, true, false);
        int frames = RATE / 100;
        byte[] bytes = new byte[frames * 4];
        float[] mix = new float[frames * 2];
        try (SourceDataLine line = AudioSystem.getSourceDataLine(format)) {
            line.open(format, frames * 4 * 4);
            line.start();
            while (true) {
                java.util.Arrays.fill(mix, 0.0F);
                synchronized (VOICES) {
                    if (VOICES.isEmpty() && System.currentTimeMillis() - usedAt > 20000L) {
                        playing = false;
                        break;
                    }
                    for (int index = VOICES.size() - 1; index >= 0; index--) {
                        Voice voice = VOICES.get(index);
                        int count = Math.min(mix.length, voice.sound.length - voice.at);
                        for (int sample = 0; sample < count; sample++) mix[sample] += voice.sound[voice.at + sample] * voice.volume;
                        voice.at += count;
                        if (voice.at >= voice.sound.length) VOICES.remove(index);
                    }
                }
                for (int sample = 0; sample < mix.length; sample++) {
                    int value = Math.round(Math.max(-32768.0F, Math.min(32767.0F, mix[sample])));
                    bytes[sample * 2] = (byte) value;
                    bytes[sample * 2 + 1] = (byte) (value >> 8);
                }
                line.write(bytes, 0, bytes.length);
            }
            line.drain();
        } catch (Throwable noSound) {
            broken = true;
            synchronized (VOICES) {
                playing = false;
                VOICES.clear();
            }
        }
    }

    // ---- The instrument. Everything below works on one channel of samples between -1 and 1. ----

    private final double[] dry, send;

    private IcecoreSound(double seconds) {
        dry = new double[(int) (seconds * RATE)];
        send = new double[dry.length];
    }

    private static short[] render(String theme, String name) {
        boolean lofi = theme.equals("lofi"), blocks = theme.equals("noteblock");
        IcecoreSound sound;
        if (name.startsWith(TAP)) {
            double note = TAPS[name.charAt(TAP.length()) - '0'];
            sound = new IcecoreSound(blocks || lofi ? 0.5 : 1.6);
            if (blocks) {
                sound.tone("triangle", note * 2, 0.0, 0.07, 0.002, 0.22, 0.0, 0.0);
                sound.tone("sine", note * 4, 0.0, 0.018, 0.002, 0.12, 0.0, 0.0);
            } else if (lofi) {
                sound.tone("sine", note, 0.0, 0.06, 0.006, 0.3, -8.0, 0.0);
                sound.tone("triangle", note * 1.5, 0.01, 0.02, 0.01, 0.25, 0.0, 0.0);
            } else {
                sound.pad(note, 0.0, 0.16, 0.028, 1700.0, 0.004, 0.12);
                sound.tone("triangle", note * 2, 0.0, 0.032, 0.003, 0.14, 0.0, 0.0);
                sound.tone("sine", note * 4, 0.004, 0.008, 0.002, 0.09, 0.0, 0.0);
            }
        } else if (name.equals(OPEN) || name.equals(CLOSE)) {
            // As the launcher's friends panel: two notes up when it opens, down when it closes.
            boolean opening = name.equals(OPEN);
            double first = opening ? 164.81 : 246.94, second = opening ? 246.94 : 164.81;
            sound = new IcecoreSound(2.4);
            if (blocks) {
                sound.tone("triangle", first * 4, 0.0, 0.06, 0.002, 0.25, 0.0, 0.0);
                sound.tone("triangle", second * 4, 0.09, 0.06, 0.002, 0.35, 0.0, 0.0);
            } else {
                sound.pad(first, 0.0, 0.55, 0.055, 1500.0, 0.02, 0.35);
                sound.pad(second, 0.08, 0.8, 0.055, 1900.0, 0.02, 0.45);
                sound.pad(second * 1.5, 0.08, 0.7, 0.025, 2200.0, 0.02, 0.45);
                sound.tone("sine", second * 4, 0.1, 0.022, 0.01, 0.7, 0.0, 0.0);
            }
        } else if (name.equals(UNFOLD) || name.equals(FOLD)) {
            // As the launcher's "Add player": a dreamy Emaj7 that climbs, and two notes back down.
            boolean opening = name.equals(UNFOLD);
            double[] notes = opening ? new double[] {329.63, 415.30, 493.88, 622.25} : new double[] {493.88, 329.63};
            sound = new IcecoreSound(2.6);
            for (int index = 0; index < notes.length; index++) {
                double at = index * 0.07;
                boolean last = index == notes.length - 1;
                if (!blocks) sound.pad(notes[index], at, last ? 0.9 : 0.35, 0.03, 1300.0, 0.01, 0.5);
                sound.tone("triangle", notes[index] * 2, at, 0.045, blocks ? 0.002 : 0.006, blocks ? 0.25 : last ? 1.1 : 0.45, 0.0, 0.0);
                if (!blocks) sound.tone("sine", notes[index] * 2, at, 0.03, 0.006, last ? 1.2 : 0.5, 6.0, 0.0);
            }
            if (opening && !blocks) sound.tone("sine", 2489.02, 0.3, 0.012, 0.05, 1.2, 0.0, 0.0);
        } else {
            // As the launcher's island: a soft "bloop" sliding up with a sparkle on top.
            sound = new IcecoreSound(1.2);
            if (blocks) {
                sound.tone("triangle", 659.25, 0.0, 0.07, 0.002, 0.25, 0.0, 0.0);
                sound.tone("triangle", 987.77, 0.09, 0.06, 0.002, 0.3, 0.0, 0.0);
            } else if (lofi) {
                sound.tone("sine", 261.63, 0.0, 0.08, 0.02, 0.45, 0.0, 392.0);
                sound.tone("sine", 783.99, 0.1, 0.025, 0.02, 0.5, 0.0, 0.0);
            } else {
                sound.tone("sine", 329.63, 0.0, 0.09, 0.01, 0.35, 0.0, 659.25);
                sound.tone("triangle", 1975.53, 0.12, 0.04, 0.012, 0.7, 0.0, 0.0);
            }
        }
        return sound.finish(lofi ? 1700.0 : 6500.0);
    }

    /** A value going from one to another the way loudness is heard. */
    private static double ramp(double from, double to, double part) {
        return from * Math.pow(to / from, Math.max(0.0, Math.min(1.0, part)));
    }

    /** One wave at a place in its turn (0 to 1), rounded at the corners so high notes do not ring. */
    private static double wave(String type, double phase, double step) {
        switch (type) {
            case "triangle": return 1.0 - 4.0 * Math.abs(((phase + 0.25) % 1.0) - 0.5);
            case "saw": return 2.0 * phase - 1.0 - corner(phase, step);
            case "square": return (phase < 0.5 ? 1.0 : -1.0) + corner(phase, step) - corner((phase + 0.5) % 1.0, step);
            default: return Math.sin(phase * 2.0 * Math.PI);
        }
    }

    private static double corner(double phase, double step) {
        if (phase < step) {
            double part = phase / step;
            return part + part - part * part - 1.0;
        }
        if (phase > 1.0 - step) {
            double part = (phase - 1.0) / step;
            return part * part + part + part + 1.0;
        }
        return 0.0;
    }

    /** One soft note: a quick fade in and a long fade out. */
    private void tone(String type, double frequency, double at, double volume, double attack, double decay, double detune, double glide) {
        int start = (int) (at * RATE), count = (int) ((attack + decay) * RATE);
        double phase = 0.0, tuned = Math.pow(2.0, detune / 1200.0);
        for (int index = 0; index < count && start + index < dry.length; index++) {
            double time = index / (double) RATE;
            double pitch = (glide > 0.0 ? ramp(frequency, glide, time / (attack + decay * 0.4)) : frequency) * tuned;
            double loud = time < attack ? ramp(0.0001, volume, time / attack) : ramp(volume, 0.0001, (time - attack) / decay);
            dry[start + index] += wave(type, phase, pitch / RATE) * loud;
            phase = (phase + pitch / RATE) % 1.0;
        }
    }

    /** The launcher's dark synth voice: two beating saws, a square and a sine below, through a filter that opens and shuts. */
    private void pad(double frequency, double at, double length, double volume, double open, double attack, double echoed) {
        int start = (int) (at * RATE), count = (int) (length * RATE);
        String[] types = {"saw", "saw", "square", "sine"};
        double[] steps = {frequency * Math.pow(2.0, -9.0 / 1200.0) / RATE, frequency * Math.pow(2.0, 9.0 / 1200.0) / RATE, frequency * 0.5 / RATE, frequency * 0.5 / RATE};
        double[] levels = {0.3, 0.3, 0.14, 0.8}, phases = new double[4];
        double opening = Math.max(0.12, attack * 3.0);
        Filter filter = new Filter();
        for (int index = 0; index < count && start + index < dry.length; index++) {
            double time = index / (double) RATE;
            if (index % 32 == 0) {
                double cut = time < opening ? ramp(160.0, open, time / opening) : ramp(open, 140.0, (time - opening) / Math.max(0.01, length - opening));
                filter.lowpass(Math.max(40.0, cut + Math.sin(time * 3.2 * 2.0 * Math.PI) * open * 0.12), 5.0);
            }
            double value = 0.0;
            for (int voice = 0; voice < 4; voice++) {
                value += wave(types[voice], phases[voice], steps[voice]) * levels[voice];
                phases[voice] = (phases[voice] + steps[voice]) % 1.0;
            }
            double loud;
            if (time < attack) loud = ramp(0.0001, volume, time / attack);
            else if (attack + 0.25 < length) loud = time < attack + 0.25 ? ramp(volume, volume * 0.6, (time - attack) / 0.25) : ramp(volume * 0.6, 0.0001, (time - attack - 0.25) / (length - attack - 0.25));
            else loud = ramp(volume, 0.0001, (time - attack) / Math.max(0.01, length - attack));
            value = filter.next(value) * loud;
            dry[start + index] += value;
            send[start + index] += value * echoed;
        }
    }

    private static final class Filter {
        private double b0, b1, a1, a2, x1, x2, y1, y2;

        /** The same filter the launcher's page uses; resonance in decibels. */
        void lowpass(double cut, double resonance) {
            double turn = 2.0 * Math.PI * Math.min(cut, RATE * 0.45) / RATE, width = Math.sin(turn) / (2.0 * Math.pow(10.0, resonance / 20.0)), cos = Math.cos(turn), whole = 1.0 + width;
            b1 = (1.0 - cos) / whole;
            b0 = b1 / 2.0;
            a1 = -2.0 * cos / whole;
            a2 = (1.0 - width) / whole;
        }

        double next(double x) {
            double y = b0 * x + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2;
            x2 = x1;
            x1 = x;
            y2 = y1;
            y1 = y;
            return y;
        }
    }

    /** Adds the echo and the reverb and makes 16-bit stereo of it. */
    private short[] finish(double shine) {
        // A dark echo: each repeat a little quieter and duller.
        int delay = (int) (0.34 * RATE);
        double[] loop = new double[dry.length];
        Filter dull = new Filter();
        dull.lowpass(1100.0, 1.0);
        for (int index = 0; index < dry.length; index++) {
            double back = index < delay ? 0.0 : dull.next(loop[index - delay]);
            loop[index] = send[index] + back * 0.42;
            dry[index] += back * 0.55;
        }
        Filter soft = new Filter();
        soft.lowpass(shine, 1.0);
        for (int index = 0; index < dry.length; index++) dry[index] = soft.next(dry[index]);

        // The reverb: a tail of fading noise, another one for each ear.
        int tail = (int) (DECAY * RATE), length = dry.length + tail, size = Integer.highestOneBit(length - 1) * 2;
        Random noise = new Random(7L);
        double[][] ears = new double[2][tail];
        double power = 0.0;
        for (double[] ear : ears) for (int index = 0; index < tail; index++) {
            ear[index] = (noise.nextDouble() * 2.0 - 1.0) * Math.pow(1.0 - index / (double) tail, 3.2);
            power += ear[index] * ear[index];
        }
        // Browsers bring every reverb to the same loudness like this.
        double even = 0.00125 / Math.sqrt(power / (2.0 * tail));
        // Both ears at once: one is the real part and the other the imaginary part.
        double[] real = new double[size], imaginary = new double[size], roomReal = new double[size], roomImaginary = new double[size];
        System.arraycopy(dry, 0, real, 0, dry.length);
        System.arraycopy(ears[0], 0, roomReal, 0, tail);
        System.arraycopy(ears[1], 0, roomImaginary, 0, tail);
        transform(real, imaginary, false);
        transform(roomReal, roomImaginary, false);
        for (int index = 0; index < size; index++) {
            double r = real[index] * roomReal[index] - imaginary[index] * roomImaginary[index];
            imaginary[index] = real[index] * roomImaginary[index] + imaginary[index] * roomReal[index];
            real[index] = r;
        }
        transform(real, imaginary, true);

        double[][] wet = {real, imaginary};
        int last = 0;
        short[] result = new short[length * 2];
        for (int index = 0; index < length; index++) for (int ear = 0; ear < 2; ear++) {
            double value = ((index < dry.length ? dry[index] * 0.75 : 0.0) + wet[ear][index] * even * 0.5) * 0.55;
            int sample = (int) Math.round(Math.max(-1.0, Math.min(1.0, value)) * 32767.0);
            result[index * 2 + ear] = (short) sample;
            if (Math.abs(sample) > 3) last = index;
        }
        return java.util.Arrays.copyOf(result, Math.min(result.length, (last + 1) * 2));
    }

    /** The fast Fourier transform, in place; the length is a power of two. */
    private static void transform(double[] real, double[] imaginary, boolean back) {
        int size = real.length;
        for (int index = 1, other = 0; index < size; index++) {
            int bit = size >> 1;
            for (; (other & bit) != 0; bit >>= 1) other ^= bit;
            other ^= bit;
            if (index < other) {
                double swap = real[index];
                real[index] = real[other];
                real[other] = swap;
                swap = imaginary[index];
                imaginary[index] = imaginary[other];
                imaginary[other] = swap;
            }
        }
        for (int length = 2; length <= size; length <<= 1) {
            int half = length / 2;
            double angle = (back ? 2.0 : -2.0) * Math.PI / length;
            double[] cos = new double[half], sin = new double[half];
            for (int index = 0; index < half; index++) {
                cos[index] = Math.cos(angle * index);
                sin[index] = Math.sin(angle * index);
            }
            for (int start = 0; start < size; start += length) for (int index = 0; index < half; index++) {
                int low = start + index, high = low + half;
                double r = real[high] * cos[index] - imaginary[high] * sin[index], i = real[high] * sin[index] + imaginary[high] * cos[index];
                real[high] = real[low] - r;
                imaginary[high] = imaginary[low] - i;
                real[low] += r;
                imaginary[low] += i;
            }
        }
        if (back) for (int index = 0; index < size; index++) {
            real[index] /= size;
            imaginary[index] /= size;
        }
    }
}
