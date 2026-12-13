package dev.icecore.client.mods;

import dev.icecore.client.ui.IcecoreMenuTheme;

import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import javax.imageio.ImageIO;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/** The other mods in this game, as the loader reports them. */
public final class IcecoreYourMods {
    public interface Source {
        void list(List<Entry> target) throws Throwable;
    }

    /** Opens the mod's picture; null when it has none. */
    public interface Icon {
        InputStream open() throws Exception;
    }

    private static final class Picture {
        volatile BufferedImage image;
        volatile Runnable found;
        volatile boolean searched;
        int texture;
    }

    private static final Map<String, Picture> PICTURES = new HashMap<String, Picture>();

    public static final class Entry {
        public final String id;
        public final String name;
        public final String version;
        public final String description;
        /** Opens the mod's own settings; null when it has none we can open. */
        private final Runnable open;
        private Icon icon;
        private Callable<Runnable> search;
        private boolean library;

        public Entry(String id, String name, String version, String description, Runnable open) {
            this.id = id;
            this.name = name == null || name.trim().isEmpty() ? id : name.trim();
            this.version = version == null ? "" : version;
            this.description = description == null ? "" : description.replace('\n', ' ').replace('\r', ' ').trim();
            this.open = open;
        }

        public Entry icon(Icon value) {
            icon = value;
            return this;
        }

        /** Looks for the mod's settings when the loader knows none. */
        public Entry search(Callable<Runnable> value) {
            search = value;
            return this;
        }

        public Entry library(boolean value) {
            library = value;
            return this;
        }

        boolean library() {
            return library || IcecoreModScreens.library(id);
        }

        /** Opens the mod's own settings; null when there are none. */
        Runnable opener() {
            return open != null ? open : picture().found;
        }

        boolean searching() {
            return open == null && !picture().searched;
        }

        private Picture picture() {
            Picture known = PICTURES.get(id);
            if (known != null) return known;
            Picture picture = new Picture();
            PICTURES.put(id, picture);
            IcecoreMods.SAVER.execute(() -> {
                try {
                    if (open == null && search != null) picture.found = search.call();
                } catch (Throwable ignored) {
                    // Nothing was found.
                }
                picture.searched = true;
                try {
                    picture.image = icon == null ? null : read(icon);
                } catch (Throwable ignored) {
                    // The first letter is shown instead.
                }
            });
            return picture;
        }

        /** The picture, ready to be drawn; 0 when there is none (yet). Only while drawing. */
        int texture() {
            Picture picture = picture();
            BufferedImage image = picture.image;
            if (image != null) {
                picture.image = null;
                picture.texture = IcecoreMenuTheme.uploadImage(image);
            }
            return picture.texture;
        }
    }

    /** All pictures get the same size, which the 1.8.9 drawing needs. */
    private static BufferedImage read(Icon icon) throws Exception {
        try (InputStream input = icon.open()) {
            BufferedImage image = input == null ? null : ImageIO.read(input);
            if (image == null) return null;
            // Halving first keeps big pictures from looking jagged.
            while (Math.min(image.getWidth(), image.getHeight()) >= 128) image = scaled(image, image.getWidth() / 2, image.getHeight() / 2, 0, 0, image.getWidth() / 2, image.getHeight() / 2);
            double fit = 64.0 / Math.max(image.getWidth(), image.getHeight());
            int width = Math.max(1, (int) Math.round(image.getWidth() * fit));
            int height = Math.max(1, (int) Math.round(image.getHeight() * fit));
            return scaled(image, 64, 64, (64 - width) / 2, (64 - height) / 2, width, height);
        }
    }

    private static BufferedImage scaled(BufferedImage image, int canvasWidth, int canvasHeight, int x, int y, int width, int height) {
        BufferedImage result = new BufferedImage(canvasWidth, canvasHeight, BufferedImage.TYPE_INT_ARGB);
        Graphics2D graphics = result.createGraphics();
        // Small pixel art stays sharp.
        graphics.setRenderingHint(RenderingHints.KEY_INTERPOLATION, width > image.getWidth() ? RenderingHints.VALUE_INTERPOLATION_NEAREST_NEIGHBOR : RenderingHints.VALUE_INTERPOLATION_BILINEAR);
        graphics.drawImage(image, x, y, width, height, null);
        graphics.dispose();
        return result;
    }

    /** A file inside a mod's jar (or its folder while developing). */
    public static InputStream fromJar(Path jar, String name) throws IOException {
        if (jar == null || name == null || name.isEmpty()) return null;
        while (name.startsWith("/")) name = name.substring(1);
        if (Files.isDirectory(jar)) return Files.isRegularFile(jar.resolve(name)) ? Files.newInputStream(jar.resolve(name)) : null;
        try (ZipInputStream zip = new ZipInputStream(Files.newInputStream(jar))) {
            for (ZipEntry entry = zip.getNextEntry(); entry != null; entry = zip.getNextEntry()) {
                if (!entry.getName().equals(name)) continue;
                ByteArrayOutputStream result = new ByteArrayOutputStream();
                byte[] buffer = new byte[8192];
                for (int count = zip.read(buffer); count > 0; count = zip.read(buffer)) result.write(buffer, 0, count);
                return new ByteArrayInputStream(result.toByteArray());
            }
        }
        return null;
    }

    private static Source source;

    public static void install(Source value) {
        source = value;
    }

    static List<Entry> list() {
        List<Entry> result = new ArrayList<Entry>();
        try {
            if (source != null) source.list(result);
        } catch (Throwable ignored) {
            // What was collected so far is still shown.
        }
        Collections.sort(result, (first, second) -> first.name.compareToIgnoreCase(second.name));
        return result;
    }

    private IcecoreYourMods() {
    }
}
