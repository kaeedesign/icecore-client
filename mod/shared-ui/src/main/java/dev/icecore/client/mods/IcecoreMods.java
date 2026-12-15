package dev.icecore.client.mods;

import dev.icecore.client.ui.IcecoreHands;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Properties;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Every built-in mod with its settings, stored in config/icecore-mods.properties. The same on all loaders. */
public final class IcecoreMods {
    public static final int COMBAT = 1;
    public static final int HUD = 2;
    public static final int UTILITY = 3;
    public static final int VISUAL = 4;

    public static final int TOGGLE = 0;
    public static final int CHOICE = 1;
    public static final int COLOR = 2;
    public static final int KEY = 3;
    /** Player names; a click clears the list. */
    public static final int LIST = 4;
    /** A heading that groups the settings below it; it has no value. */
    public static final int SECTION = 5;

    private static final int[] COLORS = {0xFFFFFFFF, 0xFF8BE4FF, 0xFF55B8F5, 0xFF25C2A0, 0xFF7CFC6B, 0xFFFFD34D, 0xFFFF9D3F, 0xFFEF5B72, 0xFFE07BFF, 0xFF000000};

    public static final class Setting {
        public final String id;
        public final String label;
        public final int type;
        private final String[] choices;
        private final String initial;
        private String value;
        /** A number the player may also type, between these limits. */
        private boolean ranged;
        private boolean whole;
        private float minimum;
        private float maximum;

        private Setting(String id, String label, int type, String initial, String... choices) {
            this.id = id;
            this.label = label;
            this.type = type;
            this.initial = initial;
            this.choices = choices;
            value = initial;
        }

        public boolean on() {
            return "true".equals(value);
        }

        public String value() {
            return value;
        }

        public int index() {
            for (int index = 0; index < choices.length; index++) if (choices[index].equals(value)) return index;
            return 0;
        }

        /** The number at the start of a choice such as "150%" or "4x". */
        public int number() {
            return (int) decimal();
        }

        public float decimal() {
            float number = parse(value);
            return Float.isNaN(number) ? 0.0F : number;
        }

        private static int numberEnd(String text) {
            int end = text.startsWith("-") ? 1 : 0;
            while (end < text.length() && (Character.isDigit(text.charAt(end)) || text.charAt(end) == '.')) end++;
            return end;
        }

        /** The number at the start, or NaN. */
        private static float parse(String text) {
            try {
                return Float.parseFloat(text.substring(0, numberEnd(text)));
            } catch (NumberFormatException ignored) {
                return Float.NaN;
            }
        }

        private boolean ratio() {
            return type == CHOICE && "4:3".equals(initial);
        }

        /** True when the player can type a value. */
        public boolean custom() {
            return ranged || type == COLOR || ratio();
        }

        /** What stands in the field when typing starts. */
        public String editText() {
            if (type == COLOR) return value.substring(2).toUpperCase(java.util.Locale.ROOT);
            return ranged ? value.substring(0, numberEnd(value)) : value;
        }

        /** Takes a typed value; anything that makes no sense is ignored. */
        public void enter(String typed) {
            if (type == COLOR) {
                value = String.format("%08x", dev.icecore.client.ui.IcecoreValueInput.color(typed, color()));
                return;
            }
            String next = typed.replace(',', '.');
            next = fitted(next.startsWith("+") ? next.substring(1) : next);
            if (next != null) value = next;
        }

        /** The same value inside the limits and written as the choices are, or null. */
        private String fitted(String text) {
            if (ratio()) {
                if (!text.matches("[0-9]{1,5}(\\.[0-9]{1,3})?:[0-9]{1,5}(\\.[0-9]{1,3})?")) return null;
                String[] parts = text.split(":");
                float shape = Float.parseFloat(parts[0]) / Float.parseFloat(parts[1]);
                return shape >= 0.25F && shape <= 5.0F ? text : null;
            }
            float number = parse(text);
            if (!ranged || Float.isNaN(number)) return null;
            number = Math.max(minimum, Math.min(maximum, number));
            number = whole ? Math.round(number) : Math.round(number * 100.0F) / 100.0F;
            String last = choices[choices.length - 1];
            String digits = number == (int) number ? Integer.toString((int) number) : Float.toString(number);
            return digits + last.substring(numberEnd(last));
        }

        public boolean contains(String name) {
            return !name.isEmpty() && ("," + value + ",").contains("," + name.toLowerCase(java.util.Locale.ROOT) + ",");
        }

        /** Adds or removes a name; true when it is in the list now. */
        public boolean flip(String name) {
            String entry = name.toLowerCase(java.util.Locale.ROOT);
            if (contains(entry)) {
                StringBuilder rest = new StringBuilder();
                for (String part : value.split(",")) if (!part.equals(entry)) rest.append(rest.length() == 0 ? "" : ",").append(part);
                value = rest.toString();
                return false;
            }
            set(value.isEmpty() ? entry : value + "," + entry);
            return true;
        }

        public int entries() {
            return value.isEmpty() ? 0 : value.split(",").length;
        }

        public int color() {
            return (int) Long.parseLong(value, 16);
        }

        public void set(String next) {
            if (accepts(next)) value = next;
            else if (next != null && type == CHOICE && fitted(next) != null) value = fitted(next);
        }

        private boolean accepts(String next) {
            if (next == null) return false;
            if (type == TOGGLE) return "true".equals(next) || "false".equals(next);
            if (type == KEY) return !next.isEmpty() && next.length() < 20;
            if (type == COLOR) return next.matches("[0-9a-f]{8}");
            if (type == LIST) return next.length() < 2000 && next.matches("[a-z0-9_,]*");
            for (String choice : choices) if (choice.equals(next)) return true;
            return false;
        }

        /** Moves to the next value; a right click goes back. */
        public void cycle(int direction) {
            if (type == TOGGLE) {
                value = Boolean.toString(!on());
            } else if (type == COLOR) {
                int current = 0;
                for (int index = 0; index < COLORS.length; index++) if (COLORS[index] == color()) current = index;
                value = String.format("%08x", COLORS[Math.floorMod(current + direction, COLORS.length)]);
            } else if (type == CHOICE) {
                boolean listed = accepts(value);
                if (listed || !ranged) {
                    value = choices[Math.floorMod(listed ? index() + direction : 0, choices.length)];
                    return;
                }
                // From a typed number to the next choice in that direction.
                for (int step = 0; step < choices.length; step++) {
                    String choice = choices[direction > 0 ? step : choices.length - 1 - step];
                    if (direction > 0 ? parse(choice) > decimal() : parse(choice) < decimal()) {
                        value = choice;
                        return;
                    }
                }
                value = choices[direction > 0 ? 0 : choices.length - 1];
            } else if (type == LIST) {
                value = "";
            }
        }
    }

    public static final class Mod {
        public final String id;
        public final String name;
        public final String description;
        public final int category;
        public final List<Setting> settings = new ArrayList<Setting>();
        public boolean enabled;
        /** HUD mods have a place on the screen: 0 is left or top, 1 is right or bottom. */
        public final boolean hud;
        public float x;
        public float y;
        public float scale = 1.0F;
        private final float startX;
        private final float startY;
        /** Needs something Minecraft 1.8.9 does not have. */
        private boolean modern;

        private Mod(String id, String name, int category, String description, float x, float y) {
            this.id = id;
            this.name = name;
            this.category = category;
            this.description = description;
            hud = x >= 0.0F;
            this.x = startX = x;
            this.y = startY = y;
            ALL.add(this);
        }

        private Mod toggle(String key, String label, boolean initial) {
            return add(new Setting(key, label, TOGGLE, Boolean.toString(initial)));
        }

        private Mod choice(String key, String label, String initial, String... choices) {
            return add(new Setting(key, label, CHOICE, initial, choices));
        }

        private Mod range(String key, float minimum, float maximum, boolean whole) {
            Setting setting = get(key);
            setting.ranged = true;
            setting.whole = whole;
            setting.minimum = minimum;
            setting.maximum = maximum;
            return this;
        }

        private Mod color(String key, String label, String initial) {
            return add(new Setting(key, label, COLOR, initial));
        }

        private Mod key(String key, String label, String initial) {
            return add(new Setting(key, label, KEY, initial));
        }

        /** Starts a group of settings with a heading. */
        private Mod section(String label) {
            return add(new Setting("#" + label.toLowerCase(java.util.Locale.ROOT).replace(' ', '_'), label, SECTION, ""));
        }

        /** The setting with this key, or null when the mod does not have it. */
        public Setting find(String key) {
            for (int index = 0; index < settings.size(); index++) if (settings.get(index).id.equals(key)) return settings.get(index);
            return null;
        }

        private Mod list(String key, String label) {
            return add(new Setting(key, label, LIST, ""));
        }

        /** Shown in red on the settings page; the tile shows the description in red too. */
        public String warning = "";

        private Mod warning(String text) {
            warning = text;
            return this;
        }

        private Mod modern() {
            modern = true;
            return this;
        }

        public boolean available() {
            return !modern || IcecoreHands.offHand;
        }

        public boolean active() {
            return enabled && available();
        }

        /** The look both crosshairs share. */
        private Mod crosshair(String shape, String color) {
            section("Shape");
            choice("shape", "Shape", shape, IcecoreCrosshair.SHAPES);
            choice("design", "Drawing", "1", "1", "2", "3", "4", "5", "6", "7", "8");
            toggle("tint", "Use the colour below for the drawing", false);
            choice("scale", "Scale", "100%", "25%", "50%", "75%", "100%", "125%", "150%", "200%", "300%", "400%");
            choice("size", "Size", "5", "2", "3", "4", "5", "6", "8", "10");
            choice("height", "Height of the lines", "Same as size", "Same as size", "2", "3", "4", "5", "6", "8", "10");
            choice("gap", "Gap", "2", "0", "1", "2", "3", "4", "6");
            choice("thick", "Thickness", "1", "1", "2", "3");
            choice("dot", "Dot size", "Same as thickness", "Same as thickness", "1", "2", "3", "4", "5");
            toggle("left", "Left line", true).toggle("right", "Right line", true).toggle("up", "Upper line", true).toggle("down", "Lower line", true);
            section("Colours");
            choice("mode", "Colours", "One colour", "One colour", "Two colours", "Rainbow", "Rainbow wave", "Your health");
            color("color", "Colour", color).color("second", "Second colour", "ff55b8f5");
            choice("speed", "Colour speed", "100%", "25%", "50%", "100%", "150%", "200%", "300%");
            choice("opacity", "Opacity", "100%", "25%", "50%", "75%", "90%", "100%");
            section("Outline");
            toggle("outline", "Outline", true).color("outlinecolor", "Outline colour", "ff000000");
            choice("outlinesize", "Outline thickness", "1", "1", "2", "3");
            choice("outlineopacity", "Outline opacity", "70%", "25%", "50%", "70%", "85%", "100%");
            section("Position");
            choice("x", "Move right", "0", "-10", "-5", "-2", "-1", "0", "1", "2", "5", "10");
            return choice("y", "Move down", "0", "-10", "-5", "-2", "-1", "0", "1", "2", "5", "10");
        }

        /** The look every text mod shares. */
        private Mod text() {
            section("Look");
            color("color", "Text colour", "ffffffff");
            choice("textopacity", "Text opacity", "100%", "25%", "50%", "75%", "100%");
            toggle("shadow", "Text shadow", true);
            choice("align", "Text alignment", "Auto", "Auto", "Left", "Center", "Right");
            return box();
        }

        /** The background every HUD element can have. */
        private Mod box() {
            section("Background");
            toggle("background", "Background", true);
            color("bgcolor", "Background colour", "ff000000");
            choice("bgopacity", "Background opacity", "45%", "0%", "15%", "30%", "45%", "60%", "75%", "90%", "100%");
            choice("padding", "Space around", "4 px", "0 px", "2 px", "4 px", "6 px", "8 px");
            return toggle("rounded", "Rounded corners", false);
        }

        private Mod add(Setting setting) {
            settings.add(setting);
            return this;
        }

        public Setting get(String key) {
            for (int index = 0; index < settings.size(); index++) if (settings.get(index).id.equals(key)) return settings.get(index);
            throw new IllegalArgumentException(id + "." + key);
        }

        public boolean on(String key) {
            return get(key).on();
        }

        public void resetPlace() {
            x = startX;
            y = startY;
            scale = 1.0F;
        }

        public void reset() {
            for (Setting setting : settings) setting.value = setting.initial;
            resetPlace();
        }
    }

    public static final List<Mod> ALL = new ArrayList<Mod>();

    private static final String[] ANGLES = new String[37];
    private static final String[] SOUNDS = {"Pling", "Bell", "Orb", "Arrow hit", "Anvil", "Click"};

    static {
        for (int index = 0; index < ANGLES.length; index++) ANGLES[index] = index * 5 - 90 + "°";
    }

    public static final Mod FPS = new Mod("fps", "FPS", HUD, "Frames per second", 0.005F, 0.01F)
        .choice("style", "Text", "FPS: 240", "FPS: 240", "240 FPS", "240").text();
    public static final Mod CPS = new Mod("cps", "CPS", COMBAT, "Clicks per second", 0.005F, 0.06F)
        .section("General").choice("buttons", "Buttons", "Left | Right", "Left | Right", "Left", "Right").text();
    public static final Mod KEYS = new Mod("keys", "Keystrokes", COMBAT, "Shows the movement keys and mouse buttons you press", 0.995F, 0.95F)
        .section("Keys").toggle("mouse", "Mouse buttons", true).toggle("cps", "Clicks per second on the buttons", true).toggle("space", "Space bar", true)
        .section("Look").color("color", "Text colour", "ffffffff").color("pressed", "Pressed colour", "ff55b8f5")
        .color("bgcolor", "Key colour", "ff000000").choice("bgopacity", "Key opacity", "45%", "0%", "15%", "30%", "45%", "60%", "75%", "90%", "100%");
    public static final Mod PING = new Mod("ping", "Ping", HUD, "Your delay to the server", 0.005F, 0.11F).text();
    public static final Mod REACH = new Mod("reach", "Reach Display", COMBAT, "Distance of your last hit", 0.005F, 0.16F)
        .choice("digits", "Decimals", "2", "1", "2", "3").text();
    public static final Mod COMBO = new Mod("combo", "Combo Counter", COMBAT, "Hits in a row before you are hit", 0.005F, 0.21F)
        .toggle("hide", "Hide without a combo", true).text();
    public static final Mod FIGHT = new Mod("fight", "Fight Stats", COMBAT, "ICECORE only: hits, accuracy and best combo of this fight", 0.005F, 0.45F)
        .choice("reset", "New fight after", "15 s", "5 s", "15 s", "30 s", "60 s").toggle("accuracy", "Accuracy", true).toggle("best", "Best combo", true).text();
    public static final Mod ARMOR = new Mod("armor", "Armor Status", COMBAT, "Your armour and held item with durability", 0.7F, 0.99F)
        .choice("number", "Durability", "Points", "Points", "Percent", "Off").choice("direction", "Layout", "Vertical", "Vertical", "Horizontal")
        .toggle("hand", "Held item", true).toggle("warn", "Red below 15%", true).toggle("shadow", "Text shadow", true);
    public static final Mod EFFECTS = new Mod("effects", "Potion Effects", COMBAT, "Active effects and the time left", 0.005F, 0.75F)
        .toggle("icons", "Time on the game's icons", true).toggle("level", "Level on the game's icons", true).toggle("hide", "Hide the game's icons", false).toggle("list", "Text list on screen", true)
        .toggle("blink", "Blink in the last 5 seconds", true).toggle("colored", "Effect colours", true).text();
    public static final Mod POTIONS = new Mod("potions", "Potion Counter", COMBAT, "Healing potions in your inventory", 0.5F, 0.8F).toggle("hide", "Hide at zero", true).text();
    public static final Mod COORDS = new Mod("coords", "Coordinates", HUD, "Your position in the world", 0.005F, 0.28F)
        .choice("layout", "Layout", "One line", "One line", "Lines").toggle("facing", "Direction", true).text();
    public static final Mod DIRECTION = new Mod("direction", "Direction HUD", HUD, "A compass strip", 0.5F, 0.01F)
        .choice("width", "Width", "160", "120", "160", "220", "300").toggle("degrees", "Degrees", true).color("color", "Colour", "ffffffff")
        .section("Background").toggle("background", "Background", true).color("bgcolor", "Background colour", "ff000000").choice("bgopacity", "Background opacity", "45%", "0%", "15%", "30%", "45%", "60%", "75%", "90%", "100%");
    public static final Mod SPEED = new Mod("speed", "Speed", HUD, "How fast you move", 0.005F, 0.35F).text();
    public static final Mod CLOCK = new Mod("clock", "Clock", HUD, "Time on your computer", 0.995F, 0.01F).choice("format", "Format", "24 h", "24 h", "12 h").text();
    public static final Mod SESSION = new Mod("session", "Session Time", HUD, "How long you have been in this world or server", 0.995F, 0.06F).text();
    public static final Mod SERVER = new Mod("server", "Server Address", HUD, "The server you play on", 0.995F, 0.11F).text();
    public static final Mod SPRINT = new Mod("sprint", "Toggle Sprint", COMBAT, "Press once to keep sprinting", 0.005F, 0.97F)
        .key("key", "Key", "LCONTROL").toggle("start", "On when you join", true).toggle("label", "Show on screen", true).text();
    public static final Mod SNEAK = new Mod("sneak", "Toggle Sneak", UTILITY, "Press once to keep sneaking", 0.005F, 0.92F)
        .key("key", "Key", "LSHIFT").toggle("label", "Show on screen", true).text();
    public static final Mod CROSSHAIR = new Mod("crosshair", "Crosshair", COMBAT, "Pick a shape or draw your own", -1.0F, -1.0F)
        .crosshair("Cross", "ffffffff")
        .section("Behaviour").choice("dynamic", "Opens up while", "Off", "Off", "Moving", "Attacking", "Both").choice("spread", "Opens up by", "4", "1", "2", "3", "4", "6", "8", "12")
        .toggle("hit", "Hit marker", false).color("hitcolor", "Hit marker colour", "ffef5b72")
        .choice("cooldown", "Attack cooldown bar", "Off", "Off", "Below", "Right").color("barcolor", "Cooldown bar colour", "ffffffff")
        .toggle("hideuse", "Hide while using an item", false).toggle("third", "Show in third person", false);
    public static final Mod ZOOM = new Mod("zoom", "Zoom", UTILITY, "Hold a key to see further", -1.0F, -1.0F)
        .key("key", "Key", "C").choice("amount", "Zoom", "4x", "2x", "3x", "4x", "6x", "8x").toggle("animate", "Smooth zoom", true)
        .toggle("hand", "Hide hand", true).toggle("smooth", "Smooth mouse", false);
    public static final Mod FULLBRIGHT = new Mod("fullbright", "Fullbright", VISUAL, "See in the dark", -1.0F, -1.0F);
    public static final Mod PLAYER_LIST = new Mod("playerlist", "Player List (Tab)", HUD, "What the HUD and the music card do while the player list is open, like the island", -1.0F, -1.0F)
        .choice("mode", "HUD under the player list", "See-through", "See-through", "Move aside", "Hide", "Stay as it is");
    public static final Mod SCOREBOARD = new Mod("scoreboard", "Hide Scoreboard", HUD, "Hides the list on the right side", -1.0F, -1.0F);
    public static final Mod GROUP_TAGS = new Mod("grouptags", "Group Tags", UTILITY, "Shows the [TAG] of Community groups before player names", -1.0F, -1.0F);

    public static final Mod SWING = new Mod("swing", "Swing Timer", COMBAT, "Attack cooldown bar; only with a weapon in hand", 0.5F, 0.6F).modern()
        .choice("style", "Style", "Solid", "Solid", "Segmented").choice("width", "Width", "100", "60", "80", "100", "140", "180")
        .toggle("flash", "Screen edge flash when ready", true).toggle("hide", "Hide when ready", false);
    public static final Mod ELYTRA_SWAP = new Mod("elytraswap", "Elytra Swap", UTILITY, "One key swaps elytra and chestplate", -1.0F, -1.0F).modern()
        .key("key", "Key", "GRAVE").toggle("sound", "Sound", true);
    public static final Mod SWAP = new Mod("swap", "Swap Helper", COMBAT, "Optional - not allowed on many servers", -1.0F, -1.0F).modern()
        .warning("Optional. Not allowed on many servers - you can get banned. Check the rules first.")
        .section("Swap").key("key", "On/off key", "P").toggle("sword", "From sword", true).toggle("axe", "From axe", true).toggle("dynamic", "Breach / Wind Burst by fall height", true)
        .choice("height", "Wind Burst from fall of", "3 blocks", "1.5 blocks", "2 blocks", "3 blocks", "4 blocks", "6 blocks", "10 blocks")
        .toggle("slam", "Shield stun slam", true).section("Timing").toggle("visible", "Visible swap", true).choice("delay", "Swap back after", "2 ticks", "1 ticks", "2 ticks", "3 ticks", "4 ticks", "6 ticks")
        .choice("random", "Timing variation", "1 ticks", "0 ticks", "1 ticks", "2 ticks", "3 ticks").toggle("sound", "Sound of the key", true);
    public static final Mod HITBOXES = new Mod("hitboxes", "Hitboxes", COMBAT, "Coloured boxes around players, mobs and projectiles", -1.0F, -1.0F)
        .section("Shown on").toggle("players", "Players", true).toggle("mobs", "Mobs", false).toggle("projectiles", "Projectiles", false).toggle("items", "Items", false)
        .section("Look").color("player", "Player colour", "ffef5b72").color("friend", "Friend colour", "ff7cfc6b").color("mob", "Mob colour", "ffffffff").color("projectile", "Projectile colour", "ffffd34d")
        .choice("width", "Thickness (1.21.11+)", "2", "1", "2", "3", "4", "6").section("Friends").key("key", "Add/remove friend you look at", "F7").list("friends", "Friends (click to clear)");
    public static final Mod ELYTRA = new Mod("elytra", "Elytra HUD", HUD, "Pitch, speed and height while gliding", 0.5F, 0.7F).modern()
        .toggle("pitch", "Pitch", true).toggle("speed", "Speed", true).toggle("height", "Height", true).toggle("durability", "Durability", true).text();
    public static final Mod ELYTRA_ICON = new Mod("elytraicon", "Elytra Indicator", HUD, "Elytra and its durability under the crosshair", -1.0F, -1.0F).modern()
        .choice("show", "Show", "Gliding", "Gliding", "Wearing");
    public static final Mod GAPPLE = new Mod("gapple", "Golden Apple Reminder", COMBAT, "Warns when health or food is low", 0.5F, 0.4F)
        .choice("mode", "Check", "Health", "Health", "Saturation", "Both").choice("health", "Health below", "8 HP", "4 HP", "6 HP", "8 HP", "10 HP", "12 HP", "14 HP")
        .choice("food", "Saturation below", "2", "1", "2", "3", "4", "6").toggle("sound", "Sound", false).toggle("need", "Only with golden apples", true)
        .section("Look").color("color", "Text colour", "ffffd34d").choice("textopacity", "Text opacity", "100%", "25%", "50%", "75%", "100%").toggle("shadow", "Text shadow", true).box();
    public static final Mod ALERTS = new Mod("alerts", "Crosshair Colours", COMBAT, "Colours the crosshair when something runs low", -1.0F, -1.0F)
        .toggle("food", "Low saturation", true).choice("foodat", "Saturation below", "2", "1", "2", "3", "4", "6").color("foodcolor", "Saturation colour", "ffffd34d")
        .toggle("pearls", "Low ender pearls", true).choice("pearlsat", "Pearls below", "3", "1", "2", "3", "5", "8", "16").color("pearlscolor", "Pearl colour", "ff55b8f5")
        .toggle("wind", "Low wind charges", true).choice("windat", "Wind charges below", "8", "1", "4", "8", "16", "32").color("windcolor", "Wind charge colour", "ffffffff");
    public static final Mod ENEMY = new Mod("enemy", "Enemy Crosshair", COMBAT, "Another crosshair while you look at an enemy", -1.0F, -1.0F)
        .choice("who", "Show on", "Players", "Players", "Everything alive")
        .crosshair("Cross + dot", "ffef5b72");
    public static final Mod SHIELD = new Mod("shield", "Shield Indicator", COMBAT, "Shows when the player you look at blocks", -1.0F, -1.0F).modern()
        .choice("style", "Style", "Normal", "Normal", "Thick").toggle("break", "Break animation", true).toggle("text", "Text when you break a shield", true)
        .color("color", "Text colour", "ffef5b72").toggle("sound", "Sound when you break a shield", true).choice("tone", "Sound", "Anvil", SOUNDS);
    public static final Mod SHIELD_DELAY = new Mod("shielddelay", "Shield Raise Delay", COMBAT, "Hides a raised shield until it really blocks", -1.0F, -1.0F).modern()
        .toggle("ping", "Add your ping", true);
    public static final Mod FIGHT_CAM = new Mod("fightcam", "Fight Cam", COMBAT, "Third person while you fight; the same view as F5", -1.0F, -1.0F)
        .key("key", "On/off key", "N").choice("distance", "Distance (F5 is 4)", "4 blocks", "2 blocks", "2.5 blocks", "3 blocks", "3.5 blocks", "4 blocks")
        .choice("time", "Ends after", "5 s", "3 s", "5 s", "8 s", "15 s");
    public static final Mod JUMP_RESET = new Mod("jumpreset", "Jump Reset", COMBAT, "Rates how well you jump when you are hit", 0.5F, 0.55F)
        .toggle("bar", "Timing bar", true).toggle("ms", "Milliseconds", true).toggle("miss", "Show misses", true).toggle("sound", "Sound", false);
    public static final Mod RANGE_PING = new Mod("rangeping", "Range Ping", COMBAT, "A sound when you hit from the chosen distance", -1.0F, -1.0F)
        .choice("from", "From", "2.5 blocks", "0 blocks", "1 blocks", "2 blocks", "2.5 blocks", "2.8 blocks").choice("to", "To", "3 blocks", "2 blocks", "2.5 blocks", "3 blocks", "4 blocks", "6 blocks")
        .choice("tone", "Sound", "Arrow hit", SOUNDS);
    public static final Mod PITCH = new Mod("pitch", "Pitch Angle", HUD, "How far you look up or down; for pearls", 0.55F, 0.5F)
        .choice("from", "Marked from", "-45°", ANGLES).choice("to", "Marked to", "-35°", ANGLES).color("marked", "Marked colour", "ff7cfc6b").text();
    public static final Mod RATIO = new Mod("ratio", "Visual Ratio", VISUAL, "Stretches the world to another screen shape", -1.0F, -1.0F)
        .choice("ratio", "Ratio", "4:3", "1:1", "5:4", "4:3", "16:10", "16:9", "21:9");
    public static final Mod PAUSE = new Mod("pause", "Pause Key", UTILITY, "Another key for the pause menu", -1.0F, -1.0F).key("key", "Key", "PAUSE");

    private static final String[] PERCENT = {"-100%", "-75%", "-50%", "-25%", "0%", "25%", "50%", "75%", "100%", "125%", "150%", "175%", "200%", "250%", "300%"};
    private static final String[] SMALL_PERCENT = {"-50%", "-40%", "-30%", "-20%", "-10%", "-5%", "0%", "5%", "10%", "20%", "30%", "40%", "50%"};
    public static final Mod MOTION_BLUR = new Mod("motionblur", "Motion Blur", VISUAL, "Blurs the picture while it moves", -1.0F, -1.0F)
        .choice("type", "Type", "Classic", "Classic", "Smooth", "Both").choice("strength", "Strength", "50%", "10%", "20%", "30%", "40%", "50%", "60%", "70%", "80%", "85%", "90%", "95%")
        .toggle("even", "Same look at every FPS", true).toggle("screens", "Also behind menus", false);
    public static final Mod VIBRANCE = new Mod("vibrance", "Vibrance", VISUAL, "Stronger or softer colours of the world", -1.0F, -1.0F)
        .choice("vibrance", "Vibrance (pale colours first)", "50%", PERCENT).choice("saturation", "Saturation (all colours)", "0%", PERCENT)
        .choice("contrast", "Contrast", "0%", SMALL_PERCENT).choice("brightness", "Brightness", "0%", SMALL_PERCENT);
    public static final Mod WAYPOINTS = new Mod("waypoints", "Waypoints", UTILITY, "Marks places; the list is under Waypoints in the menu", -1.0F, -1.0F)
        .key("key", "Add a waypoint here", "B").toggle("form", "The key opens the waypoint form", true).choice("size", "Size", "100%", "60%", "80%", "100%", "125%", "150%", "200%")
        .choice("range", "Show up to", "Any distance", "Any distance", "100 m", "250 m", "500 m", "1000 m", "2500 m", "5000 m")
        .toggle("names", "Names", true).toggle("distance", "Distance", true).toggle("background", "Background", true).toggle("death", "Mark your last death", true);

    public static final Mod MINIMAP = new Mod("minimap", "Minimap", UTILITY, "A small map of the world around you; place it in Edit HUD", 1.0F, 0.1F)
        .section("Look").choice("shape", "Shape", "Round", "Round", "Rounded square", "Square").choice("size", "Size", "110 px", "80 px", "95 px", "110 px", "130 px", "150 px", "180 px")
        .choice("zoom", "Zoom", "1.5x", IcecoreMinimap.ZOOMS).choice("angle", "View", "Angled", IcecoreMap.ANGLE_NAMES)
        .choice("facing", "Turning", "Turns with you", "Turns with you", "North at the top").choice("opacity", "Opacity", "100%", "40%", "60%", "80%", "100%")
        .choice("border", "Border", "1 px", "0 px", "1 px", "2 px", "3 px").color("bordercolor", "Border colour", "ffe8f3fb")
        .choice("arrow", "Arrow size", "100%", "70%", "100%", "130%", "170%").color("arrowcolor", "Arrow colour", "ff55b8f5")
        .section("Information").toggle("compass", "N E S W letters", true).toggle("coords", "Coordinates", true).toggle("biome", "Biome", false).toggle("time", "Time in the world", false)
        .section("Shown on the map").toggle("waypoints", "Waypoints", true).toggle("edge", "Far waypoints at the edge", true)
        .toggle("players", "Players", true).toggle("heads", "Player heads", true).choice("headsize", "Player size", "100%", "60%", "80%", "100%", "130%", "160%", "200%").toggle("playernames", "Player names", false).toggle("playeredge", "Far players at the edge", false)
        .toggle("hostile", "Monsters", false).toggle("passive", "Animals", false).toggle("items", "Items on the ground", false)
        .section("Map").toggle("caves", "Cave map underground", true).toggle("night", "Darker at night", true).toggle("grid", "Chunk lines", false)
        .section("Keys").key("key", "Bigger map", "N").choice("large", "Bigger map key", "Switches", "Switches", "While held").key("zoomin", "Zoom in", "ADD").key("zoomout", "Zoom out", "SUBTRACT")
        .toggle("hold", "Hold to zoom", true).key("holdkey", "Hold to zoom key", "Z").choice("holdzoom", "Zoom while held", "3x", IcecoreMinimap.ZOOMS)
        .toggle("holdlarge", "Bigger map while held", true).toggle("holdsmooth", "Smooth hold zoom", true);

    public static final Mod WORLD_MAP = new Mod("worldmap", "World Map", UTILITY, "A big map of everything you have explored", -1.0F, -1.0F)
        .key("key", "Open the map", "M").choice("angle", "View", "Angled", IcecoreMap.ANGLE_NAMES).choice("zoom", "Zoom when opened", "2x", "0.5x", "1x", "2x", "3x", "4x", "6x", "8x")
        .section("Shown on the map").toggle("waypoints", "Waypoints", true).toggle("names", "Waypoint names", true).color("arrowcolor", "Arrow colour", "ff55b8f5")
        .toggle("players", "Players", true).toggle("heads", "Player heads", true).choice("headsize", "Player size", "100%", "60%", "80%", "100%", "130%", "160%", "200%").toggle("playernames", "Player names", true)
        .toggle("hostile", "Monsters", false).toggle("passive", "Animals", false).toggle("items", "Items on the ground", false)
        .toggle("caves", "Cave map underground", true).toggle("night", "Darker at night", false).toggle("grid", "Chunk lines", false);

    public static final Mod TIME = new Mod("timechanger", "Time Changer", VISUAL, "Changes the time of day only for you, on servers too", -1.0F, -1.0F)
        .choice("time", "Time of day", "Noon", IcecoreTime.TIMES).choice("hour", "Chosen hour", "12 h", "0 h", "3 h", "6 h", "9 h", "12 h", "15 h", "18 h", "21 h")
        .choice("speed", "Speed of Moving", "10x", "1x", "2x", "5x", "10x", "25x", "50x", "100x")
        .choice("moon", "Moon", "As in the world", "As in the world", "Full", "Waning gibbous", "Last quarter", "Waning crescent", "New", "Waxing crescent", "First quarter", "Waxing gibbous");

    public static final Mod OUTLINE = new Mod("blockoutline", "Block Outline", VISUAL, "How the block you look at is marked", -1.0F, -1.0F)
        .section("Lines").color("color", "Line colour", "ff8be4ff").choice("opacity", "Line opacity", "100%", "0%", "25%", "40%", "60%", "80%", "100%")
        .choice("width", "Line thickness", "3 px", "1 px", "2 px", "3 px", "4 px", "6 px", "8 px")
        .toggle("rainbow", "Rainbow lines", false).choice("speed", "Rainbow speed", "100%", "25%", "50%", "100%", "200%", "400%").toggle("pulse", "Pulsing lines", false)
        .section("Fill").toggle("fill", "Fill the block", false).color("fillcolor", "Fill colour", "ff55b8f5").choice("fillopacity", "Fill opacity", "25%", "10%", "15%", "25%", "40%", "60%")
        .toggle("fillrainbow", "Rainbow fill", false);

    public static final Mod ISLAND = new Mod("island", "Island", HUD, "The launcher's island: slides down from the top when it has something to say, then hides", -1.0F, -1.0F)
        .choice("size", "Size", "100%", "60%", "80%", "100%", "120%", "150%", "200%")
        .choice("top", "Distance from the top", "8 px", "0 px", "4 px", "8 px", "12 px", "20 px", "32 px", "48 px")
        .toggle("menus", "Also over menus and chat", true)
        .choice("tab", "While the player list (Tab) is open", "See-through", "See-through", "Move aside", "Hide", "Stay as it is").modern();

    public static final Mod CHAT = new Mod("smoothchat", "Smooth Chat", VISUAL, "New chat messages slide in smoothly", -1.0F, -1.0F)
        .choice("speed", "Duration", "180 ms", "100 ms", "140 ms", "180 ms", "250 ms", "350 ms", "500 ms")
        .choice("distance", "Slide distance", "9 px", "3 px", "6 px", "9 px", "14 px", "20 px")
        .choice("curve", "Movement", "Soft end", "Soft end", "Soft start and end", "Even", "Bounce");

    static {
        REACH.range("digits", 0.0F, 5.0F, true);
        FIGHT.range("reset", 1.0F, 600.0F, false);
        DIRECTION.range("width", 60.0F, 800.0F, true);
        for (Mod mod : new Mod[] {CROSSHAIR, ENEMY}) {
            mod.range("size", 1.0F, 100.0F, true).range("height", 1.0F, 100.0F, true).range("gap", 0.0F, 100.0F, true).range("thick", 1.0F, 20.0F, true).range("dot", 1.0F, 40.0F, true);
            mod.range("scale", 10.0F, 1000.0F, false).range("speed", 1.0F, 1000.0F, false).range("opacity", 1.0F, 100.0F, false);
            mod.range("outlinesize", 1.0F, 10.0F, true).range("outlineopacity", 1.0F, 100.0F, false).range("x", -500.0F, 500.0F, false).range("y", -500.0F, 500.0F, false);
        }
        CROSSHAIR.range("spread", 1.0F, 50.0F, true);
        ZOOM.range("amount", 1.0F, 100.0F, false);
        SWING.range("width", 20.0F, 400.0F, true);
        SWAP.range("height", 0.0F, 100.0F, false);
        SWAP.range("delay", 1.0F, 40.0F, true);
        SWAP.range("random", 0.0F, 20.0F, true);
        HITBOXES.range("width", 1.0F, 20.0F, true);
        GAPPLE.range("health", 0.0F, 40.0F, false);
        GAPPLE.range("food", 0.0F, 20.0F, false);
        ALERTS.range("foodat", 0.0F, 20.0F, false);
        ALERTS.range("pearlsat", 1.0F, 999.0F, true);
        ALERTS.range("windat", 1.0F, 999.0F, true);
        FIGHT_CAM.range("distance", 1.0F, 4.0F, false);
        FIGHT_CAM.range("time", 1.0F, 120.0F, false);
        RANGE_PING.range("from", 0.0F, 10.0F, false);
        RANGE_PING.range("to", 0.0F, 10.0F, false);
        PITCH.range("from", -90.0F, 90.0F, false);
        PITCH.range("to", -90.0F, 90.0F, false);
        MOTION_BLUR.range("strength", 0.0F, 100.0F, false);
        VIBRANCE.range("vibrance", -100.0F, 500.0F, false);
        VIBRANCE.range("saturation", -100.0F, 500.0F, false);
        VIBRANCE.range("contrast", -100.0F, 100.0F, false);
        VIBRANCE.range("brightness", -100.0F, 100.0F, false);
        WAYPOINTS.range("size", 10.0F, 500.0F, false);
        WAYPOINTS.range("range", 1.0F, 100000.0F, true);
        MINIMAP.range("size", 50.0F, 400.0F, true);
        MINIMAP.range("zoom", 0.25F, 12.0F, false);
        MINIMAP.range("holdzoom", 0.25F, 12.0F, false);
        MINIMAP.range("opacity", 10.0F, 100.0F, true);
        MINIMAP.range("border", 0.0F, 8.0F, true);
        MINIMAP.range("arrow", 30.0F, 400.0F, true);
        WORLD_MAP.range("zoom", 0.25F, 16.0F, false);
        TIME.range("hour", 0.0F, 24.0F, false);
        TIME.range("speed", 0.1F, 1000.0F, false);
        OUTLINE.range("opacity", 0.0F, 100.0F, true);
        OUTLINE.range("width", 0.5F, 20.0F, false);
        OUTLINE.range("speed", 5.0F, 1000.0F, true);
        OUTLINE.range("fillopacity", 1.0F, 100.0F, true);
        MINIMAP.range("headsize", 20.0F, 400.0F, true);
        WORLD_MAP.range("headsize", 20.0F, 400.0F, true);
        CHAT.range("speed", 20.0F, 2000.0F, true);
        ISLAND.range("size", 30.0F, 300.0F, true);
        ISLAND.range("top", 0.0F, 200.0F, true);
        CHAT.range("distance", 1.0F, 100.0F, true);
        for (Mod mod : ALL) {
            for (String key : new String[] {"bgopacity", "textopacity"}) if (mod.find(key) != null) mod.range(key, 0.0F, 100.0F, true);
            if (mod.find("padding") != null) mod.range("padding", 0.0F, 30.0F, true);
        }
        for (Mod mod : new Mod[] {ISLAND, PLAYER_LIST, CHAT, WAYPOINTS, FPS, CPS, KEYS, PING, ARMOR, EFFECTS, SPRINT, GROUP_TAGS}) mod.enabled = true;
    }

    private static File file;
    static final ExecutorService SAVER = Executors.newSingleThreadExecutor(task -> {
        Thread thread = new Thread(task, "ICECORE mods saver");
        thread.setDaemon(true);
        return thread;
    });

    public static void load(File configDirectory) {
        file = new File(configDirectory, "icecore-mods.properties");
        IcecoreWaypoints.load(configDirectory);
        IcecoreCrosshair.load(configDirectory);
        IcecoreProfiles.load(configDirectory);
        if (!file.isFile()) return;
        Properties values = new Properties();
        try (FileInputStream input = new FileInputStream(file)) {
            values.load(input);
        } catch (Exception ignored) {
            return;
        }
        read(values);
    }

    /** Takes over every setting that is listed; the others keep what they are. */
    static void read(Map<?, ?> given) {
        Properties values = new Properties();
        values.putAll(given);
        for (Mod mod : ALL) {
            mod.enabled = Boolean.parseBoolean(values.getProperty(mod.id + ".enabled", Boolean.toString(mod.enabled)));
            if (mod.hud) {
                mod.x = number(values, mod.id + ".x", mod.x, 0.0F, 1.0F);
                mod.y = number(values, mod.id + ".y", mod.y, 0.0F, 1.0F);
                mod.scale = number(values, mod.id + ".scale", mod.scale, 0.5F, 3.0F);
            }
            for (Setting setting : mod.settings) if (setting.type != SECTION) setting.set(values.getProperty(mod.id + "." + setting.id));
        }
    }

    static File directory() {
        return file == null ? null : file.getParentFile();
    }

    private static float number(Properties values, String key, float fallback, float minimum, float maximum) {
        try {
            float value = Float.parseFloat(values.getProperty(key, "").trim());
            return value >= minimum && value <= maximum ? value : fallback;
        } catch (NumberFormatException ignored) {
            return fallback;
        }
    }

    static void write(Map<String, String> values) {
        for (Mod mod : ALL) {
            values.put(mod.id + ".enabled", Boolean.toString(mod.enabled));
            if (mod.hud) {
                values.put(mod.id + ".x", Float.toString(mod.x));
                values.put(mod.id + ".y", Float.toString(mod.y));
                values.put(mod.id + ".scale", Float.toString(mod.scale));
            }
            for (Setting setting : mod.settings) if (setting.type != SECTION) values.put(mod.id + "." + setting.id, setting.value);
        }
    }

    public static void save() {
        if (file == null) return;
        final Properties values = new Properties();
        Map<String, String> all = new java.util.HashMap<String, String>();
        write(all);
        values.putAll(all);
        final File target = file;
        SAVER.execute(() -> {
            File parent = target.getParentFile();
            if (parent != null && !parent.isDirectory() && !parent.mkdirs()) return;
            try (FileOutputStream output = new FileOutputStream(target)) {
                values.store(output, "ICECORE mods");
            } catch (Exception ignored) {
            }
        });
    }

    private IcecoreMods() {
    }
}
