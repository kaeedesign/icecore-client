package dev.icecore.client.fabric;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.texture.NativeImageBackedTexture;
import net.minecraft.util.Identifier;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Collections;
import java.util.List;

/** The launcher's saved skins, browsable and applicable from the in-game menu. */
public final class IcecoreFabricSkins {
    private static final String BASE_URL = System.getProperty("icecore.bridge", "");
    private static final String TOKEN = System.getProperty("icecore.bridgeToken", "");

    public static final class Skin {
        public final String id;
        public final String name;
        /** Changed from the menu, so not final. */
        public volatile boolean slim;
        /** The cape worn with this skin, "" for none. */
        public volatile String capeId = "";
        public final int textureHeight;
        private final BufferedImage image;
        private Identifier texture;
        public volatile boolean selected;

        private Skin(String id, String name, boolean slim, BufferedImage image, boolean selected) {
            this.id = id;
            this.name = name;
            this.slim = slim;
            this.image = image;
            this.textureHeight = 32;
            this.selected = selected;
        }

        /** Must be called on the render thread. */
        public Identifier texture() {
            if (texture == null) {
                texture = MinecraftClient.getInstance().getTextureManager()
                    .registerDynamicTexture("icecore_skin", new NativeImageBackedTexture(old(image)));
            }
            return texture;
        }
    }

    /** Models of this version use only the upper half of a skin. */
    private static BufferedImage old(BufferedImage image) {
        if (image.getHeight() == 32) return image;
        BufferedImage half = new BufferedImage(64, 32, BufferedImage.TYPE_INT_ARGB);
        java.awt.Graphics2D graphics = half.createGraphics();
        graphics.drawImage(image, 0, 0, null);
        graphics.dispose();
        return half;
    }

    private static volatile List<Skin> skins = Collections.emptyList();
    private static volatile boolean loading;
    private static volatile String applyingId = "";
    private static volatile String status = "";
    private static volatile Skin applied;

    public static List<Skin> skins() { return skins; }
    public static boolean loading() { return loading; }
    public static boolean applying(Skin skin) { return skin.id.equals(applyingId); }
    public static String status() { return status; }

    /** The skin applied from the menu this session, shown on the local player right away. */
    public static Skin applied() { return applied; }

    public static void refresh() {
        refresh(true);
    }

    private static void refresh(boolean clearStatus) {
        if (loading) return;
        loading = true;
        if (clearStatus) status = "";
        Thread thread = new Thread(() -> {
            try {
                JsonObject response = new JsonParser().parse(request("/api/skins", "GET", null)).getAsJsonObject();
                JsonArray entries = response.has("skins") ? response.getAsJsonArray("skins") : new JsonArray();
                List<Skin> previous = skins;
                List<Skin> loaded = new ArrayList<Skin>();
                for (JsonElement element : entries) {
                    JsonObject entry = element.getAsJsonObject();
                    String id = string(entry, "id");
                    Skin known = find(previous, id);
                    boolean selected = entry.has("selected") && entry.get("selected").getAsBoolean();
                    if (known != null) {
                        known.selected = selected;
                        known.slim = "slim".equals(string(entry, "variant"));
                        known.capeId = string(entry, "capeId");
                        loaded.add(known);
                        continue;
                    }
                    BufferedImage image = decode(string(entry, "image"));
                    if (image == null) continue;
                    Skin added = new Skin(id, string(entry, "name"), "slim".equals(string(entry, "variant")), image, selected);
                    added.capeId = string(entry, "capeId");
                    loaded.add(added);
                }
                skins = Collections.unmodifiableList(loaded);
                if (loaded.isEmpty()) status = "No saved skins yet. Add skins on the launcher's Skins page.";
            } catch (Exception error) {
                status = error.getMessage() == null ? "Skins are unavailable." : error.getMessage();
            } finally {
                loading = false;
            }
        }, "ICECORE skin library");
        thread.setDaemon(true);
        thread.start();
    }

    public static void apply(final Skin skin) {
        if (!applyingId.isEmpty()) return;
        applyingId = skin.id;
        status = "Applying " + skin.name + "...";
        Thread thread = new Thread(() -> {
            try {
                request("/api/skins/apply?id=" + URLEncoder.encode(skin.id, "UTF-8"), "POST", null);
                for (Skin entry : skins) entry.selected = entry == skin;
                applied = skin;
                status = "Skin applied. Other players see it after you rejoin the server.";
            } catch (Exception error) {
                status = error.getMessage() == null ? "The skin could not be applied." : error.getMessage();
            } finally {
                applyingId = "";
            }
        }, "ICECORE skin apply");
        thread.setDaemon(true);
        thread.start();
    }

    private static Skin find(List<Skin> list, String id) {
        for (Skin skin : list) if (skin.id.equals(id)) return skin;
        return null;
    }

    public static boolean busy() {
        return importing || !applyingId.isEmpty();
    }

    private static volatile boolean importing;

    /** Opens a Windows file picker over the game and adds the chosen PNG to the library. */
    public static void importFile(final boolean slim) {
        if (importing) return;
        importing = true;
        status = "Choose a skin file...";
        Thread thread = new Thread(() -> {
            try {
                java.awt.FileDialog dialog = new java.awt.FileDialog((java.awt.Frame) null, "Add a Minecraft skin", java.awt.FileDialog.LOAD);
                dialog.setFilenameFilter((directory, name) -> name.toLowerCase().endsWith(".png"));
                dialog.setFile("*.png");
                dialog.setAlwaysOnTop(true);
                dialog.setVisible(true);
                String fileName = dialog.getFile();
                String directory = dialog.getDirectory();
                dialog.dispose();
                if (fileName == null || directory == null) {
                    status = "";
                    return;
                }
                java.io.File file = new java.io.File(directory, fileName);
                if (file.length() > 4L * 1024L * 1024L) throw new IOException("Skin images must be smaller than 4 MB.");
                byte[] image = java.nio.file.Files.readAllBytes(file.toPath());
                String name = fileName.replaceAll("(?i)\\.png$", "");
                status = "Adding " + name + "...";
                request("/api/skins/import?variant=" + (slim ? "slim" : "classic") + "&name=" + URLEncoder.encode(name, "UTF-8"), "POST", image);
                status = "Added " + name + ". Click it to wear it.";
                refresh(false);
            } catch (Throwable error) {
                status = error.getMessage() == null ? "The skin file could not be added." : error.getMessage();
            } finally {
                importing = false;
            }
        }, "ICECORE skin file import");
        thread.setDaemon(true);
        thread.start();
    }

    /** Copies another player's current skin into the library. */
    public static void importUsername(final String username) {
        if (importing || username.trim().isEmpty()) return;
        importing = true;
        status = "Looking up " + username.trim() + "...";
        Thread thread = new Thread(() -> {
            try {
                request("/api/skins/import-username?name=" + URLEncoder.encode(username.trim(), "UTF-8"), "POST", null);
                status = "Added " + username.trim() + "'s skin. Click it to wear it.";
                refresh(false);
            } catch (Exception error) {
                status = error.getMessage() == null ? "That player's skin could not be added." : error.getMessage();
            } finally {
                importing = false;
            }
        }, "ICECORE skin username import");
        thread.setDaemon(true);
        thread.start();
    }

    private static BufferedImage decode(String dataUrl) {
        int comma = dataUrl.indexOf(',');
        if (comma < 0 || !dataUrl.startsWith("data:image/")) return null;
        try {
            BufferedImage image = ImageIO.read(new ByteArrayInputStream(Base64.getDecoder().decode(dataUrl.substring(comma + 1))));
            if (image == null || image.getWidth() != 64 || (image.getHeight() != 64 && image.getHeight() != 32)) return null;
            return image;
        } catch (IOException | IllegalArgumentException error) {
            return null;
        }
    }

    private static String string(JsonObject object, String name) {
        return object.has(name) && !object.get(name).isJsonNull() ? object.get(name).getAsString() : "";
    }

    private static String request(String path, String method, byte[] body) throws IOException {
        if (BASE_URL.isEmpty() || TOKEN.isEmpty()) throw new IOException("Launch the game from ICECORE Launcher to use the skin library.");
        HttpURLConnection connection = (HttpURLConnection) new URL(BASE_URL + path).openConnection();
        connection.setRequestMethod(method);
        connection.setConnectTimeout(2000);
        connection.setReadTimeout(30000);
        connection.setRequestProperty("Authorization", "Bearer " + TOKEN);
        if ("POST".equals(method)) {
            connection.setDoOutput(true);
            if (body != null) connection.setRequestProperty("Content-Type", "image/png");
            try (OutputStream output = connection.getOutputStream()) {
                output.write(body == null ? new byte[0] : body);
            }
        }
        int code = connection.getResponseCode();
        InputStream stream = code >= 400 ? connection.getErrorStream() : connection.getInputStream();
        String text = "";
        if (stream != null) {
            try (InputStream input = stream; ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[8192];
                int count;
                while ((count = input.read(buffer)) != -1) {
                    if (output.size() + count > 16 * 1024 * 1024) throw new IOException("Skin library response is too large.");
                    output.write(buffer, 0, count);
                }
                text = new String(output.toByteArray(), "UTF-8");
            }
        }
        connection.disconnect();
        if (code != 200) {
            try {
                JsonObject error = new JsonParser().parse(text).getAsJsonObject();
                if (error.has("error")) throw new IOException(error.get("error").getAsString());
            } catch (RuntimeException ignored) {
            }
            throw new IOException("Skin library request failed (HTTP " + code + ").");
        }
        return text;
    }

    private IcecoreFabricSkins() {
    }
}
