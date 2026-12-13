package dev.icecore.client.modern;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.mojang.blaze3d.platform.NativeImage;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.texture.DynamicTexture;
import net.minecraft.resources.Identifier;
import org.lwjgl.sdl.SDLDialog;
import org.lwjgl.sdl.SDLError;
import org.lwjgl.sdl.SDL_DialogFileCallback;
import org.lwjgl.sdl.SDL_DialogFileFilter;
import org.lwjgl.system.MemoryUtil;

import java.nio.ByteBuffer;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.CompletableFuture;

/** The launcher's saved skins, browsable, importable and applicable from the in-game menu. */
public final class IcecoreSkins {
    private static int textureCounter;

    public static final class Skin {
        public final String id;
        public final String name;
        /** Changed from the menu, so not final; the model and the player read it on the render thread. */
        public volatile boolean slim;
        /** The cape worn with this skin, "" for none. */
        public volatile String capeId = "";
        private final byte[] png;
        private Identifier texture;
        private boolean broken;
        public volatile boolean selected;

        private Skin(String id, String name, boolean slim, byte[] png, boolean selected) {
            this.id = id;
            this.name = name;
            this.slim = slim;
            this.png = png;
            this.selected = selected;
        }

        /** Must be called on the render thread; null if the image can't be loaded. */
        public Identifier texture() {
            if (texture == null && !broken) {
                try {
                    NativeImage image = NativeImage.read(png);
                    // Legacy 64x32 skins are drawn with the 64x64 player model; copy them onto a 64x64 canvas.
                    if (image.getHeight() == 32) {
                        NativeImage expanded = new NativeImage(64, 64, true);
                        for (int y = 0; y < 32; y++) for (int x = 0; x < 64; x++) expanded.setPixel(x, y, image.getPixel(x, y));
                        image.close();
                        image = expanded;
                    }
                    Identifier location = Identifier.fromNamespaceAndPath("icecore", "skins/library_" + (textureCounter++));
                    Minecraft.getInstance().getTextureManager().register(location, new DynamicTexture(() -> "ICECORE skin " + name, image));
                    texture = location;
                } catch (Exception error) {
                    broken = true;
                }
            }
            return texture;
        }

        /** The texture if it has already been uploaded; safe to call from any thread. */
        public Identifier loadedTexture() {
            return texture;
        }
    }

    private static volatile List<Skin> skins = Collections.emptyList();
    private static volatile boolean loading;
    private static volatile boolean importing;
    private static volatile String applyingId = "";
    private static volatile String status = "";
    private static volatile Skin applied;

    public static List<Skin> skins() { return skins; }
    public static boolean loading() { return loading; }
    public static boolean importing() { return importing; }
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
                JsonObject response = IcecoreBridge.json(IcecoreBridge.get("/api/skins"));
                JsonArray entries = response.has("skins") ? response.getAsJsonArray("skins") : new JsonArray();
                List<Skin> previous = skins;
                List<Skin> loaded = new ArrayList<>();
                for (JsonElement element : entries) {
                    JsonObject entry = element.getAsJsonObject();
                    String id = IcecoreBridge.string(entry, "id");
                    boolean selected = IcecoreBridge.bool(entry, "selected");
                    Skin known = find(previous, id);
                    if (known != null) {
                        known.selected = selected;
                        known.slim = "slim".equals(IcecoreBridge.string(entry, "variant"));
                        known.capeId = IcecoreBridge.string(entry, "capeId");
                        loaded.add(known);
                        continue;
                    }
                    byte[] png = decode(IcecoreBridge.string(entry, "image"));
                    if (png == null) continue;
                    Skin added = new Skin(id, IcecoreBridge.string(entry, "name"), "slim".equals(IcecoreBridge.string(entry, "variant")), png, selected);
                    added.capeId = IcecoreBridge.string(entry, "capeId");
                    loaded.add(added);
                }
                skins = Collections.unmodifiableList(loaded);
                List<Cape> owned = new ArrayList<>();
                if (response.has("capes") && response.get("capes").isJsonArray()) {
                    for (JsonElement element : response.getAsJsonArray("capes")) {
                        JsonObject cape = element.getAsJsonObject();
                        String capeId = IcecoreBridge.string(cape, "id");
                        if (!capeId.isEmpty()) owned.add(new Cape(capeId, IcecoreBridge.string(cape, "name")));
                    }
                }
                capes = Collections.unmodifiableList(owned);
                if (loaded.isEmpty()) status = "No saved skins yet.";
            } catch (Exception error) {
                status = error.getMessage() == null ? "Skins are unavailable." : error.getMessage();
            } finally {
                loading = false;
            }
        }, "ICECORE skin library");
        thread.setDaemon(true);
        thread.start();
    }

    public static void apply(Skin skin) {
        if (!applyingId.isEmpty()) return;
        applyingId = skin.id;
        status = "Applying " + skin.name + "...";
        Thread thread = new Thread(() -> {
            try {
                IcecoreBridge.post("/api/skins/apply?id=" + IcecoreBridge.encode(skin.id), null, null);
                for (Skin entry : skins) entry.selected = entry == skin;
                Minecraft.getInstance().execute(() -> {
                    skin.texture();
                    applied = skin;
                });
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

    /**
     * Opens SDL's native file picker over the game and adds the chosen PNG to the library.
     * Must be called on the game (main) thread; the result arrives asynchronously, possibly on another thread.
     */
    public static void importFile(boolean slim) {
        if (importing) return;
        importing = true;
        status = "Choose a skin file...";
        // The filter strings and the callback must stay alive until SDL reports the result.
        ByteBuffer filterName = MemoryUtil.memUTF8("PNG skin images");
        ByteBuffer filterPattern = MemoryUtil.memUTF8("png");
        SDL_DialogFileFilter.Buffer filters = SDL_DialogFileFilter.calloc(1);
        filters.get(0).set(filterName, filterPattern);
        SDL_DialogFileCallback[] holder = new SDL_DialogFileCallback[1];
        Runnable release = () -> {
            if (holder[0] != null) holder[0].free();
            filters.free();
            MemoryUtil.memFree(filterName);
            MemoryUtil.memFree(filterPattern);
        };
        holder[0] = SDL_DialogFileCallback.create((userdata, fileList, filter) -> {
            String chosen = null;
            String error = null;
            if (fileList == 0L) {
                error = SDLError.SDL_GetError();
            } else {
                long first = MemoryUtil.memGetAddress(fileList);
                if (first != 0L) chosen = MemoryUtil.memUTF8(first);
            }
            // Free the native resources only after this callback has returned: queue it from another thread so it never runs inline.
            CompletableFuture.runAsync(() -> Minecraft.getInstance().execute(release));
            finishFileImport(chosen, error, slim);
        });
        try {
            SDLDialog.SDL_ShowOpenFileDialog(holder[0], 0L, Minecraft.getInstance().getWindow().handle(), filters, (CharSequence) null, false);
        } catch (Throwable error) {
            release.run();
            status = error.getMessage() == null ? "The file picker could not be opened." : error.getMessage();
            importing = false;
        }
    }

    private static void finishFileImport(String chosen, String dialogError, boolean slim) {
        if (chosen == null || chosen.isEmpty()) {
            status = dialogError == null || dialogError.isEmpty() ? "" : "The file picker could not be opened: " + dialogError;
            importing = false;
            return;
        }
        Thread thread = new Thread(() -> {
            try {
                File file = new File(chosen);
                if (!file.getName().toLowerCase(Locale.ROOT).endsWith(".png")) throw new IOException("Choose a PNG skin image.");
                if (file.length() > 4L * 1024L * 1024L) throw new IOException("Skin images must be smaller than 4 MB.");
                byte[] image = Files.readAllBytes(file.toPath());
                String name = file.getName().replaceAll("(?i)\\.png$", "");
                status = "Adding " + name + "...";
                IcecoreBridge.post("/api/skins/import?variant=" + (slim ? "slim" : "classic") + "&name=" + IcecoreBridge.encode(name), image, "image/png");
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
    public static void importUsername(String username) {
        String name = username.trim();
        if (importing || name.isEmpty()) return;
        importing = true;
        status = "Looking up " + name + "...";
        Thread thread = new Thread(() -> {
            try {
                IcecoreBridge.post("/api/skins/import-username?name=" + IcecoreBridge.encode(name), null, null);
                status = "Added " + name + "'s skin. Click it to wear it.";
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

    /** A cape the Minecraft account owns. */
    public static final class Cape {
        public final String id;
        public final String name;

        private Cape(String id, String name) {
            this.id = id;
            this.name = name.isEmpty() ? "Cape" : name;
        }
    }

    private static volatile List<Cape> capes = Collections.emptyList();

    public static List<Cape> capes() { return capes; }

    /** The name of the cape worn with a skin, "No cape" when there is none. */
    public static String capeName(Skin skin) {
        for (Cape cape : capes) if (cape.id.equals(skin.capeId)) return cape.name;
        return "No cape";
    }

    /** Switches a saved skin between the classic and slim arms; a skin being worn changes on the account too. */
    public static void toggleModel(Skin skin) {
        change(skin, !skin.slim, skin.capeId, skin.slim ? "Slim arms" : "Classic arms");
    }

    /** Puts on the next cape the account owns, then none, then the first again. */
    public static void nextCape(Skin skin) {
        List<Cape> owned = capes;
        if (owned.isEmpty()) {
            status = "This account has no capes.";
            return;
        }
        int at = -1;
        for (int index = 0; index < owned.size(); index++) if (owned.get(index).id.equals(skin.capeId)) at = index;
        String next = at + 1 < owned.size() ? owned.get(at + 1).id : "";
        change(skin, skin.slim, next, next.isEmpty() ? "No cape" : owned.get(at + 1).name);
    }

    private static void change(Skin skin, boolean slim, String capeId, String what) {
        if (!applyingId.isEmpty()) return;
        boolean oldSlim = skin.slim;
        String oldCape = skin.capeId;
        applyingId = skin.id;
        skin.slim = slim;
        skin.capeId = capeId;
        status = skin.selected ? "Saving " + what + " to your account..." : "Saving " + what + "...";
        Thread thread = new Thread(() -> {
            try {
                IcecoreBridge.post("/api/skins/update?id=" + IcecoreBridge.encode(skin.id) + "&variant=" + (slim ? "slim" : "classic")
                    + "&cape=" + IcecoreBridge.encode(capeId.isEmpty() ? "none" : capeId), null, null);
                status = skin.selected ? what + " on. Other players see it after you rejoin the server." : what + " saved. Click the skin to wear it.";
            } catch (Exception error) {
                skin.slim = oldSlim;
                skin.capeId = oldCape;
                status = error.getMessage() == null ? "The skin could not be changed." : error.getMessage();
            } finally {
                applyingId = "";
            }
        }, "ICECORE skin change");
        thread.setDaemon(true);
        thread.start();
    }

    private static Skin find(List<Skin> list, String id) {
        for (Skin skin : list) if (skin.id.equals(id)) return skin;
        return null;
    }

    private static byte[] decode(String dataUrl) {
        int comma = dataUrl.indexOf(',');
        if (comma < 0 || !dataUrl.startsWith("data:image/")) return null;
        try {
            byte[] png = Base64.getDecoder().decode(dataUrl.substring(comma + 1));
            // PNG signature + IHDR: only 64x64 and legacy 64x32 skins are valid.
            if (png.length < 24 || (png[0] & 0xFF) != 137 || png[1] != 'P' || png[2] != 'N' || png[3] != 'G') return null;
            int width = ((png[16] & 0xFF) << 24) | ((png[17] & 0xFF) << 16) | ((png[18] & 0xFF) << 8) | (png[19] & 0xFF);
            int height = ((png[20] & 0xFF) << 24) | ((png[21] & 0xFF) << 16) | ((png[22] & 0xFF) << 8) | (png[23] & 0xFF);
            return width == 64 && (height == 64 || height == 32) ? png : null;
        } catch (IllegalArgumentException error) {
            return null;
        }
    }

    private IcecoreSkins() {
    }
}
