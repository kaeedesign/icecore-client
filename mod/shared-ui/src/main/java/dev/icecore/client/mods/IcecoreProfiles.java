package dev.icecore.client.mods;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Properties;
import java.util.TreeMap;

/** Sets of mods with all their settings, kept in config/icecore-profiles.properties. Changes belong to the profile in use. */
public final class IcecoreProfiles {
    public static final int MOST = 40;

    static final class Profile {
        String name;
        int color;
        /** What every mod is set to; for the profile in use this is only as new as the last capture. */
        Map<String, String> values = new TreeMap<String, String>();

        Profile(String name, int color) {
            this.name = name;
            this.color = color;
        }

        boolean on(String key) {
            return "true".equals(values.get(key));
        }
    }

    static final List<Profile> ALL = new ArrayList<Profile>();
    static Profile active;
    private static File file;
    private static String[] features = {};
    private static IcecoreModsPage.Features states;

    /** The switches that are not mods; the one for the menu itself stays out of it. */
    public static void features(String[] names, IcecoreModsPage.Features value) {
        features = names;
        states = value;
    }

    /** Keys and names of everything that can be switched. */
    static List<String[]> switches() {
        List<String[]> result = new ArrayList<String[]>();
        for (IcecoreMods.Mod mod : IcecoreMods.ALL) if (mod.available()) result.add(new String[] {mod.id + ".enabled", mod.name});
        for (int index = 0; index < features.length; index++) if (part(index)) result.add(new String[] {key(index), features[index]});
        return result;
    }

    private static boolean part(int index) {
        return states.switches(index) && !features[index].equals("Client menu");
    }

    private static String key(int index) {
        return "feature." + features[index].replace(' ', '_');
    }

    static void load(File directory) {
        file = new File(directory, "icecore-profiles.properties");
        ALL.clear();
        active = null;
        Properties values = new Properties();
        if (file.isFile()) {
            try (FileInputStream input = new FileInputStream(file)) {
                values.load(input);
            } catch (Exception ignored) {
                values.clear();
            }
        }
        for (int index = 0; index < MOST; index++) {
            String start = index + ".";
            String name = values.getProperty(start + "name");
            if (name == null) break;
            Profile profile = new Profile(name, IcecoreWaypointEditor.PALETTE[index % 10]);
            try {
                profile.color = (int) Long.parseLong(values.getProperty(start + "color", ""), 16);
            } catch (NumberFormatException ignored) {
                // Keeps the colour from the palette.
            }
            start += "v.";
            for (String key : values.stringPropertyNames()) if (key.startsWith(start)) profile.values.put(key.substring(start.length()), values.getProperty(key));
            ALL.add(profile);
            if (Integer.toString(index).equals(values.getProperty("active"))) active = profile;
        }
        if (ALL.isEmpty()) ALL.add(new Profile("Default", 0xFF1193FF));
        if (active == null) active = ALL.get(0);
    }

    /** Takes over what is set right now into the profile in use. */
    static void capture() {
        Map<String, String> values = active.values;
        IcecoreMods.write(values);
        for (int index = 0; index < features.length; index++) if (part(index)) values.put(key(index), Boolean.toString(states.on(index)));
    }

    /** Switches to a profile; changes made so far stay in the one before. */
    static void use(Profile profile) {
        if (profile == active) return;
        capture();
        active = profile;
        apply();
        save();
    }

    /** Sets everything to what the profile in use says. */
    static void apply() {
        IcecoreMods.read(active.values);
        for (int index = 0; index < features.length; index++) {
            String wanted = part(index) ? active.values.get(key(index)) : null;
            if (wanted != null && states.on(index) != Boolean.parseBoolean(wanted)) states.flip(index);
        }
        IcecoreMods.save();
    }

    static void flip(Profile profile, String key) {
        if (profile == active) capture();
        profile.values.put(key, Boolean.toString(!profile.on(key)));
        if (profile == active) apply();
        save();
    }

    static void all(Profile profile, boolean on) {
        if (profile == active) capture();
        for (String[] one : switches()) profile.values.put(one[0], Boolean.toString(on));
        if (profile == active) apply();
        save();
    }

    /** A new profile with the settings of another one; with "off" all mods start switched off. */
    static Profile add(Profile from, String name, boolean off) {
        if (ALL.size() >= MOST) return null;
        capture();
        Profile profile = new Profile(free(name), IcecoreWaypointEditor.PALETTE[(ALL.size() * 3 + 5) % 10]);
        profile.values.putAll(from.values);
        if (off) for (String[] one : switches()) profile.values.put(one[0], "false");
        ALL.add(profile);
        save();
        return profile;
    }

    private static String free(String name) {
        for (int number = 1; ; number++) {
            String result = number == 1 ? name : name + " " + number;
            boolean taken = false;
            for (Profile profile : ALL) taken |= profile.name.equalsIgnoreCase(result);
            if (!taken) return result;
        }
    }

    /** The one in use stays. */
    static void remove(Profile profile) {
        if (profile == active) return;
        ALL.remove(profile);
        save();
    }

    static void save() {
        if (file == null) return;
        final Properties values = new Properties();
        for (int index = 0; index < ALL.size(); index++) {
            Profile profile = ALL.get(index);
            values.setProperty(index + ".name", profile.name);
            values.setProperty(index + ".color", String.format("%08x", profile.color));
            for (Map.Entry<String, String> entry : profile.values.entrySet()) values.setProperty(index + ".v." + entry.getKey(), entry.getValue());
        }
        values.setProperty("active", Integer.toString(ALL.indexOf(active)));
        final File target = file;
        IcecoreMods.SAVER.execute(() -> {
            File parent = target.getParentFile();
            if (parent != null && !parent.isDirectory() && !parent.mkdirs()) return;
            File part = new File(parent, target.getName() + ".part");
            try {
                try (FileOutputStream output = new FileOutputStream(part)) {
                    values.store(output, "ICECORE profiles");
                }
                java.nio.file.Files.move(part.toPath(), target.toPath(), java.nio.file.StandardCopyOption.REPLACE_EXISTING);
            } catch (Exception ignored) {
                // Tried again with the next change.
            }
        });
    }

    private IcecoreProfiles() {
    }
}
