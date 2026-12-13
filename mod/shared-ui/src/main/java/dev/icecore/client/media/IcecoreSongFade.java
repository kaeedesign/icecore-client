package dev.icecore.client.media;

/** Lets the now-playing card change softly when a song ends or another one starts. */
public final class IcecoreSongFade {
    private static final float MS = 700.0F;
    private static String title = "", artist = "", oldTitle = "", oldArtist = "";
    private static long changedAt, seenAt;
    private static long duration, position;
    private static float visible, played;

    /** Reads what is playing now; safe to call as often as needed. */
    public static synchronized void update() {
        long now = System.currentTimeMillis();
        float seconds = Math.min(0.1F, (now - seenAt) / 1000.0F);
        seenAt = now;
        boolean on = IcecoreMedia.connected() && !IcecoreMedia.track().isEmpty();
        visible = Math.max(0.0F, Math.min(1.0F, visible + (on ? seconds : -seconds) / 0.5F));
        // When the music is over the last song stays on the card until it has faded away.
        if (!on) return;
        String track = IcecoreMedia.track(), by = IcecoreMedia.artist();
        if (!track.equals(title) || !by.equals(artist)) {
            oldTitle = title;
            oldArtist = artist;
            title = track;
            artist = by;
            changedAt = visible > 0.05F ? now : 0L;
        }
        duration = IcecoreMedia.durationMs();
        position = IcecoreMedia.positionMs();
        float target = duration <= 0L ? 0.0F : Math.min(1.0F, position / (float) duration);
        played += (target - played) * (1.0F - (float) Math.exp(-seconds * 9.0F));
        if (Math.abs(target - played) < 0.003F) played = target;
    }

    public static float soft(float part) {
        part = Math.max(0.0F, Math.min(1.0F, part));
        return part * part * (3.0F - 2.0F * part);
    }

    /** From 0, the old song, to 1, the new one. */
    public static synchronized float part() {
        return soft((System.currentTimeMillis() - changedAt) / MS);
    }

    public static synchronized float visible() {
        return soft(visible);
    }

    /** True while something moves and the card has to be painted often. */
    public static synchronized boolean moving() {
        boolean on = IcecoreMedia.connected() && !IcecoreMedia.track().isEmpty();
        boolean changed = on && (!IcecoreMedia.track().equals(title) || !IcecoreMedia.artist().equals(artist));
        return changed || System.currentTimeMillis() - changedAt < MS + 100.0F || IcecoreMedia.artworkPart() < 1.0F || visible > 0.0F && visible < 1.0F
            || duration > 0L && Math.abs(played - Math.min(1.0F, position / (float) duration)) > 0.004F;
    }

    public static synchronized String title() { return title; }
    public static synchronized String artist() { return artist; }
    public static synchronized String oldTitle() { return oldTitle; }
    public static synchronized String oldArtist() { return oldArtist; }
    public static synchronized long durationMs() { return duration; }
    public static synchronized long positionMs() { return position; }
    public static synchronized float played() { return played; }

    private IcecoreSongFade() {
    }
}
