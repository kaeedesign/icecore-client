package dev.icecore.client;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

public final class IcecoreBridge {
    private static final String BASE_URL = System.getProperty("icecore.bridge", "");
    private static final String TOKEN = System.getProperty("icecore.bridgeToken", "");

    public static boolean isAvailable() {
        return !BASE_URL.isEmpty() && !TOKEN.isEmpty();
    }

    public static void uploadSkin(BufferedImage image, String variant) throws IOException {
        if (!isAvailable()) throw new IOException("Launch this instance from ICECORE Launcher to apply a skin.");
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        if (!ImageIO.write(image, "png", bytes)) throw new IOException("Could not encode the edited skin.");
        HttpURLConnection connection = open("/api/skin", "POST");
        connection.setRequestProperty("Content-Type", "image/png");
        connection.setRequestProperty("X-Icecore-Variant", variant);
        connection.setDoOutput(true);
        try (OutputStream output = connection.getOutputStream()) {
            bytes.writeTo(output);
        }
        checkResponse(connection);
        connection.disconnect();
    }

    public static String spotifySnapshot() throws IOException {
        if (!isAvailable()) throw new IOException("Open this instance from ICECORE Launcher.");
        HttpURLConnection connection = open("/api/spotify/status", "GET");
        int status = connection.getResponseCode();
        String response = readResponse(connection, status);
        connection.disconnect();
        if (status != 200) throw new IOException(errorMessage(response));
        return response;
    }

    public static String spotifyCommand(String command) throws IOException {
        if (!isAvailable()) throw new IOException("Open this instance from ICECORE Launcher.");
        String path;
        if ("toggle".equals(command)) path = "/api/spotify/toggle";
        else if ("previous".equals(command)) path = "/api/spotify/previous";
        else if ("next".equals(command)) path = "/api/spotify/next";
        else throw new IOException("Unknown Spotify control.");
        HttpURLConnection connection = open(path, "POST");
        connection.setDoOutput(true);
        try (OutputStream output = connection.getOutputStream()) {
            output.write(new byte[0]);
        }
        int status = connection.getResponseCode();
        String response = readResponse(connection, status);
        connection.disconnect();
        if (status != 200 && status != 202) throw new IOException(errorMessage(response));
        return response;
    }

    private static HttpURLConnection open(String path, String method) throws IOException {
        HttpURLConnection connection = (HttpURLConnection) new URL(BASE_URL + path).openConnection();
        connection.setRequestMethod(method);
        connection.setConnectTimeout(2000);
        connection.setReadTimeout(30000);
        connection.setRequestProperty("Authorization", "Bearer " + TOKEN);
        return connection;
    }

    private static void checkResponse(HttpURLConnection connection) throws IOException {
        int status = connection.getResponseCode();
        String response = readResponse(connection, status);
        if (status != 200) throw new IOException(errorMessage(response));
    }

    private static String readResponse(HttpURLConnection connection, int status) throws IOException {
        InputStream stream = status >= 400 ? connection.getErrorStream() : connection.getInputStream();
        if (stream == null) return "";
        try (InputStream input = stream; ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[1024];
            int count;
            while ((count = input.read(buffer)) != -1) {
                if (output.size() + count > 8192) break;
                output.write(buffer, 0, count);
            }
            return new String(output.toByteArray(), "UTF-8");
        }
    }

    private static String errorMessage(String response) {
        int start = response.indexOf("\"error\":\"");
        if (start < 0) return "ICECORE Launcher could not complete this request.";
        start += 9;
        int end = response.indexOf('"', start);
        return end > start ? response.substring(start, end) : "ICECORE Launcher could not complete this request.";
    }

    private IcecoreBridge() {
    }
}