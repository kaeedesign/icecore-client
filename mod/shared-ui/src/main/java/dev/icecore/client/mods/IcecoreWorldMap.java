package dev.icecore.client.mods;

import java.util.ArrayList;
import java.util.List;

/** The map over the whole screen. Each Minecraft version only passes on frames, clicks and the wheel. */
public final class IcecoreWorldMap {
    private static final IcecoreMap.Screen SCREEN = new IcecoreMap.Screen("world_map");
    private static final IcecoreMap.Arrow ARROW = new IcecoreMap.Arrow("worldmap_arrow");
    private static final String[] DIMENSIONS = {"minecraft:overworld", "minecraft:the_nether", "minecraft:the_end"};
    private static final IcecoreMap.View VIEW = new IcecoreMap.View();
    private static final double SMALLEST = 0.4, LARGEST = 24.0;
    private static IcecoreHud.Game game;
    private static boolean keyDown, follow = true, caves;
    private static String dimension = "";
    /** GUI pixels for one block. */
    private static double zoom = 2.0, wantedZoom = 2.0, zoomX, zoomY;
    private static long zoomAt;
    private static double ratio = 1.0;
    private static int turn, angle;
    private static boolean held, dragged;
    private static int lastX, lastY, width, height;

    private static int menuX, menuY;
    private static int[] menuBlock;
    private static IcecoreWaypoints.Waypoint menuPoint;
    private static final List<String> MENU = new ArrayList<String>();
    private static long sureAt;
    private static int[] hover;
    private static String message = "";
    private static long messageAt;

    /** Once per tick in a world. */
    static void tick(IcecoreHud.Game value) {
        game = value;
        IcecoreMods.Mod mod = IcecoreMods.WORLD_MAP;
        boolean down = game.keyDown(mod.get("key").value());
        // While the map is open its own frames watch the key.
        if (down && !keyDown && mod.enabled && !IcecoreHud.data().inScreen) {
            open();
            game.openMap();
        }
        keyDown = down;
    }

    private static void open() {
        IcecoreMods.Mod mod = IcecoreMods.WORLD_MAP;
        IcecoreHud.Data data = IcecoreHud.data();
        dimension = data.dimension;
        caves = IcecoreMap.SCENE.dark && mod.on("caves");
        angle = mod.get("angle").index();
        zoom = wantedZoom = Math.max(SMALLEST, mod.get("zoom").decimal());
        turn = 0;
        follow = true;
        held = dragged = false;
        MENU.clear();
        hover = null;
        sureAt = 0L;
        VIEW.ground = Math.round(data.y);
    }

    private static boolean here() {
        return dimension.equals(IcecoreHud.data().dimension);
    }

    private static IcecoreMap.Level level() {
        String layer = dimension.equals(DIMENSIONS[1]) || here() && IcecoreMap.SCENE.roofed ? "roofed" : caves ? IcecoreMap.caveLayer() : "surface";
        return IcecoreMap.level(IcecoreHud.data().world, dimension, layer);
    }

    // ---- The buttons at the top

    private static final int BUTTONS = 8;

    private static String button(int index) {
        switch (index) {
            case 0: return "-";
            case 1: return "+";
            case 2: return "Find me";
            case 3: return IcecoreMap.ANGLE_NAMES[angle];
            case 4: return "Turn";
            case 5: return dimension.equals(DIMENSIONS[0]) ? "Overworld" : dimension.equals(DIMENSIONS[1]) ? "Nether" : dimension.equals(DIMENSIONS[2]) ? "The End" : "Other";
            case 6: return caves ? "Caves" : "Surface";
            default: return System.currentTimeMillis() - sureAt < 3000L ? "Really clear?" : "Clear map";
        }
    }

    private static int buttonAt(IcecoreHud.Canvas canvas, int mouseX, int mouseY) {
        int left = 10;
        for (int index = 0; index < BUTTONS; index++) {
            int wide = canvas.textWidth(button(index)) + 14;
            if (mouseX >= left && mouseX < left + wide && mouseY >= 10 && mouseY < 28) return index;
            left += wide + 2;
        }
        return -1;
    }

    private static void press(int index) {
        if (index == 0 || index == 1) zoomTo(wantedZoom * (index == 0 ? 0.6 : 1.0 / 0.6), width / 2.0, height / 2.0);
        else if (index == 2) {
            dimension = IcecoreHud.data().dimension;
            follow = true;
        } else if (index == 3) angle = (angle + 1) % IcecoreMap.ANGLE_NAMES.length;
        else if (index == 4) turn = (turn + 90) % 360;
        else if (index == 5) {
            int at = 0;
            for (int dim = 0; dim < 3; dim++) if (dimension.equals(DIMENSIONS[dim])) at = dim + 1;
            String from = dimension;
            dimension = DIMENSIONS[at % 3];
            // Eight blocks of the overworld are one in the Nether.
            if (from.equals(DIMENSIONS[0]) && dimension.equals(DIMENSIONS[1])) {
                VIEW.x /= 8.0;
                VIEW.z /= 8.0;
            }
            follow = false;
        } else if (index == 6) caves = !caves;
        else if (System.currentTimeMillis() - sureAt < 3000L) {
            IcecoreMap.clear(level());
            sureAt = 0L;
            say("This map was cleared");
        } else sureAt = System.currentTimeMillis();
    }

    private static void say(String text) {
        message = text;
        messageAt = System.currentTimeMillis();
    }

    // ---- Called by the screens

    public static void draw(IcecoreHud.Canvas canvas, int screenWidth, int screenHeight, int mouseX, int mouseY) {
        IcecoreMods.Mod mod = IcecoreMods.WORLD_MAP;
        IcecoreHud.Data data = IcecoreHud.data();
        if (game == null || !IcecoreHud.ready()) return;
        boolean down = game.keyDown(mod.get("key").value());
        if (down && !keyDown) {
            keyDown = true;
            game.closeMenu();
            return;
        }
        keyDown = down;
        width = screenWidth;
        height = screenHeight;
        drag(mouseX, mouseY);
        glide();

        double playerX = IcecoreMap.between(IcecoreMap.lastX, data.x);
        double playerY = IcecoreMap.between(IcecoreMap.lastY, data.y);
        double playerZ = IcecoreMap.between(IcecoreMap.lastZ, data.z);
        if (follow && here()) {
            VIEW.x = playerX;
            VIEW.z = playerZ;
        }
        // Every screen pixel if that is not too many, otherwise every second, third and so on.
        double gui = Math.max(1.0, game.guiScale());
        int skip = 1;
        while (width * gui / skip * height * gui / skip > 2200000.0) skip++;
        ratio = gui / skip;
        IcecoreMap.View view = look();
        SCREEN.update(view, 1000L);

        canvas.begin(0.0F, 0.0F, 1.0F);
        for (int band = 0; band < 16; band++) canvas.rect(0, height * band / 16, width, height * (band + 1) / 16, IcecoreMap.mix(0xFF16263A, 0xFF070C14, band / 15.0));
        canvas.end();
        if (SCREEN.shown != null && SCREEN.shown.level == view.level && SCREEN.shown.turn == view.turn) {
            // The picture is a little old; moving and stretching it hides that.
            double[] middle = view.point(SCREEN.shown.x, view.ground, SCREEN.shown.z);
            double grow = view.scale / SCREEN.shown.scale / ratio;
            float wide = (float) (SCREEN.shown.width * grow), tall = (float) (SCREEN.shown.height * grow);
            canvas.begin(0.0F, 0.0F, 1.0F);
            canvas.picture(SCREEN.picture, (float) (middle[0] / ratio) - wide / 2.0F, (float) (middle[1] / ratio) - tall / 2.0F, wide, tall, 1.0F);
            canvas.end();
        }

        // Darker towards the edges of the screen.
        canvas.begin(0.0F, 0.0F, 1.0F);
        for (int ring = 0; ring < 14; ring++) {
            int from = ring * 4, color = (14 - ring) * 5 << 24;
            canvas.rect(from, from, width - from, from + 4, color);
            canvas.rect(from, height - from - 4, width - from, height - from, color);
            canvas.rect(from, from + 4, from + 4, height - from - 4, color);
            canvas.rect(width - from - 4, from + 4, width - from, height - from - 4, color);
        }
        canvas.end();

        IcecoreWaypoints.Waypoint over = null;
        if (mod.on("waypoints")) {
            over = pointAt(view, mouseX, mouseY);
            for (int index = IcecoreWaypoints.ALL.size() - 1; index >= 0; index--) {
                IcecoreWaypoints.Waypoint point = IcecoreWaypoints.ALL.get(index);
                if (!belongs(point)) continue;
                double[] spot = view.point(point.x + 0.5, point.y, point.z + 0.5);
                float x = (float) (spot[0] / ratio), y = (float) (spot[1] / ratio);
                if (x < -40 || y < -20 || x > width + 40 || y > height + 20) continue;
                canvas.begin(x, y, point == over ? 1.2F : 0.9F);
                IcecoreWaypoints.marker(canvas, point);
                if (mod.on("names") || point == over) label(canvas, point.name, 8);
                canvas.end();
            }
        }
        if (here()) {
            for (int index = 0; index < IcecoreMap.SCENE.blips.size(); index++) {
                IcecoreMap.Blip blip = IcecoreMap.SCENE.blips.get(index);
                if (!IcecoreMap.shows(mod, blip)) continue;
                double[] spot = view.point(blip.x, blip.y, blip.z);
                if (blip.kind == IcecoreMap.PLAYER) {
                    canvas.begin((float) (spot[0] / ratio), (float) (spot[1] / ratio), IcecoreMap.playerSize(mod));
                    IcecoreMap.player(canvas, mod, blip);
                    canvas.end();
                    continue;
                }
                canvas.begin((float) (spot[0] / ratio), (float) (spot[1] / ratio), 1.0F);
                panel(canvas, -4, -4, 4, 4, 0xD0060A10);
                panel(canvas, -3, -3, 3, 3, IcecoreMap.color(blip.kind));
                canvas.end();
            }
            double[] spot = view.point(playerX, playerY, playerZ);
            canvas.begin((float) (spot[0] / ratio), (float) (spot[1] / ratio), 0.5F);
            ARROW.draw(canvas, game.yaw() + 180.0 - view.turn, mod.get("arrowcolor").color());
            canvas.end();
        }
        bars(canvas, view, mouseX, mouseY, over);
        if (!MENU.isEmpty()) menu(canvas, mouseX, mouseY);
    }

    private static IcecoreMap.View look() {
        IcecoreMods.Mod mod = IcecoreMods.WORLD_MAP;
        IcecoreMap.View view = new IcecoreMap.View();
        view.level = level();
        view.width = Math.max(1, (int) Math.round(width * ratio));
        view.height = Math.max(1, (int) Math.round(height * ratio));
        view.x = VIEW.x;
        view.z = VIEW.z;
        view.ground = VIEW.ground;
        view.scale = zoom * ratio;
        view.turn = turn;
        mod.get("angle").set(IcecoreMap.ANGLE_NAMES[angle]);
        view.flat = IcecoreMap.flat(mod);
        view.light = here() ? IcecoreMap.light(mod) : 1.0;
        view.grid = mod.on("grid") && zoom >= 0.5;
        return view;
    }

    private static void drag(int mouseX, int mouseY) {
        boolean down = IcecoreHud.mouseDown(1);
        if (held && down && (mouseX != lastX || mouseY != lastY)) {
            if (dragged || Math.abs(mouseX - lastX) + Math.abs(mouseY - lastY) > 1) {
                dragged = true;
                follow = false;
                IcecoreMap.View view = look();
                view.move((lastX - mouseX) * ratio, (lastY - mouseY) * ratio);
                VIEW.x = view.x;
                VIEW.z = view.z;
                lastX = mouseX;
                lastY = mouseY;
            }
        }
        if (!down) held = dragged = false;
    }

    /** A box with round corners. */
    private static void panel(IcecoreHud.Canvas canvas, int left, int top, int right, int bottom, int color) {
        canvas.rect(left + 2, top, right - 2, top + 1, color);
        canvas.rect(left + 1, top + 1, right - 1, top + 2, color);
        canvas.rect(left, top + 2, right, bottom - 2, color);
        canvas.rect(left + 1, bottom - 2, right - 1, bottom - 1, color);
        canvas.rect(left + 2, bottom - 1, right - 2, bottom, color);
    }

    private static void framed(IcecoreHud.Canvas canvas, int left, int top, int right, int bottom) {
        panel(canvas, left - 1, top - 1, right + 1, bottom + 1, 0x508BE4FF);
        panel(canvas, left, top, right, bottom, 0xF00A121C);
    }

    private static void compass(IcecoreHud.Canvas canvas, IcecoreMap.View view) {
        framed(canvas, width - 46, 8, width - 8, 46);
        String[] names = {"N", "E", "S", "W"};
        for (int side = 0; side < 4; side++) {
            double angle = Math.toRadians(side * 90 - view.turn);
            int x = width - 27 + (int) Math.round(Math.sin(angle) * 12.0), y = 27 - (int) Math.round(Math.cos(angle) * 12.0);
            canvas.text(names[side], x - canvas.textWidth(names[side]) / 2, y - 4, side == 0 ? 0xFFFF6B78 : 0xFF92A7B9, false);
        }
        canvas.rect(width - 28, 26, width - 26, 28, 0xFF8BE4FF);
    }

    private static void label(IcecoreHud.Canvas canvas, String text, int top) {
        if (text.isEmpty()) return;
        int wide = canvas.textWidth(text);
        panel(canvas, -wide / 2 - 4, top, wide - wide / 2 + 4, top + 12, 0xB0060A10);
        canvas.text(text, -wide / 2, top + 2, 0xFFFFFFFF, true);
    }

    private static void bars(IcecoreHud.Canvas canvas, IcecoreMap.View view, int mouseX, int mouseY, IcecoreWaypoints.Waypoint over) {
        canvas.begin(0.0F, 0.0F, 1.0F);
        int at = buttonAt(canvas, mouseX, mouseY);
        int whole = -2;
        for (int index = 0; index < BUTTONS; index++) whole += canvas.textWidth(button(index)) + 16;
        framed(canvas, 8, 8, whole + 12, 30);
        int left = 10;
        for (int index = 0; index < BUTTONS; index++) {
            String text = button(index);
            int wide = canvas.textWidth(text) + 14;
            boolean active = index == 2 && follow;
            if (index == at || active) panel(canvas, left, 10, left + wide, 28, index == at ? 0xFF2A6E8F : 0x608BE4FF);
            canvas.text(text, left + 7, 15, active ? 0xFFC9F3FF : 0xFFEDF6FF, false);
            left += wide + 2;
        }
        compass(canvas, view);
        hover = IcecoreMap.pick(view, (int) (mouseX * ratio), (int) (mouseY * ratio));
        IcecoreHud.Data data = IcecoreHud.data();
        String text;
        if (over != null) text = over.name + "   " + over.x + ", " + over.y + ", " + over.z + (here() ? "   " + IcecoreWaypoints.distance(over) + " m" : "");
        else if (hover != null) text = hover[0] + ", " + hover[1] + ", " + hover[2]
            + (here() ? "   " + Math.round(Math.hypot(hover[0] + 0.5 - data.x, hover[2] + 0.5 - data.z)) + " m" : "");
        else text = "Not explored yet";
        if (System.currentTimeMillis() - messageAt < 2000L) text = message;
        framed(canvas, 8, height - 26, 24 + canvas.textWidth(text), height - 8);
        canvas.text(text, 16, height - 21, 0xFFEDF6FF, false);
        String help = "Drag to move   Scroll to zoom   Right click for more   Esc to close";
        int wide = canvas.textWidth(help);
        if (wide + canvas.textWidth(text) + 60 < width) {
            panel(canvas, width - wide - 24, height - 26, width - 8, height - 8, 0xA00A121C);
            canvas.text(help, width - wide - 16, height - 21, 0xFF92A7B9, false);
        }
        canvas.end();
    }

    private static boolean belongs(IcecoreWaypoints.Waypoint point) {
        return point.shown && point.world.equals(IcecoreHud.data().world) && point.dimension.equals(dimension);
    }

    private static IcecoreWaypoints.Waypoint pointAt(IcecoreMap.View view, int mouseX, int mouseY) {
        for (int index = 0; index < IcecoreWaypoints.ALL.size(); index++) {
            IcecoreWaypoints.Waypoint point = IcecoreWaypoints.ALL.get(index);
            if (!belongs(point)) continue;
            double[] spot = view.point(point.x + 0.5, point.y, point.z + 0.5);
            if (Math.abs(spot[0] / ratio - mouseX) < 8 && Math.abs(spot[1] / ratio - mouseY) < 8) return point;
        }
        return null;
    }

    // ---- The menu of the right button

    private static int menuWidth(IcecoreHud.Canvas canvas) {
        int wide = 0;
        for (int index = 0; index < MENU.size(); index++) wide = Math.max(wide, canvas.textWidth(MENU.get(index)));
        return wide + 14;
    }

    private static int menuRow(IcecoreHud.Canvas canvas, int mouseX, int mouseY) {
        if (mouseX < menuX || mouseX >= menuX + menuWidth(canvas) || mouseY < menuY) return -1;
        int row = (mouseY - menuY) / 15;
        return row < MENU.size() ? row : -1;
    }

    private static void menu(IcecoreHud.Canvas canvas, int mouseX, int mouseY) {
        menuX = Math.max(0, Math.min(menuX, width - menuWidth(canvas)));
        menuY = Math.max(0, Math.min(menuY, height - MENU.size() * 15));
        int over = menuRow(canvas, mouseX, mouseY);
        canvas.begin(menuX, menuY, 1.0F);
        framed(canvas, -2, -2, menuWidth(canvas) + 2, MENU.size() * 15 + 2);
        for (int row = 0; row < MENU.size(); row++) {
            if (row == over) panel(canvas, 0, row * 15, menuWidth(canvas), row * 15 + 15, 0xFF2A6E8F);
            canvas.text(MENU.get(row), 7, row * 15 + 4, 0xFFEDF6FF, false);
        }
        canvas.end();
    }

    /** 0 is the left button, 1 the right one. */
    public static void click(IcecoreHud.Canvas canvas, int mouseX, int mouseY, int button) {
        if (game == null || width == 0) return;
        if (!MENU.isEmpty()) {
            int row = menuRow(canvas, mouseX, mouseY);
            String chosen = row < 0 ? "" : MENU.get(row);
            MENU.clear();
            if (row >= 0) choose(chosen);
            return;
        }
        if (button == 0) {
            int index = buttonAt(canvas, mouseX, mouseY);
            if (index >= 0) {
                press(index);
                return;
            }
            held = true;
            dragged = false;
            lastX = mouseX;
            lastY = mouseY;
        } else if (button == 1) {
            IcecoreMap.View view = look();
            menuX = mouseX;
            menuY = mouseY;
            menuPoint = IcecoreMods.WORLD_MAP.on("waypoints") ? pointAt(view, mouseX, mouseY) : null;
            menuBlock = IcecoreMap.pick(view, (int) (mouseX * ratio), (int) (mouseY * ratio));
            if (menuPoint != null) {
                MENU.add("Hide waypoint");
                MENU.add("Delete waypoint");
                MENU.add("Copy coordinates");
            } else if (menuBlock != null) {
                if (!IcecoreHud.data().world.isEmpty()) MENU.add("Add waypoint here");
                MENU.add("Copy coordinates");
            }
            MENU.add("Center here");
        }
    }

    private static void choose(String what) {
        if (what.equals("Add waypoint here")) {
            IcecoreWaypoints.Waypoint point = IcecoreWaypoints.create(null);
            if (point == null) return;
            point.dimension = dimension;
            point.x = menuBlock[0];
            point.y = menuBlock[1] + 1;
            point.z = menuBlock[2];
            IcecoreWaypoints.ALL.add(0, point);
            IcecoreWaypoints.save();
            say(point.name + " added");
        } else if (what.equals("Copy coordinates")) {
            game.clipboard(menuPoint != null ? menuPoint.x + " " + menuPoint.y + " " + menuPoint.z : menuBlock[0] + " " + (menuBlock[1] + 1) + " " + menuBlock[2]);
            say("Copied");
        } else if (what.equals("Hide waypoint")) {
            menuPoint.shown = false;
            IcecoreWaypoints.save();
            say(menuPoint.name + " is hidden");
        } else if (what.equals("Delete waypoint")) {
            IcecoreWaypoints.ALL.remove(menuPoint);
            IcecoreWaypoints.save();
            say(menuPoint.name + " deleted");
        } else {
            follow = false;
            IcecoreMap.View view = look();
            view.move((menuX - width / 2.0) * ratio, (menuY - height / 2.0) * ratio);
            VIEW.x = view.x;
            VIEW.z = view.z;
        }
    }

    public static void scroll(double mouseX, double mouseY, double amount) {
        if (amount == 0.0 || width == 0) return;
        MENU.clear();
        zoomTo(wantedZoom * (amount > 0 ? 1.3 : 1.0 / 1.3), mouseX, mouseY);
    }

    private static void zoomTo(double next, double x, double y) {
        wantedZoom = Math.max(SMALLEST, Math.min(LARGEST, next));
        zoomX = x;
        zoomY = y;
    }

    /** Glides to the zoom that was asked for. */
    private static void glide() {
        long now = System.nanoTime();
        double seconds = Math.min(0.1, (now - zoomAt) / 1.0E9);
        zoomAt = now;
        if (zoom == wantedZoom) return;
        double next = zoom * Math.pow(wantedZoom / zoom, 1.0 - Math.exp(-seconds * 13.0));
        zoomAt(Math.abs(next / wantedZoom - 1.0) < 0.004 ? wantedZoom : next, zoomX, zoomY);
    }

    /** Keeps the place under the mouse where it is. */
    private static void zoomAt(double next, double mouseX, double mouseY) {
        next = Math.max(SMALLEST, Math.min(LARGEST, next));
        if (!follow) {
            IcecoreMap.View view = look();
            view.move((mouseX - width / 2.0) * ratio, (mouseY - height / 2.0) * ratio);
            view.scale = next * ratio;
            view.move((width / 2.0 - mouseX) * ratio, (height / 2.0 - mouseY) * ratio);
            VIEW.x = view.x;
            VIEW.z = view.z;
        }
        zoom = next;
    }

    /** The screen was closed. */
    public static void closed() {
        MENU.clear();
        held = dragged = false;
        IcecoreMods.save();
    }

    private IcecoreWorldMap() {
    }
}
