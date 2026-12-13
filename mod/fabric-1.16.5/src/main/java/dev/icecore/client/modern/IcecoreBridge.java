package dev.icecore.client.modern;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

/** HTTP client for the launcher's local bridge (Spotify, lyrics and the skin library). */
public final class IcecoreBridge {
    private static final String BASE_URL = System.getProperty("icecore.bridge", "");
    private static final String TOKEN = System.getProperty("icecore.bridgeToken", "");

    public static boolean available() {
        return !BASE_URL.isEmpty() && !TOKEN.isEmpty();
    }

    public static String get(String path) throws IOException {
        return request(path, "GET", null, null, 4 * 1024 * 1024);
    }

    public static String post(String path, byte[] body, String contentType) throws IOException {
        return request(path, "POST", body, contentType, 16 * 1024 * 1024);
    }

    public static JsonObject json(String text) {
        return new JsonParser().parse(text).getAsJsonObject();
    }

    public static String encode(String value) {
        try {
            return URLEncoder.encode(value == null ? "" : value, "UTF-8");
        } catch (java.io.UnsupportedEncodingException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    public static String string(JsonObject object, String key) {
        return object.has(key) && !object.get(key).isJsonNull() ? object.get(key).getAsString() : "";
    }

    public static boolean bool(JsonObject object, String key) {
        try {
            return object.has(key) && !object.get(key).isJsonNull() && object.get(key).getAsBoolean();
        } catch (RuntimeException ignored) {
            return false;
        }
    }

    public static long number(JsonObject object, String key) {
        try {
            return object.has(key) && !object.get(key).isJsonNull() ? object.get(key).getAsLong() : 0L;
        } catch (RuntimeException ignored) {
            return 0L;
        }
    }

    private static String request(String path, String method, byte[] body, String contentType, int limit) throws IOException {
        if (!available()) throw new IOException("Launch the game from ICECORE Launcher to use this.");
        HttpURLConnection connection = (HttpURLConnection) URI.create(BASE_URL + path).toURL().openConnection();
        try {
            connection.setRequestMethod(method);
            connection.setConnectTimeout(2000);
            connection.setReadTimeout(30000);
            connection.setRequestProperty("Authorization", "Bearer " + TOKEN);
            if ("POST".equals(method)) {
                connection.setDoOutput(true);
                if (contentType != null) connection.setRequestProperty("Content-Type", contentType);
                try (OutputStream output = connection.getOutputStream()) {
                    output.write(body == null ? new byte[0] : body);
                }
            }
            int status = connection.getResponseCode();
            InputStream stream = status >= 400 ? connection.getErrorStream() : connection.getInputStream();
            String text = "";
            if (stream != null) {
                try (InputStream input = stream; ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                    byte[] buffer = new byte[8192];
                    int count;
                    while ((count = input.read(buffer)) != -1) {
                        if (output.size() + count > limit) throw new IOException("Launcher bridge response is too large.");
                        output.write(buffer, 0, count);
                    }
                    text = new String(output.toByteArray(), StandardCharsets.UTF_8);
                }
            }
            if (status != 200 && status != 202) {
                String message = null;
                try {
                    JsonObject error = json(text);
                    if (error.has("error")) message = error.get("error").getAsString();
                } catch (RuntimeException ignored) {
                }
                throw new IOException(message != null ? message : "Launcher bridge request failed (HTTP " + status + ").");
            }
            return text;
        } finally {
            connection.disconnect();
        }
    }

    private IcecoreBridge() {
    }
}
