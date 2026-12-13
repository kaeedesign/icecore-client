package dev.icecore.client.ui;

/** Turns skin models gently while the mouse is over them, and back again afterwards, without jumps. */
public final class IcecoreSpin {
    private static final float SPEED = 55.0F;
    private float[] angles = new float[0];
    private float[] speeds = new float[0];
    private long last;

    /** Call once per frame with 0 to 1 for every model: how much the mouse is over it. */
    public void update(float[] hover) {
        long now = System.nanoTime();
        float seconds = last == 0L ? 0.0F : Math.min(0.05F, (now - last) / 1.0E9F);
        last = now;
        if (angles.length != hover.length) {
            angles = new float[hover.length];
            speeds = new float[hover.length];
        }
        float share = 1.0F - (float) Math.exp(-seconds * 5.0F);
        for (int index = 0; index < hover.length; index++) {
            boolean over = hover[index] > 0.5F;
            float back = angles[index] > 180.0F ? 360.0F - angles[index] : -angles[index];
            // Away from the mouse it returns the short way, slower the closer it gets.
            float wanted = over ? SPEED : Math.max(-160.0F, Math.min(160.0F, back * 2.5F));
            speeds[index] += (wanted - speeds[index]) * share;
            angles[index] = (angles[index] + speeds[index] * seconds + 360.0F) % 360.0F;
        }
    }

    public float angle(int index) {
        return index < angles.length ? angles[index] : 0.0F;
    }
}
