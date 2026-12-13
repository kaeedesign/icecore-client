package dev.icecore.client;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public final class IcecoreLyrics {
    private static final Pattern TIMESTAMP = Pattern.compile("\\[(\\d{1,2}):(\\d{2})(?:\\.(\\d{1,3}))?\\]");
    private static final List<Line> LINES = new ArrayList<Line>();
    private static long startedAt;

    public static void load(File file) throws Exception {
        if (!file.isFile() || file.length() > 1024 * 1024) throw new Exception("Choose an LRC file smaller than 1 MB.");
        List<Line> parsed = new ArrayList<Line>();
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(new FileInputStream(file), StandardCharsets.UTF_8))) {
            String text;
            while ((text = reader.readLine()) != null) {
                Matcher matcher = TIMESTAMP.matcher(text);
                int firstEnd = 0;
                List<Long> timestamps = new ArrayList<Long>();
                while (matcher.find()) {
                    int minutes = Integer.parseInt(matcher.group(1));
                    int seconds = Integer.parseInt(matcher.group(2));
                    String fraction = matcher.group(3);
                    int milliseconds = fraction == null ? 0 : Integer.parseInt((fraction + "00").substring(0, 3));
                    timestamps.add((minutes * 60L + seconds) * 1000L + milliseconds);
                    firstEnd = matcher.end();
                }
                if (timestamps.isEmpty()) continue;
                String lyric = text.substring(firstEnd).trim();
                if (lyric.isEmpty()) continue;
                for (Long timestamp : timestamps) parsed.add(new Line(timestamp, lyric));
            }
        }
        Collections.sort(parsed, new Comparator<Line>() {
            @Override
            public int compare(Line first, Line second) {
                return Long.compare(first.time, second.time);
            }
        });
        synchronized (LINES) {
            LINES.clear();
            LINES.addAll(parsed);
        }
        startedAt = System.currentTimeMillis();
    }

    public static String currentLine() {
        if (!IcecoreSettings.lyricsEnabled) return "";
        long elapsed = System.currentTimeMillis() - startedAt;
        synchronized (LINES) {
            String current = "";
            for (Line line : LINES) {
                if (line.time > elapsed) break;
                current = line.text;
            }
            return current;
        }
    }

    public static boolean hasLyrics() {
        synchronized (LINES) {
            return !LINES.isEmpty();
        }
    }

    private static final class Line {
        private final long time;
        private final String text;

        private Line(long time, String text) {
            this.time = time;
            this.text = text;
        }
    }

    private IcecoreLyrics() {
    }
}