package dev.icecore.client.ui;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;

/** Asks the launcher that started the game. Never call this on the game's own thread. */
final class IcecoreLink {
    private static final String BASE_URL = System.getProperty("icecore.bridge", "");
    private static final String TOKEN = System.getProperty("icecore.bridgeToken", "");
    private static final int LIMIT = 8 * 1024 * 1024;

    static boolean available() {
        return !BASE_URL.isEmpty() && !TOKEN.isEmpty();
    }

    static String encode(String value) throws IOException {
        return URLEncoder.encode(value, "UTF-8");
    }

    static String string(JsonObject object, String key) {
        return object.has(key) && object.get(key).isJsonPrimitive() ? object.get(key).getAsString() : "";
    }

    static JsonObject request(String method, String path) throws IOException {
        if (!available()) throw new IOException("Start the game from IceCore Client to use this.");
        HttpURLConnection connection = (HttpURLConnection) new URL(BASE_URL + path).openConnection();
        try {
            connection.setRequestMethod(method);
            connection.setConnectTimeout(2000);
            connection.setReadTimeout(30000);
            connection.setRequestProperty("Authorization", "Bearer " + TOKEN);
            if (method.equals("POST")) {
                connection.setDoOutput(true);
                connection.getOutputStream().close();
            }
            int status = connection.getResponseCode();
            JsonObject answer = read(status >= 400 ? connection.getErrorStream() : connection.getInputStream());
            if (status == 200) return answer;
            String error = string(answer, "error");
            throw new IOException(error.isEmpty() ? "The launcher did not answer (HTTP " + status + ")." : error);
        } finally {
            connection.disconnect();
        }
    }

    private static JsonObject read(InputStream stream) throws IOException {
        if (stream == null) return new JsonObject();
        try (InputStream input = stream; ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192];
            int count;
            while ((count = input.read(buffer)) != -1) {
                if (output.size() + count > LIMIT) throw new IOException("The launcher's answer is too large.");
                output.write(buffer, 0, count);
            }
            try {
                return new JsonParser().parse(new String(output.toByteArray(), "UTF-8")).getAsJsonObject();
            } catch (RuntimeException notJson) {
                return new JsonObject();
            }
        }
    }

    private IcecoreLink() {
    }
}
