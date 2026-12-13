package dev.icecore.client.mods;

import java.util.Calendar;

/** The time of day the player sees. The server and the world keep their own time. */
public final class IcecoreTime {
    static final String[] TIMES = {"Sunrise", "Morning", "Noon", "Sunset", "Night", "Midnight", "Chosen hour", "Computer clock", "Moving"};
    private static final int[] TICKS = {23300, 1000, 6000, 12500, 15000, 18000};
    /** While the game itself counts its time, it must see the true one. */
    private static boolean counting;
    private static double moving = 6000.0;
    private static long movedAt;

    public static void counting(boolean on) {
        counting = on;
    }

    /** What is shown instead of this time. */
    public static long time(long real) {
        IcecoreMods.Mod mod = IcecoreMods.TIME;
        if (counting || !mod.enabled || !IcecoreHud.ready()) return real;
        String dimension = IcecoreHud.data().dimension;
        if (dimension.equals("minecraft:the_nether") || dimension.equals("minecraft:the_end")) return real;
        int moon = mod.get("moon").index();
        long day = moon == 0 ? Math.floorDiv(real, 24000L) : moon - 1;
        return Math.max(0L, day) * 24000L + ticks(mod);
    }

    private static int ticks(IcecoreMods.Mod mod) {
        int index = mod.get("time").index();
        if (index < TICKS.length) return TICKS[index];
        if (index == 6) return hour(mod.get("hour").decimal());
        if (index == 7) {
            Calendar now = Calendar.getInstance();
            return hour(now.get(Calendar.HOUR_OF_DAY) + now.get(Calendar.MINUTE) / 60.0F + now.get(Calendar.SECOND) / 3600.0F);
        }
        long now = System.nanoTime();
        // Twenty ticks a second is the game's own speed; a long pause does not make it jump.
        moving = (moving + Math.min(0.5, (now - movedAt) / 1.0E9) * 20.0 * mod.get("speed").decimal()) % 24000.0;
        movedAt = now;
        return (int) moving;
    }

    /** Minecraft's day starts at six in the morning. */
    private static int hour(float hour) {
        return Math.floorMod(Math.round((hour - 6.0F) * 1000.0F), 24000);
    }

    private IcecoreTime() {
    }
}
