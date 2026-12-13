package dev.icecore.client.media;

import java.util.ArrayList;
import java.util.List;

/** Lyric lines that stay in the world where they appeared. Only one line is visible at a time and each gets a new place. */
public final class IcecoreLyricsTrail {
    public static final int SLOTS = 2;
    private static final long FADE_MS = 220L;
    private static final int REMEMBERED = 4;
    private static final float[] ANGLES = {0.0F, -24.0F, 24.0F, -12.0F, 12.0F, -34.0F, 34.0F};
    private static final double[] HEIGHTS = {0.0, 0.65, -0.5};

    public static final class Note {
        public final String text;
        public final int id;
        public final int slot;
        /** When it starts to show: after the line before it is gone. */
        public final long bornAt;
        public double x, y, z;
        /** 0 while this line is being sung. */
        public volatile long leftAt;

        private Note(String text, int id, long bornAt) {
            this.text = text;
            this.id = id;
            this.bornAt = bornAt;
            slot = id % SLOTS;
        }

        public float alpha(long now) {
            if (now < bornAt) return 0.0F;
            return leftAt == 0L ? Math.min(1.0F, (now - bornAt) / (float) FADE_MS) : Math.max(0.0F, 1.0F - (now - leftAt) / (float) FADE_MS);
        }
    }

    private static final List<Note> NOTES = new ArrayList<Note>();
    private static final double[][] PLACES = new double[REMEMBERED][];
    private static String track = "";
    private static int lastIndex = -1;
    private static int count;
    private static double lastX, lastY, lastZ, speedX, speedZ;
    private static long lastFrame;

    /** Call once per frame with the player's eyes in world coordinates. */
    public static List<Note> update(double x, double y, double z, float yaw) {
        long now = System.currentTimeMillis();
        double jump = Math.abs(x - lastX) + Math.abs(y - lastY) + Math.abs(z - lastZ);
        boolean first = now - lastFrame > 2000L;
        // Another song, another world, a teleport or a long break starts again.
        if (first || jump > 24.0 || !track.equals(IcecoreMedia.track())) {
            NOTES.clear();
            lastIndex = -1;
            speedX = speedZ = 0.0;
            track = IcecoreMedia.track();
        } else if (now > lastFrame) {
            double seconds = (now - lastFrame) / 1000.0;
            double share = Math.min(1.0, seconds * 6.0);
            speedX += ((x - lastX) / seconds - speedX) * share;
            speedZ += ((z - lastZ) / seconds - speedZ) * share;
        }
        if (now != lastFrame) {
            lastX = x;
            lastY = y;
            lastZ = z;
            lastFrame = now;
        }

        long time = IcecoreMedia.positionMs() + IcecoreLyricsStyle.offsetMs;
        int index = IcecoreMedia.lineIndex(time);
        if (index != lastIndex) {
            lastIndex = index;
            long free = now;
            for (int i = NOTES.size() - 1; i >= 0; i--) {
                Note note = NOTES.get(i);
                if (note.bornAt > now) {
                    // Never came up, so it has nothing to fade.
                    NOTES.remove(i);
                    continue;
                }
                if (note.leftAt == 0L) note.leftAt = now;
                free = Math.max(free, note.leftAt + FADE_MS);
            }
            String text = index >= 0 && index < IcecoreMedia.lines().size() ? IcecoreMedia.lines().get(index).text.trim() : "";
            if (!text.isEmpty()) add(text, free, x, y, z, yaw);
        }
        for (int i = NOTES.size() - 1; i >= 0; i--) if (NOTES.get(i).leftAt != 0L && NOTES.get(i).alpha(now) <= 0.0F) NOTES.remove(i);
        while (NOTES.size() > SLOTS) NOTES.remove(0);
        return NOTES;
    }

    private static void add(String text, long bornAt, double x, double y, double z, float yaw) {
        Note note = new Note(text, count++, bornAt);
        // A running player gets more time to read the line.
        double forward = Math.max(0.0, -Math.sin(Math.toRadians(yaw)) * speedX + Math.cos(Math.toRadians(yaw)) * speedZ);
        double distance = IcecoreLyricsStyle.distance + Math.min(10.0, forward * 1.1);
        double best = Double.NEGATIVE_INFINITY;
        // Of all places in view, the one furthest from where the last lines were.
        for (int option = 0; option < ANGLES.length * HEIGHTS.length; option++) {
            float turn = ANGLES[(option + note.id) % ANGLES.length];
            double angle = Math.toRadians(yaw + turn);
            double placeX = x - Math.sin(angle) * distance;
            double placeZ = z + Math.cos(angle) * distance;
            double placeY = y + IcecoreLyricsStyle.height + HEIGHTS[option / ANGLES.length];
            double nearest = 9.0;
            for (double[] place : PLACES) {
                if (place == null) continue;
                double dx = placeX - place[0], dy = (placeY - place[1]) * 2.0, dz = placeZ - place[2];
                // Beyond three blocks every place is good enough, so lines stay near the middle of the view.
                nearest = Math.min(nearest, dx * dx + dy * dy + dz * dz);
            }
            double score = nearest - Math.abs(turn) * 0.01;
            if (score <= best) continue;
            best = score;
            note.x = placeX;
            note.y = placeY;
            note.z = placeZ;
        }
        PLACES[note.id % REMEMBERED] = new double[] {note.x, note.y, note.z};
        NOTES.add(note);
    }

    private IcecoreLyricsTrail() {
    }
}
