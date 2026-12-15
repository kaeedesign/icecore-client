package dev.icecore.client.mods;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import java.util.Locale;

/** Runs the built-in mods: collects values once per tick and draws them with the game's own fast text and rectangles. */
public final class IcecoreHud {
    /** What the mods need from each Minecraft version. */
    public interface Game {
        boolean keyDown(String name);
        String keyLabel(String name);
        /** Puts current values into {@link Data}; only called in a world. */
        void fill(Data data);
        void sprint(boolean down);
        void sneak(boolean down);
        void smoothMouse(boolean on);
        /** One of the sound names in {@link IcecoreMods}. */
        default void sound(String name) {}
        default void pause() {}
        /** True when something was swapped. */
        default boolean elytraSwap() { return false; }
        default void fightCam(boolean on) {}
        /** Where the player looks right now, between two ticks. */
        default float yaw() { return DATA.yaw; }
        default boolean firstPerson() { return true; }
        default double guiScale() { return 1.0; }
        /** Opens the ICECORE menu. */
        default void openMenu() {}
        /** Opens a screen that shows {@link IcecoreWorldMap}. */
        default void openMap() {}
        /** Null while the chunk is not loaded. */
        default IcecoreMap.Blocks mapChunk(int x, int z) { return null; }
        /** The picture of a texture such as minecraft:block/stone; null or an error when there is none. */
        default java.io.InputStream mapTexture(String name) throws Exception { return null; }
        default void mapScene(IcecoreMap.Scene scene) {}
        default void closeMenu() {}
        default String clipboard() { return ""; }
        default void clipboard(String text) {}
    }

    /** Draws in GUI pixels. Coordinates between begin and end are relative to the mod's corner. */
    public interface Canvas {
        void begin(float x, float y, float scale);
        void end();
        void rect(int left, int top, int right, int bottom, int color);
        void text(String text, int x, int y, int color, boolean shadow);
        int textWidth(String text);
        /** Armour pieces 0 (helmet) to 3 (boots), then 4 for the held item, 5 the worn elytra, 6 a shield. */
        void item(int slot, int x, int y);
        /** The face of a player on this server; false when it is not known. */
        default boolean head(String player, int x, int y, int size) { return false; }
        default void picture(IcecoreMap.Picture picture, float x, float y, float width, float height, float alpha) {}
    }

    public static final class Data {
        public int fps, ping = -1, potions;
        public double x, y, z;
        public float yaw;
        public String server = "";
        /** What waypoints belong to. */
        public String world = "", dimension = "";
        public boolean forward, left, back, right, jump, attack, use, inScreen;
        public int hurtTime;
        public float pitch, health = 20.0F, food = 20.0F, saturation = 5.0F, strength = 1.0F;
        public double motionY;
        public boolean onGround, weapon, axe, elytra, gliding;
        public int pearls = -1, windCharges = -1, apples, elytraDurability;
        /** The living being under the crosshair; the name only for players. */
        public boolean aimLiving, aimBlocking;
        public String aimName = "";
        public final boolean[] item = new boolean[5];
        public final int[] durability = new int[5];
        public final int[] maxDurability = new int[5];
        public final int[] count = new int[5];
        public final List<String> effectNames = new ArrayList<String>();
        public final List<Integer> effectTicks = new ArrayList<Integer>();
        public final List<Integer> effectColors = new ArrayList<Integer>();

        public void clearEffects() {
            effectNames.clear();
            effectTicks.clear();
            effectColors.clear();
        }
    }

    private static final int BACKGROUND = 0x6F000000;
    private static final Data DATA = new Data();
    private static Game game;
    private static boolean ready;
    private static long joinedAt;
    private static double lastX, lastZ, speed;
    private static final long[][] CLICKS = new long[2][32];
    private static final int[] CLICK_INDEX = new int[2];
    private static int leftCps, rightCps;
    private static double reach = -1.0;
    private static int combo, bestCombo, hits, swings, lastHurt;
    private static long lastHit, lastSwing;
    private static boolean sprintOn, sneakOn, sprintKey, sneakKey, zooming, zoomSmooth, sprintHeld, sneakHeld;

    public static void install(Game value) {
        game = value;
    }

    public static String keyLabel(String name) {
        if (name.startsWith("MOUSE")) return name.equals("MOUSE2") ? "Right mouse" : name.equals("MOUSE3") ? "Middle mouse" : "Mouse " + name.substring(5);
        return game == null ? name : game.keyLabel(name);
    }

    static boolean ready() {
        return ready;
    }

    static long lastHit() {
        return lastHit;
    }

    static long lastSwing() {
        return lastSwing;
    }

    /** 1 is the left button, 2 the right one. Also works in menus. */
    static java.io.InputStream mapTexture(String name) throws Exception {
        return game == null ? null : game.mapTexture(name);
    }

    /** True while this key (by its name, like "TAB") is held. */
    public static boolean keyDown(String name) {
        return game != null && game.keyDown(name);
    }

    public static boolean mouseDown(int button) {
        return game != null && game.keyDown("MOUSE" + button);
    }

    static String clipboard() {
        return game == null ? "" : game.clipboard();
    }

    static void clipboard(String text) {
        if (game != null) game.clipboard(text);
    }

    static Data data() {
        return DATA;
    }

    /** Call for every press of the attack or use key while playing. */
    public static void clicked(boolean attack) {
        int button = attack ? 0 : 1;
        long now = System.currentTimeMillis();
        CLICKS[button][CLICK_INDEX[button]] = now;
        CLICK_INDEX[button] = (CLICK_INDEX[button] + 1) % CLICKS[button].length;
        if (!attack) return;
        if (now - lastSwing > IcecoreMods.FIGHT.get("reset").decimal() * 1000.0F) hits = swings = bestCombo = 0;
        lastSwing = now;
        swings++;
    }

    /** Call when the player attacks a living being that can be hurt at that moment. */
    public static void hit(double distance) {
        long now = System.currentTimeMillis();
        reach = distance;
        lastHit = now;
        hits++;
        combo++;
        bestCombo = Math.max(bestCombo, combo);
        if (DATA.aimBlocking && DATA.axe && !DATA.aimName.isEmpty()) {
            shieldHitAt = now;
            shieldName = DATA.aimName;
        }
        IcecoreMods.Mod range = IcecoreMods.RANGE_PING;
        if (range.enabled && distance >= range.get("from").decimal() && distance <= range.get("to").decimal() + 0.005) game.sound(range.get("tone").value());
    }

    private static long shieldHitAt, shieldBrokenAt, toastAt, flashAt, tickNanos, jumpAt, hurtAt, rateAt, appleAt;
    private static String shieldName = "", toast = "", rating = "";
    private static int toastColor, rateMs, rateColor;
    private static boolean hurtPending, wasGround, appleLow, swapOn = true, camOn = true, camActive;
    private static float lastStrength = 1.0F, zoomNow = 1.0F, camDistance = 1.0F;
    private static long zoomNanos;
    private static final boolean[] PRESSED = new boolean[6];

    /** What a key setting without a key holds; no key has this name. */
    public static final String NO_KEY = "NONE";

    public static void toast(String text, int color) {
        toast = text;
        toastColor = color;
        toastAt = System.currentTimeMillis();
    }

    /** True once when the key of this mod goes down. */
    private static boolean pressed(int index, IcecoreMods.Mod mod) {
        boolean down = !DATA.inScreen && mod.active() && game.keyDown(mod.get("key").value());
        boolean first = down && !PRESSED[index];
        PRESSED[index] = down;
        return first;
    }

    private static void combat(long now) {
        if (pressed(0, IcecoreMods.ELYTRA_SWAP) && game.elytraSwap() && IcecoreMods.ELYTRA_SWAP.on("sound")) game.sound("Click");
        if (pressed(1, IcecoreMods.SWAP)) {
            swapOn = !swapOn;
            toast("Swap Helper: " + (swapOn ? "ON" : "OFF"), swapOn ? 0xFF7CFC6B : 0xFFEF5B72);
            if (IcecoreMods.SWAP.on("sound")) game.sound(swapOn ? "Pling" : "Click");
        }
        if (pressed(2, IcecoreMods.HITBOXES) && !DATA.aimName.isEmpty()) {
            boolean friend = IcecoreMods.HITBOXES.get("friends").flip(DATA.aimName);
            toast(DATA.aimName + (friend ? " is a friend now" : " is no longer a friend"), friend ? 0xFF7CFC6B : 0xFFEF5B72);
            IcecoreMods.save();
        }
        if (pressed(3, IcecoreMods.FIGHT_CAM)) {
            camOn = !camOn;
            toast("Fight Cam: " + (camOn ? "ON" : "OFF"), camOn ? 0xFF7CFC6B : 0xFFEF5B72);
        }
        if (pressed(4, IcecoreMods.PAUSE)) game.pause();
        if (pressed(5, IcecoreMods.WAYPOINTS)) {
            IcecoreWaypoints.Waypoint point = null;
            if (IcecoreMods.WAYPOINTS.on("form") && IcecoreWaypoints.inWorld()) IcecoreWaypointsPage.form(game);
            else point = IcecoreWaypoints.add(null);
            if (point != null) toast(point.name + " added", 0xFF8BE4FF);
        }
        IcecoreWaypoints.tick();

        if (DATA.weapon && DATA.strength >= 1.0F && lastStrength < 1.0F) flashAt = now;
        tickNanos = System.nanoTime();

        if (shieldHitAt != 0L && now - shieldHitAt > 600L) shieldHitAt = 0L;
        if (shieldHitAt != 0L && !DATA.aimBlocking && DATA.aimName.equals(shieldName)) {
            shieldHitAt = 0L;
            IcecoreMods.Mod shield = IcecoreMods.SHIELD;
            if (shield.active()) {
                shieldBrokenAt = now;
                if (shield.on("text")) toast("Shield broken!", shield.get("color").color());
                if (shield.on("sound")) game.sound(shield.get("tone").value());
            }
        }

        boolean fighting = now - Math.max(lastHit, lastSwing) < 10000L;
        if (DATA.hurtTime > lastHurt && fighting) {
            hurtAt = now;
            hurtPending = DATA.onGround || wasGround;
            if (now - jumpAt <= 200L) rate(jumpAt - now, now);
        }
        if (wasGround && !DATA.onGround && DATA.jump && DATA.motionY > 0.0) {
            jumpAt = now;
            if (hurtPending && now - hurtAt < 500L) rate(now - hurtAt, now);
        }
        wasGround = DATA.onGround;
        if (hurtPending && now - hurtAt >= 500L) {
            hurtPending = false;
            if (IcecoreMods.JUMP_RESET.on("miss")) {
                rating = "Miss";
                rateColor = 0xFFEF5B72;
                rateMs = 500;
                rateAt = now;
            }
        }

        boolean low = appleNeeded();
        if (low && !appleLow && now - appleAt > 5000L) {
            appleAt = now;
            if (IcecoreMods.GAPPLE.enabled && IcecoreMods.GAPPLE.on("sound")) game.sound("Bell");
        }
        appleLow = low;

        boolean cam = IcecoreMods.FIGHT_CAM.active() && camOn && Math.max(lastHit, fighting ? hurtAt : 0L) > now - (long) (IcecoreMods.FIGHT_CAM.get("time").decimal() * 1000.0F);
        if (cam != camActive) {
            camActive = cam;
            game.fightCam(cam);
        }
        if (cam) {
            camDistance += (IcecoreMods.FIGHT_CAM.get("distance").decimal() - camDistance) * 0.25F;
        } else {
            camDistance = 1.0F;
        }
    }

    private static void rate(long ms, long now) {
        hurtPending = false;
        long off = Math.abs(ms);
        rateMs = (int) ms;
        rateAt = now;
        rating = off <= 60L ? "Perfect" : off <= 110L ? "Great" : off <= 170L ? "Good" : ms < 0L ? "Early" : "Late";
        rateColor = off <= 60L ? 0xFF7CFC6B : off <= 110L ? 0xFF8BE4FF : off <= 170L ? 0xFFFFD34D : 0xFFFF9D3F;
        if (IcecoreMods.JUMP_RESET.enabled && IcecoreMods.JUMP_RESET.on("sound")) game.sound(off <= 60L ? "Pling" : off <= 170L ? "Bell" : "Click");
    }

    private static boolean appleNeeded() {
        IcecoreMods.Mod mod = IcecoreMods.GAPPLE;
        int mode = mod.get("mode").index();
        if (mod.on("need") && DATA.apples == 0 || DATA.health <= 0.0F) return false;
        return mode != 1 && DATA.health < mod.get("health").decimal() || mode != 0 && DATA.saturation < mod.get("food").decimal();
    }

    /** True while the Swap Helper may act. */
    public static boolean swapping() {
        return IcecoreMods.SWAP.active() && swapOn;
    }

    /** How far behind the player the camera is. Never further than the game allows, so nothing extra can be seen. */
    public static float cameraDistance(float usual) {
        return camActive ? Math.min(usual, camDistance) : usual;
    }

    /** Ticks a shield must be held before it is shown, or 0. */
    public static int shieldDelay() {
        if (!IcecoreMods.SHIELD_DELAY.active()) return 0;
        return 5 + (IcecoreMods.SHIELD_DELAY.on("ping") && DATA.ping > 0 ? Math.min(6, DATA.ping / 50) : 0);
    }

    /** What the width of the picture is multiplied by; 1 when it is not changed. */
    public static float stretch(float screenRatio) {
        if (!IcecoreMods.RATIO.active()) return 1.0F;
        String[] parts = IcecoreMods.RATIO.get("ratio").value().split(":");
        return screenRatio * Float.parseFloat(parts[1]) / Float.parseFloat(parts[0]);
    }

    /** "8", "2m", "1h" or the infinity sign, as drawn on the game's effect icons. */
    public static String shortTime(int ticks) {
        int seconds = ticks / 20;
        return ticks < 0 ? "∞" : seconds < 60 ? Integer.toString(seconds) : seconds < 3600 ? seconds / 60 + "m" : seconds / 3600 + "h";
    }

    public static boolean hideEffects() {
        return IcecoreMods.EFFECTS.enabled && IcecoreMods.EFFECTS.on("hide");
    }

    public static boolean effectIcons() {
        return IcecoreMods.EFFECTS.enabled && !hideEffects() && (IcecoreMods.EFFECTS.on("icons") || IcecoreMods.EFFECTS.on("level"));
    }

    /** Draws over one effect icon of the game; x and y are its 24 pixel frame. */
    public static void effectIcon(Canvas canvas, int x, int y, int ticks, int amplifier) {
        canvas.begin(x, y, 1.0F);
        if (IcecoreMods.EFFECTS.on("icons")) {
            String text = shortTime(ticks);
            canvas.text(text, 12 - canvas.textWidth(text) / 2, 15, ticks >= 0 && ticks < 200 ? 0xFFFF7777 : 0xFFFFFFFF, true);
        }
        if (IcecoreMods.EFFECTS.on("level") && amplifier > 0) {
            String text = Integer.toString(amplifier + 1);
            canvas.text(text, 22 - canvas.textWidth(text), 2, 0xFFFFFFFF, true);
        }
        canvas.end();
    }

    private static void overlay(Canvas canvas, int width, int height) {
        long now = System.currentTimeMillis();
        int below = 10;
        boolean first = game.firstPerson();
        IcecoreMods.Mod elytra = IcecoreMods.ELYTRA_ICON;
        if (first && elytra.active() && DATA.elytra && (DATA.gliding || elytra.get("show").index() == 1)) {
            canvas.begin(width / 2 - 6, height / 2 + below, 0.75F);
            canvas.item(5, 0, 0);
            canvas.end();
            below += 14;
        }
        IcecoreMods.Mod shield = IcecoreMods.SHIELD;
        if (first && shield.active()) {
            float scale = shield.get("style").index() == 0 ? 0.75F : 1.1F;
            long broken = now - shieldBrokenAt;
            if (DATA.aimBlocking && !DATA.aimName.isEmpty()) {
                canvas.begin(width / 2 - 8 * scale, height / 2 + below, scale);
                canvas.item(6, 0, 0);
                canvas.end();
            } else if (shield.on("break") && broken < 450L) {
                int alpha = (int) (255 * (450L - broken) / 450L);
                float grow = scale * (1.0F + broken / 1200.0F);
                canvas.begin(width / 2 - 8 * grow, height / 2 + below, grow);
                if (broken < 250L) canvas.item(6, 0, 0);
                int color = alpha << 24 | 0xFF5555;
                canvas.rect(7, 0, 9, 5, color);
                canvas.rect(5, 4, 8, 6, color);
                canvas.rect(6, 6, 8, 10, color);
                canvas.rect(8, 9, 11, 11, color);
                canvas.rect(9, 11, 11, 16, color);
                canvas.end();
            }
        }
        if (now - toastAt < 1500L) {
            int alpha = (int) Math.min(255L, (1500L - (now - toastAt)) / 2 + 5);
            canvas.begin(width / 2, height / 2 + 48, 1.0F);
            canvas.text(toast, -canvas.textWidth(toast) / 2, 0, alpha << 24 | toastColor & 0x00FFFFFF, true);
            canvas.end();
        }
        if (first && IcecoreMods.SWING.active() && IcecoreMods.SWING.on("flash") && now - flashAt < 250L) {
            int alpha = (int) (90 * (250L - (now - flashAt)) / 250L);
            canvas.begin(0.0F, 0.0F, 1.0F);
            for (int ring = 0; ring < 5; ring++) {
                int color = alpha * (5 - ring) / 5 << 24 | 0x3DDC84;
                int near = ring * 3;
                int far = near + 3;
                canvas.rect(near, near, width - near, far, color);
                canvas.rect(near, height - far, width - near, height - near, color);
                canvas.rect(near, far, far, height - far, color);
                canvas.rect(width - far, far, width - near, height - far, color);
            }
            canvas.end();
        }
    }

    /** The attack strength between two ticks. */
    private static float strength() {
        float step = DATA.strength - lastStrength;
        if (step <= 0.0F) return DATA.strength;
        return Math.min(1.0F, DATA.strength + step * Math.min(1.0F, (System.nanoTime() - tickNanos) / 5.0E7F));
    }

    private static void paintSwing(Canvas canvas, IcecoreMods.Mod mod, boolean sample) {
        float value = sample ? 0.7F : strength();
        int color = value < 0.4F ? 0xFFEF5B72 : value < 1.0F ? 0xFFFFD34D : 0xFF3DDC84;
        canvas.rect(0, 0, size[0], size[1], 0x90000000);
        int inner = size[0] - 2;
        if (mod.get("style").index() == 0) {
            canvas.rect(1, 1, 1 + Math.round(inner * value), size[1] - 1, color);
            return;
        }
        for (int part = 0; part < 10; part++) if (value >= (part + 1) / 10.0F - 0.001F) canvas.rect(1 + part * inner / 10, 1, (part + 1) * inner / 10, size[1] - 1, color);
    }

    private static void paintJump(Canvas canvas, IcecoreMods.Mod mod, boolean sample) {
        String text = sample && rating.isEmpty() ? "Perfect" : rating;
        int color = rating.isEmpty() ? 0xFF7CFC6B : rateColor;
        if (mod.on("ms") && !text.equals("Miss")) text += " " + rateMs + " ms";
        canvas.text(text, (size[0] - canvas.textWidth(text)) / 2, 1, color, true);
        if (!mod.on("bar")) return;
        // From 200 ms early to 500 ms late.
        canvas.rect(0, 12, size[0], 16, 0x90000000);
        canvas.rect(position(-60), 12, position(60), 16, 0x903DDC84);
        int mark = position(Math.max(-200, Math.min(500, rateMs)));
        canvas.rect(Math.max(0, mark - 1), 11, Math.min(size[0], mark + 1), 17, color);
    }

    private static int position(int ms) {
        return (ms + 200) * size[0] / 700;
    }

    private static final int[] SEGMENTS = new int[3];

    /** Fills the colours of everything that runs low. */
    private static int alerts() {
        IcecoreMods.Mod mod = IcecoreMods.ALERTS;
        int count = 0;
        if (!mod.enabled || !ready) return 0;
        if (mod.on("food") && DATA.saturation < mod.get("foodat").decimal()) SEGMENTS[count++] = mod.get("foodcolor").color();
        if (mod.on("pearls") && DATA.pearls >= 0 && DATA.pearls < mod.get("pearlsat").number()) SEGMENTS[count++] = mod.get("pearlscolor").color();
        if (mod.on("wind") && DATA.windCharges >= 0 && DATA.windCharges < mod.get("windat").number()) SEGMENTS[count++] = mod.get("windcolor").color();
        return count;
    }

    private static boolean enemy() {
        return IcecoreMods.ENEMY.enabled && DATA.aimLiving && (IcecoreMods.ENEMY.get("who").index() == 1 || !DATA.aimName.isEmpty());
    }

    private static int cps(int button, long now) {
        int count = 0;
        for (long time : CLICKS[button]) if (now - time < 1000L) count++;
        return count;
    }

    /** Once per client tick, in a world or not. */
    public static void tick(boolean inWorld) {
        if (game == null) return;
        if (!inWorld) {
            if (ready) {
                ready = sprintOn = sneakOn = sprintHeld = sneakHeld = false;
                combo = hits = swings = bestCombo = 0;
                reach = -1.0;
                DATA.clearEffects();
            }
            zooming = false;
            zoomNow = 1.0F;
            hurtPending = false;
            shieldHitAt = 0L;
            if (camActive) {
                camActive = false;
                game.fightCam(false);
            }
            smooth(false);
            IcecoreMap.leave();
            return;
        }
        double beforeX = DATA.x, beforeY = DATA.y, beforeZ = DATA.z;
        lastStrength = DATA.strength;
        game.fill(DATA);
        long now = System.currentTimeMillis();
        IcecoreFps.sample(DATA.fps, now);
        if (!ready) {
            ready = true;
            joinedAt = now;
            lastX = DATA.x;
            lastZ = DATA.z;
            sprintOn = IcecoreMods.SPRINT.enabled && IcecoreMods.SPRINT.on("start");
            sneakOn = false;
        }
        speed = speed * 0.6 + Math.hypot(DATA.x - lastX, DATA.z - lastZ) * 20.0 * 0.4;
        lastX = DATA.x;
        lastZ = DATA.z;
        leftCps = cps(0, now);
        rightCps = cps(1, now);
        if (DATA.hurtTime > lastHurt || now - lastHit > 3000L) combo = 0;
        combat(now);
        IcecoreMap.tick(game, beforeX, beforeY, beforeZ);
        IcecoreMinimap.tick(game);
        IcecoreWorldMap.tick(game);
        lastHurt = DATA.hurtTime;
        keys();
    }

    private static void keys() {
        boolean playing = !DATA.inScreen;
        boolean down = playing && IcecoreMods.SPRINT.enabled && game.keyDown(IcecoreMods.SPRINT.get("key").value());
        if (down && !sprintKey) sprintOn = !sprintOn;
        sprintKey = down;
        boolean sprint = playing && IcecoreMods.SPRINT.enabled && sprintOn;
        if (sprint) game.sprint(true);
        else if (sprintHeld && playing) game.sprint(false);
        if (playing) sprintHeld = sprint;

        down = playing && IcecoreMods.SNEAK.enabled && game.keyDown(IcecoreMods.SNEAK.get("key").value());
        if (down && !sneakKey) sneakOn = !sneakOn;
        sneakKey = down;
        boolean sneak = playing && IcecoreMods.SNEAK.enabled && sneakOn;
        if (sneak) game.sneak(true);
        else if (sneakHeld && playing) game.sneak(false);
        if (playing) sneakHeld = sneak;

        zooming = playing && IcecoreMods.ZOOM.enabled && game.keyDown(IcecoreMods.ZOOM.get("key").value());
        smooth(zooming && IcecoreMods.ZOOM.on("smooth"));
    }

    private static void smooth(boolean on) {
        if (on == zoomSmooth) return;
        zoomSmooth = on;
        game.smoothMouse(on);
    }

    private static float seenZoom = 1.0F;
    private static float seenStretch = 1.0F;

    /** Once per frame: true when the picture shows more or less than before, so the game must look again which chunks are in it. */
    public static boolean viewChanged(float zoom, float screenRatio) {
        float stretch = stretch(screenRatio);
        boolean changed = zoom != seenZoom || stretch != seenStretch;
        seenZoom = zoom;
        seenStretch = stretch;
        return changed;
    }

    /** What the field of view is divided by. */
    public static float zoom() {
        float target = zooming ? IcecoreMods.ZOOM.get("amount").decimal() : 1.0F;
        long now = System.nanoTime();
        if (!IcecoreMods.ZOOM.on("animate")) zoomNow = target;
        else if (zoomNow != target) {
            // Equal time per doubling, so both ends feel the same.
            float share = 1.0F - (float) Math.exp(-Math.min(0.1F, (now - zoomNanos) / 1.0E9F) * 14.0F);
            zoomNow = (float) Math.exp(Math.log(zoomNow) + (Math.log(target) - Math.log(zoomNow)) * share);
            if (Math.abs(zoomNow - target) < 0.005F) zoomNow = target;
        }
        zoomNanos = now;
        return zoomNow;
    }

    /** The zoom of the last frame. */
    static float zoomed() {
        return zoomNow;
    }

    public static boolean handHidden() {
        return zooming && IcecoreMods.ZOOM.on("hand");
    }

    public static boolean customCrosshair() {
        return IcecoreMods.CROSSHAIR.enabled || enemy() || alerts() > 0;
    }

    // ---- Drawing

    private static int[] size = new int[2];

    /** Where the HUD mods were drawn in the last frame, in GUI pixels {left, top, width, height}: the island keeps clear of them. */
    public static volatile float[][] occupied = new float[0][];

    /** 1 while the player list (Tab) is open, eased in and out. */
    private static float listOpen;
    private static long listAt;

    /** How far the player list is open now (0 to 1), eased; 0 when the HUD is told to stay as it is. */
    public static float listShown() {
        long now = System.currentTimeMillis();
        if (now != listAt) {
            float step = Math.min(1.0F, (now - listAt) / 110.0F);
            listAt = now;
            boolean open = IcecoreMods.PLAYER_LIST.active() && IcecoreMods.PLAYER_LIST.find("mode").index() != 3 && game != null && keyDown("TAB");
            listOpen += ((open ? 1.0F : 0.0F) - listOpen) * step;
            if (Math.abs(listOpen - (open ? 1.0F : 0.0F)) < 0.002F) listOpen = open ? 1.0F : 0.0F;
        }
        return listOpen * listOpen * (3.0F - 2.0F * listOpen);
    }

    /**
     * For HUD drawn where the player list opens (the top in the middle): how far to move it sideways and how visible it
     * stays, {dx, alpha}. Like the island: see-through, moved to the nearer side, or hidden.
     */
    public static float[] underList(float x, float y, float w, float h, int width, int height) {
        float shown = listShown();
        if (shown <= 0.0F) return new float[] {0.0F, 1.0F};
        float half = Math.min(width * 0.36F, 165.0F), left = width / 2.0F - half, right = width / 2.0F + half;
        if (x + w < left || x > right || y > height * 0.6F) return new float[] {0.0F, 1.0F};
        int mode = IcecoreMods.PLAYER_LIST.find("mode").index();
        if (mode == 1) {
            float dx = x + w / 2.0F < width / 2.0F ? Math.max(-x, left - 4.0F - (x + w)) : Math.min(width - (x + w), right + 4.0F - x);
            return new float[] {dx * shown, 1.0F};
        }
        return new float[] {0.0F, mode == 2 ? 1.0F - shown : 1.0F - 0.72F * shown};
    }

    /** A canvas that draws everything fainter (items and faces go once they would be half see-through). */
    private static final class Faded implements Canvas {
        Canvas inner;
        float alpha;

        private int fade(int color) {
            return (int) ((color >>> 24) * alpha) << 24 | color & 0x00FFFFFF;
        }

        public void begin(float x, float y, float scale) { inner.begin(x, y, scale); }
        public void end() { inner.end(); }
        public void rect(int left, int top, int right, int bottom, int color) { inner.rect(left, top, right, bottom, fade(color)); }
        public void text(String text, int x, int y, int color, boolean shadow) { inner.text(text, x, y, fade(color), shadow && alpha > 0.6F); }
        public int textWidth(String text) { return inner.textWidth(text); }
        public void item(int slot, int x, int y) { if (alpha > 0.5F) inner.item(slot, x, y); }
        public boolean head(String player, int x, int y, int size) { return alpha > 0.5F && inner.head(player, x, y, size); }
        public void picture(IcecoreMap.Picture picture, float x, float y, float width, float height, float alpha) { inner.picture(picture, x, y, width, height, alpha * this.alpha); }
    }

    private static final Faded FADED = new Faded();

    public static void render(Canvas canvas, int width, int height) {
        if (!ready) return;
        DRAWN.clear();
        for (int index = 0; index < IcecoreMods.ALL.size(); index++) {
            IcecoreMods.Mod mod = IcecoreMods.ALL.get(index);
            if (!mod.enabled || !mod.hud || !measure(canvas, mod, false)) continue;
            if (mod == IcecoreMods.SWING && !game.firstPerson()) continue;
            place(canvas, mod, width, height, false);
        }
        occupied = DRAWN.toArray(new float[0][]);
        overlay(canvas, width, height);
    }

    private static final List<float[]> DRAWN = new ArrayList<float[]>();

    private static void place(Canvas canvas, IcecoreMods.Mod mod, int width, int height, boolean sample) {
        float x = Math.round((width - size[0] * mod.scale) * mod.x), y = Math.round((height - size[1] * mod.scale) * mod.y);
        float w = size[0] * mod.scale, h = size[1] * mod.scale;
        // Under the open player list it steps back like the island (not in the HUD editor).
        float[] list = sample ? new float[] {0.0F, 1.0F} : underList(x, y, w, h, width, height);
        if (list[1] <= 0.02F) return;
        x = Math.round(x + list[0]);
        if (!sample && mod != IcecoreMods.ISLAND) DRAWN.add(new float[] {x, y, w, h});
        Canvas target = canvas;
        if (list[1] < 0.999F) {
            FADED.inner = canvas;
            FADED.alpha = list[1];
            target = FADED;
        }
        target.begin(x, y, mod.scale);
        paint(target, mod, sample);
        target.end();
    }

    public static void crosshair(Canvas canvas, int width, int height) {
        IcecoreMods.Mod mod = enemy() ? IcecoreMods.ENEMY : IcecoreMods.CROSSHAIR;
        int alerts = alerts();
        IcecoreCrosshair.draw(canvas, width, height, mod, SEGMENTS, alerts, game == null ? 1.0 : game.guiScale());
    }

    /** True when the own crosshair is also wanted in third person. */
    public static boolean thirdPersonCrosshair() {
        return IcecoreMods.CROSSHAIR.enabled && IcecoreMods.CROSSHAIR.on("third");
    }

    private static final List<String> LINES = new ArrayList<String>();
    private static final List<Integer> LINE_COLORS = new ArrayList<Integer>();

    /** Fills the text lines of a mod; false when there is nothing to show. */
    private static boolean lines(IcecoreMods.Mod mod, boolean sample) {
        LINES.clear();
        LINE_COLORS.clear();
        if (mod == IcecoreMods.FPS) {
            int style = mod.get("style").index();
            LINES.add(style == 0 ? "FPS: " + DATA.fps : style == 1 ? DATA.fps + " FPS" : Integer.toString(DATA.fps));
        } else if (mod == IcecoreMods.CPS) {
            int buttons = mod.get("buttons").index();
            LINES.add((buttons == 0 ? leftCps + " | " + rightCps : Integer.toString(buttons == 1 ? leftCps : rightCps)) + " CPS");
        } else if (mod == IcecoreMods.PING) {
            if (DATA.ping < 0 && !sample) return false;
            LINES.add(Math.max(0, DATA.ping) + " ms");
        } else if (mod == IcecoreMods.REACH) {
            boolean shown = reach >= 0.0 && System.currentTimeMillis() - lastHit < 4000L;
            LINES.add(shown ? String.format(Locale.ROOT, "%." + mod.get("digits").number() + "f blocks", reach) : "No hit");
        } else if (mod == IcecoreMods.COMBO) {
            if (combo == 0 && mod.on("hide") && !sample) return false;
            LINES.add(combo + " combo");
        } else if (mod == IcecoreMods.FIGHT) {
            LINES.add("Hits: " + hits);
            if (mod.on("accuracy")) LINES.add("Accuracy: " + (swings == 0 ? 0 : Math.min(100, Math.round(hits * 100.0F / swings))) + "%");
            if (mod.on("best")) LINES.add("Best combo: " + bestCombo);
        } else if (mod == IcecoreMods.ELYTRA) {
            if (!DATA.gliding && !sample) return false;
            if (mod.on("pitch")) LINES.add(String.format(Locale.ROOT, "Pitch %.1f°", -DATA.pitch));
            if (mod.on("speed")) LINES.add(String.format(Locale.ROOT, "%.1f m/s", speed));
            if (mod.on("height")) LINES.add("Y " + (int) Math.floor(DATA.y));
            if (mod.on("durability")) LINES.add("Elytra " + DATA.elytraDurability + "%");
        } else if (mod == IcecoreMods.PITCH) {
            if (DATA.elytra && !sample) return false;
            float from = Math.min(mod.get("from").decimal(), mod.get("to").decimal());
            float to = Math.max(mod.get("from").decimal(), mod.get("to").decimal());
            LINES.add(String.format(Locale.ROOT, "%.1f°", DATA.pitch));
            if (DATA.pitch >= from && DATA.pitch <= to) LINE_COLORS.add(mod.get("marked").color());
        } else if (mod == IcecoreMods.GAPPLE) {
            if (!appleNeeded() && !sample) return false;
            LINES.add("Eat a golden apple! (" + DATA.apples + ")");
        } else if (mod == IcecoreMods.EFFECTS) {
            if (!mod.on("list")) return false;
            for (int index = 0; index < DATA.effectNames.size(); index++) {
                int ticks = DATA.effectTicks.get(index);
                if (mod.on("blink") && ticks >= 0 && ticks < 100 && ticks / 10 % 2 == 0) LINES.add("");
                else LINES.add(DATA.effectNames.get(index) + "  " + (ticks < 0 ? "**:**" : time(ticks / 20)));
                LINE_COLORS.add(mod.on("colored") ? DATA.effectColors.get(index) | 0xFF000000 : mod.get("color").color());
            }
            if (LINES.isEmpty() && sample) LINES.add("Speed II  1:30");
        } else if (mod == IcecoreMods.POTIONS) {
            if (DATA.potions == 0 && mod.on("hide") && !sample) return false;
            LINES.add(DATA.potions + (DATA.potions == 1 ? " potion" : " potions"));
        } else if (mod == IcecoreMods.COORDS) {
            int x = (int) Math.floor(DATA.x);
            int y = (int) Math.floor(DATA.y);
            int z = (int) Math.floor(DATA.z);
            String facing = mod.on("facing") ? direction() : "";
            if (mod.get("layout").index() == 0) {
                LINES.add(x + ", " + y + ", " + z + (facing.isEmpty() ? "" : " (" + facing + ")"));
            } else {
                LINES.add("X: " + x);
                LINES.add("Y: " + y);
                LINES.add("Z: " + z + (facing.isEmpty() ? "" : " (" + facing + ")"));
            }
        } else if (mod == IcecoreMods.SPEED) {
            LINES.add(String.format(Locale.ROOT, "%.1f m/s", speed < 0.05 ? 0.0 : speed));
        } else if (mod == IcecoreMods.CLOCK) {
            Calendar now = Calendar.getInstance();
            int hour = now.get(Calendar.HOUR_OF_DAY);
            boolean half = mod.get("format").index() == 1;
            LINES.add(String.format(Locale.ROOT, half ? "%d:%02d %s" : "%02d:%02d", half ? (hour + 11) % 12 + 1 : hour, now.get(Calendar.MINUTE), hour < 12 ? "AM" : "PM"));
        } else if (mod == IcecoreMods.SESSION) {
            LINES.add(time((int) ((System.currentTimeMillis() - joinedAt) / 1000L)));
        } else if (mod == IcecoreMods.SERVER) {
            LINES.add(DATA.server.isEmpty() ? "Singleplayer" : DATA.server);
        } else if (mod == IcecoreMods.SPRINT) {
            if (!mod.on("label") || !sprintOn && !sample) return false;
            LINES.add("[Sprinting]");
        } else if (mod == IcecoreMods.SNEAK) {
            if (!mod.on("label") || !sneakOn && !sample) return false;
            LINES.add("[Sneaking]");
        }
        return !LINES.isEmpty();
    }

    private static String time(int seconds) {
        return seconds >= 3600 ? String.format(Locale.ROOT, "%d:%02d:%02d", seconds / 3600, seconds / 60 % 60, seconds % 60)
            : String.format(Locale.ROOT, "%d:%02d", seconds / 60, seconds % 60);
    }

    private static final String[] DIRECTIONS = {"S", "SW", "W", "NW", "N", "NE", "E", "SE"};

    private static String direction() {
        return DIRECTIONS[Math.floorMod(Math.round(DATA.yaw / 45.0F), 8)];
    }

    private static boolean measure(Canvas canvas, IcecoreMods.Mod mod, boolean sample) {
        if (!mod.available()) return false;
        if (mod == IcecoreMods.MINIMAP) {
            IcecoreMinimap.measure(size, sample);
            return true;
        }
        if (mod == IcecoreMods.SWING) {
            size[0] = mod.get("width").number();
            size[1] = 7;
            return sample || DATA.weapon && !(mod.on("hide") && DATA.strength >= 1.0F);
        }
        if (mod == IcecoreMods.JUMP_RESET) {
            size[0] = 90;
            size[1] = mod.on("bar") ? 17 : 10;
            return sample || System.currentTimeMillis() - rateAt < 1500L;
        }
        if (mod == IcecoreMods.KEYS) {
            size[0] = 62;
            size[1] = 41 + (mod.on("mouse") ? 21 : 0) + (mod.on("space") ? 13 : 0);
            return true;
        }
        if (mod == IcecoreMods.DIRECTION) {
            size[0] = mod.get("width").number();
            size[1] = mod.on("degrees") ? 25 : 14;
            return true;
        }
        if (mod == IcecoreMods.ARMOR) {
            int count = 0;
            int widest = 0;
            for (int slot = 0; slot < 5; slot++) {
                if (!armorShown(mod, slot, sample)) continue;
                count++;
                widest = Math.max(widest, canvas.textWidth(armorText(mod, slot)));
            }
            if (count == 0) return false;
            boolean vertical = mod.get("direction").index() == 0;
            int cell = Math.max(18, widest + 4);
            size[0] = vertical ? 18 + (widest > 0 ? widest + 2 : 0) : count * cell;
            size[1] = vertical ? count * 17 : widest > 0 ? 27 : 17;
            return true;
        }
        if (!lines(mod, sample)) return false;
        int widest = 0;
        for (int index = 0; index < LINES.size(); index++) widest = Math.max(widest, canvas.textWidth(LINES.get(index)));
        int pad = padding(mod);
        size[0] = widest + pad * 2;
        // The same room above and below the text; 4 px gives the old size.
        size[1] = Math.max(LINES.size() * 11 - 3, LINES.size() * 11 + pad * 2 - 4);
        return true;
    }

    private static boolean armorShown(IcecoreMods.Mod mod, int slot, boolean sample) {
        return DATA.item[slot] && (slot < 4 || mod.on("hand")) || sample && slot == 0;
    }

    private static String armorText(IcecoreMods.Mod mod, int slot) {
        int style = mod.get("number").index();
        if (style == 2 || !DATA.item[slot]) return "";
        if (DATA.maxDurability[slot] <= 0) return DATA.count[slot] > 1 ? Integer.toString(DATA.count[slot]) : "";
        return style == 0 ? Integer.toString(DATA.durability[slot]) : DATA.durability[slot] * 100 / DATA.maxDurability[slot] + "%";
    }

    private static void paint(Canvas canvas, IcecoreMods.Mod mod, boolean sample) {
        if (mod == IcecoreMods.MINIMAP) {
            IcecoreMinimap.paint(canvas, game, sample);
        } else if (mod == IcecoreMods.SWING) {
            paintSwing(canvas, mod, sample);
        } else if (mod == IcecoreMods.JUMP_RESET) {
            paintJump(canvas, mod, sample);
        } else if (mod == IcecoreMods.KEYS) {
            paintKeys(canvas, mod);
        } else if (mod == IcecoreMods.DIRECTION) {
            paintDirection(canvas, mod);
        } else if (mod == IcecoreMods.ARMOR) {
            paintArmor(canvas, mod, sample);
        } else {
            if (mod.on("background")) box(canvas, mod, 0, 0, size[0], size[1]);
            boolean shadow = mod.on("shadow");
            int color = mod.get("color").color();
            int pad = padding(mod);
            int align = mod.find("align") == null ? 0 : mod.get("align").index();
            if (align == 0) align = mod.x > 0.66F ? 3 : 1;
            float seen = percent(mod, "textopacity", 1.0F);
            for (int index = 0; index < LINES.size(); index++) {
                String line = LINES.get(index);
                int lineWidth = canvas.textWidth(line);
                int x = align == 3 ? size[0] - pad - lineWidth : align == 2 ? (size[0] - lineWidth) / 2 : pad;
                canvas.text(line, x, pad + index * 11, fade(index < LINE_COLORS.size() ? LINE_COLORS.get(index) : color, seen), shadow);
            }
        }
    }

    private static void paintKeys(Canvas canvas, IcecoreMods.Mod mod) {
        key(canvas, mod, "W", 21, 0, 20, 20, DATA.forward);
        key(canvas, mod, "A", 0, 21, 20, 20, DATA.left);
        key(canvas, mod, "S", 21, 21, 20, 20, DATA.back);
        key(canvas, mod, "D", 42, 21, 20, 20, DATA.right);
        int top = 42;
        if (mod.on("mouse")) {
            boolean count = mod.on("cps");
            key(canvas, mod, count && leftCps > 0 ? leftCps + " CPS" : "LMB", 0, top, 30, 20, DATA.attack);
            key(canvas, mod, count && rightCps > 0 ? rightCps + " CPS" : "RMB", 32, top, 30, 20, DATA.use);
            top += 21;
        }
        if (mod.on("space")) {
            key(canvas, mod, "", 0, top, 62, 12, DATA.jump);
            canvas.rect(16, top + 5, 46, top + 7, mod.get("color").color());
        }
    }

    /** The background colour a mod chose, with its opacity; the old dark grey for mods without the setting. */
    private static int background(IcecoreMods.Mod mod) {
        IcecoreMods.Setting color = mod.find("bgcolor");
        if (color == null) return BACKGROUND;
        int alpha = Math.round(255.0F * percent(mod, "bgopacity", 0.45F));
        return alpha << 24 | color.color() & 0x00FFFFFF;
    }

    private static float percent(IcecoreMods.Mod mod, String key, float fallback) {
        IcecoreMods.Setting setting = mod.find(key);
        return setting == null ? fallback : Math.max(0.0F, Math.min(1.0F, setting.decimal() / 100.0F));
    }

    private static int padding(IcecoreMods.Mod mod) {
        IcecoreMods.Setting setting = mod.find("padding");
        return setting == null ? 4 : Math.max(0, Math.min(30, setting.number()));
    }

    /** Text below a quarter of its alpha is not drawn by the game at all, so it stops there. */
    private static int fade(int color, float amount) {
        if (amount >= 0.999F) return color;
        int alpha = Math.max(28, Math.round((color >>> 24) * amount));
        return alpha << 24 | color & 0x00FFFFFF;
    }

    /** A background, with its corners cut off by a pixel when the mod wants rounded corners. */
    private static void box(Canvas canvas, IcecoreMods.Mod mod, int left, int top, int right, int bottom) {
        int color = background(mod);
        if (color >>> 24 == 0) return;
        if (mod.find("rounded") == null || !mod.on("rounded") || bottom - top < 4 || right - left < 4) {
            canvas.rect(left, top, right, bottom, color);
            return;
        }
        canvas.rect(left + 1, top, right - 1, top + 1, color);
        canvas.rect(left, top + 1, right, bottom - 1, color);
        canvas.rect(left + 1, bottom - 1, right - 1, bottom, color);
    }

    private static void key(Canvas canvas, IcecoreMods.Mod mod, String label, int x, int y, int width, int height, boolean down) {
        if (down) canvas.rect(x, y, x + width, y + height, mod.get("pressed").color() & 0x00FFFFFF | 0xB0000000);
        else canvas.rect(x, y, x + width, y + height, background(mod));
        if (!label.isEmpty()) canvas.text(label, x + (width - canvas.textWidth(label) + 1) / 2, y + (height - 8) / 2, mod.get("color").color(), true);
    }

    private static void paintDirection(Canvas canvas, IcecoreMods.Mod mod) {
        int width = size[0];
        int color = mod.get("color").color();
        if (mod.on("background")) canvas.rect(0, 0, width, 14, background(mod));
        float yaw = game.yaw();
        float heading = yaw - (float) Math.floor(yaw / 360.0F) * 360.0F;
        for (int degrees = 0; degrees < 360; degrees += 15) {
            float offset = degrees - heading;
            if (offset > 180.0F) offset -= 360.0F;
            if (offset < -180.0F) offset += 360.0F;
            float x = width / 2.0F + offset * 1.1F;
            if (x < 8 || x > width - 8) continue;
            // Fades at both ends, and moves by fractions of a pixel so turning looks smooth.
            int fade = (int) (255.0F * Math.max(0.05F, Math.min(1.0F, Math.min(x - 8.0F, width - 8.0F - x) / 14.0F)));
            canvas.begin(x, 0.0F, 1.0F);
            if (degrees % 45 == 0) {
                String label = DIRECTIONS[degrees / 45];
                canvas.text(label, -canvas.textWidth(label) / 2, 3, fade << 24 | color & 0x00FFFFFF, true);
            } else {
                canvas.rect(0, 5, 1, 9, fade * 9 / 16 << 24 | color & 0x00FFFFFF);
            }
            canvas.end();
        }
        canvas.rect(width / 2, 12, width / 2 + 1, 14, 0xFF55B8F5);
        if (!mod.on("degrees")) return;
        String text = Math.round(heading + 180.0F) % 360 + "°";
        canvas.text(text, (width - canvas.textWidth(text)) / 2, 16, color, true);
    }

    private static void paintArmor(Canvas canvas, IcecoreMods.Mod mod, boolean sample) {
        boolean vertical = mod.get("direction").index() == 0;
        int widest = 0;
        for (int slot = 0; slot < 5; slot++) if (armorShown(mod, slot, sample)) widest = Math.max(widest, canvas.textWidth(armorText(mod, slot)));
        int cell = Math.max(18, widest + 4);
        int position = 0;
        for (int slot = 0; slot < 5; slot++) {
            if (!armorShown(mod, slot, sample)) continue;
            String text = armorText(mod, slot);
            boolean low = mod.on("warn") && DATA.maxDurability[slot] > 0 && DATA.durability[slot] * 100 < DATA.maxDurability[slot] * 15;
            int color = low ? 0xFFFF5555 : 0xFFFFFFFF;
            if (vertical) {
                canvas.item(slot, 0, position * 17);
                canvas.text(text, 18, position * 17 + 4, color, mod.on("shadow"));
            } else {
                canvas.item(slot, position * cell + (cell - 16) / 2, 0);
                canvas.text(text, position * cell + (cell - canvas.textWidth(text)) / 2, 18, color, mod.on("shadow"));
            }
            position++;
        }
    }

    // ---- HUD editor

    private static IcecoreMods.Mod dragged;
    private static float grabX, grabY;
    private static IcecoreMaps.Element draggedMap;
    private static final float CROSS = 9.0F;
    /** How close (GUI pixels) the middle of a box has to come to the middle of the screen to lock onto it. */
    private static final float SNAP = 6.0F;
    private static long movingUntil, lockedXUntil, lockedYUntil;

    /**
     * Locks a box being dragged onto the middle of the screen when its middle comes close, and lights the guide lines.
     * Returns the new top-left corner.
     */
    public static float[] snap(float left, float top, float boxWidth, float boxHeight, int width, int height) {
        long now = System.currentTimeMillis();
        movingUntil = now + 120L;
        float middleX = width / 2.0F - boxWidth / 2.0F;
        float middleY = height / 2.0F - boxHeight / 2.0F;
        if (Math.abs(left - middleX) < SNAP) { left = middleX; lockedXUntil = now + 120L; }
        if (Math.abs(top - middleY) < SNAP) { top = middleY; lockedYUntil = now + 120L; }
        return new float[] {left, top};
    }

    /** The middle of the screen: a small mark always, faint lines while something moves, bright ones when it locks on. */
    private static void guides(Canvas canvas, int width, int height) {
        long now = System.currentTimeMillis();
        int cx = width / 2, cy = height / 2;
        canvas.begin(0.0F, 0.0F, 1.0F);
        if (now < movingUntil) {
            int faint = 0x3355C8EF, bright = 0xD08BE4FF;
            canvas.rect(cx, 0, cx + 1, height, now < lockedXUntil ? bright : faint);
            canvas.rect(0, cy, width, cy + 1, now < lockedYUntil ? bright : faint);
        }
        int mark = 0xB08BE4FF;
        canvas.rect(cx - 5, cy, cx - 1, cy + 1, mark);
        canvas.rect(cx + 2, cy, cx + 6, cy + 1, mark);
        canvas.rect(cx, cy - 5, cx + 1, cy - 1, mark);
        canvas.rect(cx, cy + 2, cx + 1, cy + 6, mark);
        canvas.rect(cx, cy, cx + 1, cy + 1, 0xFFFFFFFF);
        canvas.end();
    }

    /** The corner of the X that removes something, kept on the screen. */
    private static float crossX(float left, float width, int screenWidth) {
        return Math.max(0.0F, Math.min(screenWidth - CROSS, left + width - CROSS / 2.0F));
    }

    private static float crossY(float top) {
        return Math.max(0.0F, top - CROSS / 2.0F);
    }

    /** True when the mouse is on the X of a box with this place. */
    public static boolean crossHit(double mouseX, double mouseY, float left, float top, float width, int screenWidth) {
        float x = crossX(left, width, screenWidth);
        float y = crossY(top);
        return mouseX >= x && mouseX <= x + CROSS && mouseY >= y && mouseY <= y + CROSS;
    }

    public static void cross(Canvas canvas, double mouseX, double mouseY, float left, float top, float width, int screenWidth) {
        boolean over = crossHit(mouseX, mouseY, left, top, width, screenWidth);
        canvas.begin(crossX(left, width, screenWidth), crossY(top), 1.0F);
        canvas.rect(0, 0, 9, 9, over ? 0xFFFF5B70 : 0xE0B8384C);
        for (int step = 2; step < 7; step++) {
            canvas.rect(step, step, step + 1, step + 1, 0xFFFFFFFF);
            canvas.rect(8 - step, step, 9 - step, step + 1, 0xFFFFFFFF);
        }
        canvas.end();
    }

    private static void editMaps(Canvas canvas, int width, int height, int mouseX, int mouseY) {
        double guiScale = game.guiScale();
        if (draggedMap != null) {
            float[] at = snap(mouseX - grabX, mouseY - grabY, draggedMap.width, draggedMap.height, width, height);
            IcecoreMaps.move(draggedMap, at[0], at[1], width, height, guiScale);
        }
        for (IcecoreMaps.Element map : IcecoreMaps.visible(width, height, guiScale)) {
            boolean over = map == draggedMap || inside(map, mouseX, mouseY);
            canvas.begin(map.x, map.y, 1.0F);
            canvas.rect(0, 0, Math.round(map.width), Math.round(map.height), over ? 0x6055C8EF : 0x2855C8EF);
            if (over) canvas.text(map.name, 2, map.y > height / 2.0F ? -11 : Math.round(map.height) + 3, 0xFF8BE4FF, true);
            canvas.end();
            cross(canvas, mouseX, mouseY, map.x, map.y, map.width, width);
        }
    }

    private static boolean inside(IcecoreMaps.Element map, double mouseX, double mouseY) {
        return mouseX >= map.x && mouseY >= map.y && mouseX <= map.x + map.width && mouseY <= map.y + map.height;
    }

    private static boolean pressMap(double mouseX, double mouseY, int width, int height) {
        List<IcecoreMaps.Element> maps = IcecoreMaps.visible(width, height, game.guiScale());
        for (IcecoreMaps.Element map : maps) {
            if (!crossHit(mouseX, mouseY, map.x, map.y, map.width, width)) continue;
            IcecoreMaps.hide(map);
            return true;
        }
        for (IcecoreMaps.Element map : maps) {
            if (!inside(map, mouseX, mouseY)) continue;
            draggedMap = map;
            grabX = (float) mouseX - map.x;
            grabY = (float) mouseY - map.y;
            return true;
        }
        return false;
    }

    private static boolean pressCross(Canvas canvas, double mouseX, double mouseY, int width, int height) {
        if (!ready) return false;
        for (int index = IcecoreMods.ALL.size() - 1; index >= 0; index--) {
            IcecoreMods.Mod mod = IcecoreMods.ALL.get(index);
            if (!mod.enabled || !mod.hud || !measure(canvas, mod, true)) continue;
            if (!crossHit(mouseX, mouseY, (width - size[0] * mod.scale) * mod.x, (height - size[1] * mod.scale) * mod.y, size[0] * mod.scale, width)) continue;
            // Only the text goes away: effect icons and the sprint and sneak keys keep working.
            if (mod == IcecoreMods.EFFECTS) mod.get("list").set("false");
            else if (mod == IcecoreMods.SPRINT || mod == IcecoreMods.SNEAK) mod.get("label").set("false");
            else mod.enabled = false;
            IcecoreMods.save();
            return true;
        }
        return false;
    }

    public static void renderEditor(Canvas canvas, int width, int height, int mouseX, int mouseY) {
        guides(canvas, width, height);
        if (!ready) return;
        editMaps(canvas, width, height, mouseX, mouseY);
        IcecoreMods.Mod hovered = dragged != null ? dragged : find(canvas, mouseX, mouseY, width, height);
        for (int index = 0; index < IcecoreMods.ALL.size(); index++) {
            IcecoreMods.Mod mod = IcecoreMods.ALL.get(index);
            if (!mod.enabled || !mod.hud || !measure(canvas, mod, true)) continue;
            if (mod == dragged) drag(mod, width, height, mouseX, mouseY);
            canvas.begin(Math.round((width - size[0] * mod.scale) * mod.x), Math.round((height - size[1] * mod.scale) * mod.y), mod.scale);
            canvas.rect(-1, -1, size[0] + 1, size[1] + 1, mod == hovered ? 0x8055C8EF : 0x3055C8EF);
            paint(canvas, mod, true);
            if (mod == hovered) {
                String label = mod.name + " " + Math.round(mod.scale * 100.0F) + "%";
                canvas.text(label, 0, mod.y > 0.5F ? -11 : size[1] + 3, 0xFF8BE4FF, true);
            }
            canvas.end();
            if (mod != dragged) cross(canvas, mouseX, mouseY, (width - size[0] * mod.scale) * mod.x, (height - size[1] * mod.scale) * mod.y, size[0] * mod.scale, width);
        }
    }

    private static void drag(IcecoreMods.Mod mod, int width, int height, int mouseX, int mouseY) {
        float freeX = width - size[0] * mod.scale;
        float freeY = height - size[1] * mod.scale;
        // Locks onto the middle of the screen so mods line up easily.
        float[] at = snap(mouseX - grabX, mouseY - grabY, size[0] * mod.scale, size[1] * mod.scale, width, height);
        float left = at[0];
        float top = at[1];
        mod.x = freeX <= 0.0F ? 0.0F : Math.max(0.0F, Math.min(1.0F, left / freeX));
        mod.y = freeY <= 0.0F ? 0.0F : Math.max(0.0F, Math.min(1.0F, top / freeY));
    }

    private static IcecoreMods.Mod find(Canvas canvas, double mouseX, double mouseY, int width, int height) {
        if (!ready) return null;
        for (int index = IcecoreMods.ALL.size() - 1; index >= 0; index--) {
            IcecoreMods.Mod mod = IcecoreMods.ALL.get(index);
            if (!mod.enabled || !mod.hud || !measure(canvas, mod, true)) continue;
            float left = (width - size[0] * mod.scale) * mod.x;
            float top = (height - size[1] * mod.scale) * mod.y;
            if (mouseX < left || mouseY < top || mouseX > left + size[0] * mod.scale || mouseY > top + size[1] * mod.scale) continue;
            grabX = (float) mouseX - left;
            grabY = (float) mouseY - top;
            return mod;
        }
        return null;
    }

    /** True when a mod was grabbed. */
    public static boolean press(Canvas canvas, double mouseX, double mouseY, int width, int height) {
        if (pressCross(canvas, mouseX, mouseY, width, height)) return true;
        dragged = find(canvas, mouseX, mouseY, width, height);
        return dragged != null || ready && pressMap(mouseX, mouseY, width, height);
    }

    public static boolean release() {
        if (draggedMap != null) {
            IcecoreMaps.save(draggedMap);
            draggedMap = null;
            return true;
        }
        if (dragged == null) return false;
        dragged = null;
        IcecoreMods.save();
        return true;
    }

    /** True when the wheel resized the mod under the mouse. */
    public static boolean scroll(Canvas canvas, double mouseX, double mouseY, int width, int height, double amount) {
        IcecoreMods.Mod mod = dragged != null ? dragged : find(canvas, mouseX, mouseY, width, height);
        if (mod == null || amount == 0.0) return mod != null;
        mod.scale = Math.round(Math.max(0.5F, Math.min(3.0F, mod.scale + (amount > 0 ? 0.1F : -0.1F))) * 10.0F) / 10.0F;
        IcecoreMods.save();
        return true;
    }

    /** Roman numerals as Minecraft shows them after an effect's name; nothing for level one. */
    public static String level(int amplifier) {
        String[] numerals = {"", " II", " III", " IV", " V", " VI", " VII", " VIII", " IX", " X"};
        return amplifier >= 0 && amplifier < numerals.length ? numerals[amplifier] : " " + (amplifier + 1);
    }

    private IcecoreHud() {
    }
}
