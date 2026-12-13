package dev.icecore.client.mods;

import java.util.ArrayList;
import java.util.List;

/** The small map on the screen. Placed and resized like every other HUD mod. */
final class IcecoreMinimap {
    static final String[] ZOOMS = {"0.5x", "0.75x", "1x", "1.5x", "2x", "3x", "4x", "6x"};
    private static final IcecoreMap.Screen SCREEN = new IcecoreMap.Screen("minimap");
    private static final IcecoreMap.Arrow ARROW = new IcecoreMap.Arrow("minimap_arrow");
    private static boolean large;
    private static boolean holding;
    /** From 0 (normal) to 1 (fully zoomed by the held key). */
    private static double held;
    private static long heldNanos;
    private static boolean zoomInKey, zoomOutKey, largeKey;
    private static double ground = Double.NaN;

    private static int side(boolean bigger) {
        int side = IcecoreMods.MINIMAP.get("size").number();
        return bigger ? Math.min(400, side * 2) : side;
    }

    private static boolean grows() {
        return IcecoreMods.MINIMAP.on("holdlarge");
    }

    private static int side() {
        int normal = side(large);
        return grows() ? (int) Math.round(normal + (side(true) - normal) * held) : normal;
    }

    private static void hold() {
        long now = System.nanoTime();
        double target = holding ? 1.0 : 0.0;
        if (IcecoreMods.MINIMAP.on("holdsmooth")) held += (target - held) * (1.0 - Math.exp(-Math.min(0.1, (now - heldNanos) / 1.0E9) * 14.0));
        else held = target;
        if (Math.abs(held - target) < 0.005) held = target;
        heldNanos = now;
    }

    private static List<String> lines(boolean sample) {
        IcecoreMods.Mod mod = IcecoreMods.MINIMAP;
        IcecoreHud.Data data = IcecoreHud.data();
        List<String> lines = new ArrayList<String>();
        if (mod.on("coords")) lines.add((int) Math.floor(data.x) + ", " + (int) Math.floor(data.y) + ", " + (int) Math.floor(data.z));
        if (mod.on("biome") && (sample || !IcecoreMap.SCENE.biome.isEmpty())) lines.add(IcecoreMap.SCENE.biome.isEmpty() ? "Plains" : IcecoreMap.SCENE.biome);
        if (mod.on("time")) lines.add(IcecoreMap.clock());
        return lines;
    }

    static void measure(int[] size, boolean sample) {
        hold();
        size[0] = side();
        size[1] = side() + lines(sample).size() * 10 + (lines(sample).isEmpty() ? 0 : 3);
    }

    /** Once per tick; keys work while no screen is open. */
    static void tick(IcecoreHud.Game game) {
        IcecoreMods.Mod mod = IcecoreMods.MINIMAP;
        boolean playing = mod.enabled && !IcecoreHud.data().inScreen;
        boolean in = game.keyDown(mod.get("zoomin").value());
        boolean out = game.keyDown(mod.get("zoomout").value());
        boolean big = game.keyDown(mod.get("key").value());
        holding = playing && mod.on("hold") && game.keyDown(mod.get("holdkey").value());
        if (playing && in && !zoomInKey) zoom(mod, 1);
        if (playing && out && !zoomOutKey) zoom(mod, -1);
        if (playing && mod.get("large").index() == 1) large = big;
        else if (playing && big && !largeKey) large = !large;
        zoomInKey = in;
        zoomOutKey = out;
        largeKey = big;
    }

    private static void zoom(IcecoreMods.Mod mod, int step) {
        float now = mod.get("zoom").decimal();
        int best = 0;
        for (int index = 0; index < ZOOMS.length; index++) {
            float value = Float.parseFloat(ZOOMS[index].substring(0, ZOOMS[index].length() - 1));
            if (step > 0 && value <= now || step < 0 && value < now) best = index;
        }
        // Going up takes the next one above, going down the next one below.
        mod.get("zoom").set(ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, step > 0 ? best + 1 : best))]);
        IcecoreMods.save();
    }

    /** The canvas is at the corner of the map and scaled by the mod's own size. */
    static void paint(IcecoreHud.Canvas canvas, IcecoreHud.Game game, boolean sample) {
        IcecoreMods.Mod mod = IcecoreMods.MINIMAP;
        IcecoreHud.Data data = IcecoreHud.data();
        int side = side();
        double x = IcecoreMap.between(IcecoreMap.lastX, data.x);
        double y = IcecoreMap.between(IcecoreMap.lastY, data.y);
        double z = IcecoreMap.between(IcecoreMap.lastZ, data.z);
        // Jumping should not shake the whole map.
        if (Double.isNaN(ground) || Math.abs(ground - y) > 24.0) ground = y;
        ground += (y - ground) * 0.06;
        boolean turning = mod.get("facing").index() == 0;
        boolean round = mod.get("shape").index() == 0;
        // The picture keeps one resolution while the map grows, so it is not created again every frame.
        int full = side(large || holding && grows());
        int pixels = (int) Math.round(full * Math.min(640.0 / full, Math.max(1.0, game.guiScale() * mod.scale)));
        double ratio = pixels / (double) side;
        double zoom = mod.get("zoom").decimal();
        // Equal time per doubling, so both ends feel the same.
        if (held > 0.0) zoom *= Math.pow(mod.get("holdzoom").decimal() / zoom, held);
        IcecoreMap.View view = new IcecoreMap.View();
        view.level = IcecoreMap.current();
        view.width = view.height = pixels;
        view.x = x;
        view.z = z;
        view.ground = Math.round(ground * 8.0) / 8.0;
        view.scale = zoom * ratio;
        view.turn = turning ? game.yaw() + 180.0 : 0.0;
        view.flat = IcecoreMap.flat(mod);
        view.light = IcecoreMap.light(mod);
        view.grid = mod.on("grid");
        view.round = round ? view.width / 2 : (int) Math.round((mod.get("shape").index() == 1 ? 8 : 0) * ratio);
        view.border = (int) Math.round(mod.get("border").number() * ratio);
        view.borderColor = mod.get("bordercolor").color();
        view.background = 0xE0141B22;
        SCREEN.update(view, 250L);
        if (SCREEN.shown == null || SCREEN.picture.width == 0) return;
        canvas.picture(SCREEN.picture, 0.0F, 0.0F, side, side, mod.get("opacity").number() / 100.0F);

        for (int index = 0; index < IcecoreMap.SCENE.blips.size(); index++) {
            IcecoreMap.Blip blip = IcecoreMap.SCENE.blips.get(index);
            if (!IcecoreMap.shows(mod, blip)) continue;
            double[] spot = view.point(blip.x, blip.y, blip.z);
            float dx = (float) (spot[0] / ratio) - side / 2.0F, dy = (float) (spot[1] / ratio) - side / 2.0F;
            float far = outside(dx, dy, side / 2.0F - 4.0F, round);
            boolean player = blip.kind == IcecoreMap.PLAYER;
            if (far > 1.0F && !(player && mod.on("playeredge"))) continue;
            if (player) {
                far = Math.max(1.0F, far);
                canvas.begin(side / 2.0F + dx / far, side / 2.0F + dy / far, 0.65F * IcecoreMap.playerSize(mod));
                IcecoreMap.player(canvas, mod, blip);
                canvas.end();
                continue;
            }
            canvas.begin(side / 2.0F + dx, side / 2.0F + dy, 0.5F);
            int half = blip.kind == IcecoreMap.ITEM ? 2 : 4;
            canvas.rect(-half - 1, -half - 1, half + 1, half + 1, 0xFF10161C);
            canvas.rect(-half, -half, half, half, IcecoreMap.color(blip.kind));
            canvas.end();
        }
        if (mod.on("waypoints")) {
            for (int index = IcecoreWaypoints.ALL.size() - 1; index >= 0; index--) {
                IcecoreWaypoints.Waypoint point = IcecoreWaypoints.ALL.get(index);
                if (!point.shown || !IcecoreWaypoints.here(point)) continue;
                // At the player's own height a far waypoint keeps its true direction.
                double[] spot = view.point(point.x + 0.5, view.ground, point.z + 0.5);
                float dx = (float) (spot[0] / ratio) - side / 2.0F, dy = (float) (spot[1] / ratio) - side / 2.0F;
                float far = outside(dx, dy, side / 2.0F - 6.0F, round);
                if (far > 1.0F && !mod.on("edge")) continue;
                if (far > 1.0F) {
                    dx /= far;
                    dy /= far;
                }
                canvas.begin(side / 2.0F + dx, side / 2.0F + dy, 0.6F);
                IcecoreWaypoints.marker(canvas, point);
                canvas.end();
            }
        }
        if (mod.on("compass")) {
            String[] names = {"N", "E", "S", "W"};
            for (int index = 0; index < 4; index++) {
                double angle = Math.toRadians(index * 90 - view.turn);
                float dx = (float) Math.sin(angle) * side, dy = (float) -Math.cos(angle) * side;
                float far = outside(dx, dy, side / 2.0F - 5.0F, round);
                canvas.begin(side / 2.0F + dx / far, side / 2.0F + dy / far, 0.8F);
                canvas.text(names[index], -canvas.textWidth(names[index]) / 2, -4, index == 0 ? 0xFFFF6B7C : 0xFFFFFFFF, true);
                canvas.end();
            }
        }
        canvas.begin(side / 2.0F, side / 2.0F, mod.get("arrow").number() / 100.0F * 0.4F);
        ARROW.draw(canvas, game.yaw() + 180.0 - view.turn, mod.get("arrowcolor").color());
        canvas.end();
        List<String> lines = lines(sample);
        for (int index = 0; index < lines.size(); index++) {
            canvas.text(lines.get(index), (side - canvas.textWidth(lines.get(index))) / 2, side + 3 + index * 10, 0xFFFFFFFF, true);
        }
    }

    /** More than 1 outside the shape: how many times too far away. */
    private static float outside(float dx, float dy, float limit, boolean round) {
        return (round ? (float) Math.sqrt(dx * dx + dy * dy) : Math.max(Math.abs(dx), Math.abs(dy))) / limit;
    }

    private IcecoreMinimap() {
    }
}
