package dev.icecore.client.mods;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** The simple values (on/off, numbers, texts) of another mod's config file. Only the value itself is replaced, the rest stays as it was. */
final class IcecoreConfigFile {
    static final int BOOLEAN = 0;
    static final int NUMBER = 1;
    static final int TEXT = 2;
    private static final String VALUE = "(true|false|-?\\d+(?:\\.\\d+)?(?:[eE][+-]?\\d+)?|\"(?:[^\"\\\\]|\\\\.)*\")";
    private static final Pattern JSON = Pattern.compile("^\\s*(?:\"((?:[^\"\\\\]|\\\\.)+)\"|([A-Za-z_][\\w$-]*))\\s*:\\s*" + VALUE + "\\s*,?\\s*(?://.*)?$");
    private static final Pattern JSON_GROUP = Pattern.compile("^\\s*\"?([^\"{}\\[\\]:]+)\"?\\s*:\\s*[{\\[]\\s*$");
    private static final Pattern TOML = Pattern.compile("^\\s*([\\w.\"' -]+?)\\s*=\\s*" + VALUE + "\\s*(?:#.*)?$");
    private static final Pattern FORGE = Pattern.compile("^\\s*([BIDS]):(\"[^\"]+\"|[^=\"]+)=(.*)$");
    private static final Pattern PLAIN = Pattern.compile("^\\s*([^#!=:\\s][^=:]*?)\\s*[=:]\\s*(.*)$");

    static final class Entry {
        final IcecoreConfigFile file;
        final String group;
        final String label;
        final int type;
        private final int line;
        private final int start;
        private int end;
        private final boolean quoted;
        String value;

        private Entry(IcecoreConfigFile file, String group, String label, int type, int line, int start, int end, boolean quoted, String value) {
            this.file = file;
            this.group = group;
            this.label = label;
            this.type = type;
            this.line = line;
            this.start = start;
            this.end = end;
            this.quoted = quoted;
            this.value = value;
        }

        /** False when the value does not fit or the file could not be written. */
        boolean set(String next) {
            if (type == BOOLEAN && !next.equals("true") && !next.equals("false")) return false;
            if (type == NUMBER && !next.matches(value.matches("-?\\d+") ? "-?\\d{1,18}" : "-?\\d+(\\.\\d+)?([eE][+-]?\\d+)?")) return false;
            return next.indexOf('\n') < 0 && next.indexOf('\r') < 0 && file.write(this, next);
        }
    }

    final String name;
    final List<Entry> entries = new ArrayList<Entry>();
    private final Path path;
    private final List<String> lines = new ArrayList<String>();
    private final boolean windows;
    private long read;

    private IcecoreConfigFile(Path path, String name) throws IOException {
        this.path = path;
        this.name = name;
        read = Files.getLastModifiedTime(path).toMillis();
        byte[] bytes = Files.readAllBytes(path);
        String text = new String(bytes, StandardCharsets.UTF_8);
        // A file in another encoding would be damaged by writing it back.
        if (!java.util.Arrays.equals(bytes, text.getBytes(StandardCharsets.UTF_8))) throw new IOException("Not UTF-8");
        windows = text.contains("\r\n");
        Collections.addAll(lines, text.replace("\r\n", "\n").split("\n", -1));
        parse(name.substring(name.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT));
    }

    private void parse(String type) {
        boolean json = type.startsWith("json");
        List<String> groups = new ArrayList<String>();
        String section = "";
        boolean comment = false;
        boolean array = false;
        for (int index = 0; index < lines.size(); index++) {
            String line = lines.get(index);
            String plain = line.trim();
            if (comment) {
                comment = !plain.contains("*/");
                continue;
            }
            if (json && plain.startsWith("/*")) {
                comment = !plain.contains("*/");
                continue;
            }
            if (plain.isEmpty() || plain.startsWith("//") || plain.startsWith("#") || plain.startsWith("!")) continue;
            if (json) {
                Matcher matcher = JSON.matcher(line);
                if (matcher.matches()) {
                    add(String.join(" > ", groups), matcher.group(1) != null ? matcher.group(1) : matcher.group(2), index, matcher.start(3), matcher.group(3));
                    continue;
                }
                Matcher group = JSON_GROUP.matcher(line);
                if (group.matches()) groups.add(group.group(1).trim());
                else if ((plain.startsWith("}") || plain.startsWith("]")) && !groups.isEmpty()) groups.remove(groups.size() - 1);
                else if ((plain.equals("{") || plain.equals("[")) && !groups.isEmpty()) groups.add("...");
            } else if (type.equals("toml")) {
                if (array) {
                    array = !plain.endsWith("]");
                    continue;
                }
                if (plain.startsWith("[")) {
                    section = plain.replaceAll("#.*", "").replaceAll("[\\[\\]\"]", "").trim();
                    continue;
                }
                Matcher matcher = TOML.matcher(line);
                if (matcher.matches()) add(section, matcher.group(1), index, matcher.start(2), matcher.group(2));
                else array = plain.contains("[") && !plain.contains("]");
            } else if (type.equals("cfg")) {
                Matcher matcher = FORGE.matcher(line);
                if (matcher.matches()) {
                    String kind = matcher.group(1);
                    entries.add(new Entry(this, String.join(" > ", groups), matcher.group(2).replace("\"", ""), kind.equals("B") ? BOOLEAN : kind.equals("S") ? TEXT : NUMBER,
                        index, matcher.start(3), line.length(), false, matcher.group(3)));
                } else if (plain.endsWith("{")) {
                    groups.add(plain.substring(0, plain.length() - 1).replace("\"", "").trim());
                } else if (plain.equals("}") && !groups.isEmpty()) {
                    groups.remove(groups.size() - 1);
                }
            } else {
                Matcher matcher = PLAIN.matcher(line);
                if (!matcher.matches()) continue;
                String value = matcher.group(2);
                int kind = value.equals("true") || value.equals("false") ? BOOLEAN : value.matches("-?\\d+(\\.\\d+)?") ? NUMBER : TEXT;
                entries.add(new Entry(this, "", matcher.group(1), kind, index, matcher.start(2), line.length(), false, value));
            }
        }
    }

    private void add(String group, String label, int line, int start, String raw) {
        boolean quoted = raw.startsWith("\"");
        // Texts with special characters in them are left alone.
        if (quoted && raw.indexOf('\\') >= 0) return;
        int type = quoted ? TEXT : raw.equals("true") || raw.equals("false") ? BOOLEAN : NUMBER;
        entries.add(new Entry(this, group, label.replace("\"", ""), type, line, quoted ? start + 1 : start, start + raw.length() - (quoted ? 1 : 0), quoted,
            quoted ? raw.substring(1, raw.length() - 1) : raw));
    }

    private boolean write(Entry entry, String next) {
        if (entry.quoted && (next.indexOf('"') >= 0 || next.indexOf('\\') >= 0)) return false;
        String old = lines.get(entry.line);
        try {
            // Somebody else wrote it in the meantime: their version must not be lost.
            if (Files.getLastModifiedTime(path).toMillis() != read) return false;
            lines.set(entry.line, old.substring(0, entry.start) + next + old.substring(entry.end));
            Path fresh = Files.createTempFile(path.toAbsolutePath().getParent(), "icecore", ".tmp");
            try {
                Files.write(fresh, String.join(windows ? "\r\n" : "\n", lines).getBytes(StandardCharsets.UTF_8));
                Files.move(fresh, path, StandardCopyOption.REPLACE_EXISTING);
            } finally {
                Files.deleteIfExists(fresh);
            }
            read = Files.getLastModifiedTime(path).toMillis();
            entry.end = entry.start + next.length();
            entry.value = next;
            return true;
        } catch (IOException ignored) {
            lines.set(entry.line, old);
            return false;
        }
    }

    /** All config files that belong to a mod, found by their names. */
    static List<IcecoreConfigFile> of(File directory, String id) {
        List<IcecoreConfigFile> result = new ArrayList<IcecoreConfigFile>();
        File[] files = directory == null ? null : directory.listFiles();
        if (files == null) return result;
        String wanted = plain(id);
        for (File file : files) {
            String own = file.isDirectory() ? file.getName() : stem(file.getName());
            // "sodium-options.json" belongs to "sodium", "sodiumextra.json" does not.
            boolean longer = own.length() > id.length() && own.regionMatches(true, 0, id, 0, id.length()) && !Character.isLetterOrDigit(own.charAt(id.length()));
            if (plain(own).equals(wanted) || longer && !own.equalsIgnoreCase("icecore-mods")) collect(file, file.getName(), 0, result);
        }
        return result;
    }

    private static void collect(File file, String name, int depth, List<IcecoreConfigFile> result) {
        if (file.isDirectory()) {
            File[] inside = depth < 3 ? file.listFiles() : null;
            if (inside != null) for (File child : inside) collect(child, name + "/" + child.getName(), depth + 1, result);
            return;
        }
        if (result.size() >= 24 || file.length() > 400000L || !file.getName().toLowerCase(Locale.ROOT).matches(".*\\.(json|json5|toml|cfg|properties|conf|txt)")) return;
        try {
            IcecoreConfigFile config = new IcecoreConfigFile(file.toPath(), name);
            if (!config.entries.isEmpty()) result.add(config);
        } catch (IOException | RuntimeException ignored) {
            // Not readable; simply not shown.
        }
    }

    /** Puts a value back when the mod overwrote it with the one from before. */
    static void restore(File directory, String id, String file, String group, String label, int number, String before, String wanted) {
        for (IcecoreConfigFile config : of(directory, id)) {
            if (!config.name.equals(file)) continue;
            Entry entry = config.find(group, label, number);
            if (entry != null && entry.value.equals(before)) entry.set(wanted);
        }
    }

    private Entry find(String group, String label, int number) {
        for (Entry entry : entries) if (entry.group.equals(group) && entry.label.equals(label) && number-- == 0) return entry;
        return null;
    }

    /** Which one of the values with the same name this is. */
    int number(Entry wanted) {
        int number = 0;
        for (Entry entry : entries) {
            if (entry == wanted) break;
            if (entry.group.equals(wanted.group) && entry.label.equals(wanted.label)) number++;
        }
        return number;
    }

    private static String stem(String name) {
        int dot = name.indexOf('.');
        return dot <= 0 ? name : name.substring(0, dot);
    }

    private static String plain(String name) {
        return name.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]", "");
    }
}
