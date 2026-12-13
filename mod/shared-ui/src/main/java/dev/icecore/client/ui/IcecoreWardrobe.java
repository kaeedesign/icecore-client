package dev.icecore.client.ui;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Collections;
import java.util.List;

/** The player's own capes and the skin they wear, as the launcher knows them. */
final class IcecoreWardrobe {
    static final class Cape {
        final String id;
        final String name;
        final IcecoreFigure.Pixels pixels;
        /** The outer side, enlarged without smoothing so it stays crisp. */
        final BufferedImage front;
        int texture;

        Cape(String id, String name, BufferedImage image) {
            this.id = id;
            this.name = name;
            pixels = new IcecoreFigure.Pixels(image);
            int scale = Math.max(1, pixels.width / 64), width = 10 * scale, height = 16 * scale, zoom = Math.max(1, 160 / width);
            front = new BufferedImage(width * zoom, height * zoom, BufferedImage.TYPE_INT_ARGB);
            for (int y = 0; y < height * zoom; y++) {
                for (int x = 0; x < width * zoom; x++) {
                    front.setRGB(x, y, 0xFF000000 | pixels.argb[(scale + y / zoom) * pixels.width + scale + x / zoom]);
                }
            }
        }
    }

    /** Shared, so the pictures are read and sent to the graphics card once. */
    private static volatile List<Cape> capes = Collections.emptyList();
    private volatile IcecoreFigure.Pixels skin;
    private volatile boolean slim, busy, loaded;
    /** The worn cape's id, empty for none. */
    private volatile String active = "";
    private volatile String message = "";
    private volatile boolean failed;

    List<Cape> capes() {
        return capes;
    }

    IcecoreFigure.Pixels skin() {
        return skin;
    }

    boolean slim() {
        return slim;
    }

    String active() {
        return active;
    }

    boolean busy() {
        return busy;
    }

    boolean loaded() {
        return loaded;
    }

    String message() {
        return message;
    }

    boolean failed() {
        return failed;
    }

    void load() {
        run("", () -> {
            JsonObject answer = IcecoreLink.request("GET", "/api/capes");
            List<Cape> found = new ArrayList<>();
            if (answer.has("capes") && answer.get("capes").isJsonArray()) {
                JsonArray list = answer.getAsJsonArray("capes");
                for (JsonElement element : list) {
                    JsonObject cape = element.getAsJsonObject();
                    String id = IcecoreLink.string(cape, "id");
                    Cape known = null;
                    for (Cape old : capes) if (old.id.equals(id)) known = old;
                    BufferedImage image = known == null ? picture(IcecoreLink.string(cape, "image")) : null;
                    if (known != null) found.add(known);
                    else if (image != null && image.getWidth() >= 64 && image.getHeight() * 2 >= image.getWidth()) found.add(new Cape(id, IcecoreLink.string(cape, "name"), image));
                }
            }
            BufferedImage body = picture(IcecoreLink.string(answer, "skin"));
            if (body != null && body.getWidth() >= 64) skin = new IcecoreFigure.Pixels(body);
            slim = answer.has("slim") && answer.get("slim").getAsBoolean();
            active = IcecoreLink.string(answer, "active");
            capes = found;
            loaded = true;
        });
    }

    Cape find(String id) {
        for (Cape cape : capes) if (cape.id.equals(id)) return cape;
        return null;
    }

    static IcecoreFigure.Pixels pixels(String data) throws IOException {
        BufferedImage image = picture(data);
        return image == null || image.getWidth() < 64 ? null : new IcecoreFigure.Pixels(image);
    }

    static void update(String skin, boolean slim, String cape) throws IOException {
        IcecoreLink.request("POST", "/api/skins/update?id=" + IcecoreLink.encode(skin) + "&variant=" + (slim ? "slim" : "classic") + "&cape=" + IcecoreLink.encode(cape.isEmpty() ? "none" : cape));
    }

    /** Keeps a cape with a saved skin that is not worn now. */
    void keep(String skin, boolean slim, String id, Runnable done) {
        run("Saving...", () -> {
            update(skin, slim, id);
            IcecoreSound.done();
            message = id.isEmpty() ? "Saved: this skin has no cape." : "Saved. Wear the skin to wear the cape.";
            done.run();
        });
    }

    /** Wears the cape with this id, or none when it is empty. */
    void wear(String id, Runnable done) {
        run("Saving...", () -> {
            IcecoreLink.request("POST", "/api/capes/wear?id=" + IcecoreLink.encode(id.isEmpty() ? "none" : id));
            active = id;
            IcecoreSound.done();
            message = id.isEmpty() ? "Cape taken off. Others see it after you rejoin." : "You're wearing it. Others see it after you rejoin.";
            done.run();
        });
    }

    private interface Job {
        void run() throws IOException;
    }

    private void run(String text, Job job) {
        if (busy) return;
        busy = true;
        failed = false;
        message = text;
        Thread thread = new Thread(() -> {
            try {
                job.run();
            } catch (IOException error) {
                failed = true;
                message = error.getMessage() == null ? "The launcher did not answer." : error.getMessage();
            } catch (RuntimeException error) {
                failed = true;
                message = "The launcher's answer could not be read.";
            } finally {
                busy = false;
            }
        }, "ICECORE capes");
        thread.setDaemon(true);
        thread.start();
    }

    private static BufferedImage picture(String data) throws IOException {
        int comma = data.indexOf(',');
        return comma < 0 ? null : ImageIO.read(new ByteArrayInputStream(Base64.getDecoder().decode(data.substring(comma + 1))));
    }
}
