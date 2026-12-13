package dev.icecore.client.ui;

/** Follows the row a list was scrolled to, a little later every frame. */
public final class IcecoreScroll {
    private float value;
    private long at;

    /** Where the list is right now, in rows. */
    public float follow(int target) {
        long now = System.nanoTime();
        float seconds = Math.min(0.1F, (now - at) / 1.0E9F);
        at = now;
        value += (target - value) * (1.0F - (float) Math.exp(-seconds * 11.0F));
        if (Math.abs(target - value) < 0.002F) value = target;
        return value;
    }

    public void jump(int target) {
        value = target;
        at = System.nanoTime();
    }
}
