package dev.icecore.client.fabric;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;

public final class IcecoreFabricSpotify {
    private static final String BASE_URL = System.getProperty("icecore.bridge", "");
    private static final String TOKEN = System.getProperty("icecore.bridgeToken", "");

    public static String status() throws IOException {
        return request("/api/spotify/status", "GET");
    }

    public static String command(String action) throws IOException {
        if (!"toggle".equals(action) && !"previous".equals(action) && !"next".equals(action)) {
            throw new IOException("Unknown Spotify control.");
        }
        return request("/api/spotify/" + action, "POST");
    }

    public static String lyrics(String track, String artist, String album, long durationMs) throws IOException {
        String query = "?track=" + encode(track) + "&artist=" + encode(artist)
            + "&album=" + encode(album) + "&durationMs=" + durationMs;
        return request("/api/lyrics" + query, "GET");
    }

    private static String encode(String value) throws IOException {
        return URLEncoder.encode(value == null ? "" : value, "UTF-8");
    }

    private static String request(String path, String method) throws IOException {
        if (BASE_URL.isEmpty() || TOKEN.isEmpty()) throw new IOException("The ICECORE Spotify bridge was not provided to this game. Launch this profile from ICECORE Launcher.");
        HttpURLConnection connection = (HttpURLConnection) new URL(BASE_URL + path).openConnection();
        connection.setRequestMethod(method);
        connection.setConnectTimeout(2000);
        connection.setReadTimeout(30000);
        connection.setRequestProperty("Authorization", "Bearer " + TOKEN);
        if ("POST".equals(method)) {
            connection.setDoOutput(true);
            try (OutputStream output = connection.getOutputStream()) {
                output.write(new byte[0]);
            }
        }
        int status = connection.getResponseCode();
        InputStream stream = status >= 400 ? connection.getErrorStream() : connection.getInputStream();
        String response = "";
        if (stream != null) {
            try (InputStream input = stream; ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[1024];
                int count;
                while ((count = input.read(buffer)) != -1) {
                    if (output.size() + count > 8192) break;
                    output.write(buffer, 0, count);
                }
                response = new String(output.toByteArray(), "UTF-8");
            }
        }
        connection.disconnect();
        if (status != 200 && status != 202) {
            try {
                JsonObject error = new JsonParser().parse(response).getAsJsonObject();
                if (error.has("error")) throw new IOException(error.get("error").getAsString());
            } catch (IllegalStateException | UnsupportedOperationException ignored) {
            }
            throw new IOException("Spotify bridge request failed (HTTP " + status + ").");
        }
        return response;
    }

    private IcecoreFabricSpotify() {
    }
}
