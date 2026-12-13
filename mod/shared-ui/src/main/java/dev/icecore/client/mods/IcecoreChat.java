package dev.icecore.client.mods;

/** Smooth Chat: how far below its place the chat is drawn right now. */
public final class IcecoreChat {
    private static long at;
    private static float from;

    /** A new message arrived. */
    public static void added() {
        if (!IcecoreMods.CHAT.active()) return;
        float distance = IcecoreMods.CHAT.get("distance").decimal();
        // Many messages at once continue the movement instead of jumping.
        from = Math.min(offset() + distance, distance * 3.0F);
        at = System.nanoTime();
    }

    public static float offset() {
        if (at == 0L || !IcecoreMods.CHAT.active()) return 0.0F;
        float time = (System.nanoTime() - at) / 1.0E6F / Math.max(1.0F, IcecoreMods.CHAT.get("speed").decimal());
        if (time >= 1.0F) {
            at = 0L;
            return 0.0F;
        }
        return from * (1.0F - ease(time, IcecoreMods.CHAT.get("curve").index()));
    }

    private static float ease(float time, int curve) {
        float left = 1.0F - time;
        switch (curve) {
            case 0: return 1.0F - left * left * left;
            case 1: return time < 0.5F ? 4.0F * time * time * time : 1.0F - 4.0F * left * left * left;
            case 2: return time;
            default: return 1.0F - left * left * left * 2.7F + left * left * 1.7F;
        }
    }

    private IcecoreChat() {
    }
}
