package dev.icecore.client.media;

import java.io.File;
import java.io.IOException;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/** The chat buttons shown after a screenshot. The launcher does the work: clipboard and gallery. */
public final class IcecoreScreenshots {
    private static final String BASE_URL = System.getProperty("icecore.bridge", "");
    private static final String TOKEN = System.getProperty("icecore.bridgeToken", "");
    /** Random for every game start, so a server cannot send chat text that triggers these buttons. */
    private static final String PREFIX = "icecore-" + UUID.randomUUID() + " ";
    private static final List<File> FILES = new ArrayList<File>();

    /** Shows a short result message in the game's chat. May be called from any thread. */
    public interface Feedback {
        void show(String message);
    }

    public static boolean available() {
        return !BASE_URL.isEmpty() && !TOKEN.isEmpty();
    }

    public static synchronized int register(File file) {
        FILES.add(file.getAbsoluteFile());
        return FILES.size() - 1;
    }

    public static String copyCommand(int id) {
        return "/" + PREFIX + "copy " + id;
    }

    public static String openCommand(int id) {
        return "/" + PREFIX + "open " + id;
    }

    /** Returns whether the command belongs to one of our buttons and so must not reach the server. */
    public static boolean handle(String command, final Feedback feedback) {
        if (command == null) return false;
        String text = command.startsWith("/") ? command.substring(1) : command;
        if (!text.startsWith(PREFIX)) return false;
        String[] parts = text.substring(PREFIX.length()).split(" ");
        final File file;
        synchronized (IcecoreScreenshots.class) {
            file = FILES.get(Integer.parseInt(parts[1]));
        }
        final boolean copy = "copy".equals(parts[0]);
        Thread thread = new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    post((copy ? "/api/screenshots/copy" : "/api/screenshots/open") + "?path=" + URLEncoder.encode(file.getPath(), "UTF-8"));
                    if (copy) feedback.show("Screenshot copied to clipboard.");
                } catch (IOException exception) {
                    System.out.println("[ICECORE] screenshot button failed: " + exception);
                    feedback.show("HTTP 404".equals(exception.getMessage())
                        ? "Close the game and restart ICECORE Launcher to use this button."
                        : "Could not reach the launcher for this screenshot.");
                }
            }
        }, "ICECORE screenshot");
        thread.setDaemon(true);
        thread.start();
        return true;
    }

    private static void post(String path) throws IOException {
        HttpURLConnection connection = (HttpURLConnection) new URL(BASE_URL + path).openConnection();
        try {
            connection.setRequestMethod("POST");
            connection.setConnectTimeout(2000);
            connection.setReadTimeout(15000);
            connection.setRequestProperty("Authorization", "Bearer " + TOKEN);
            connection.setDoOutput(true);
            connection.getOutputStream().close();
            int status = connection.getResponseCode();
            if (status != 200) throw new IOException("HTTP " + status);
        } finally {
            connection.disconnect();
        }
    }

    private IcecoreScreenshots() {
    }
}
