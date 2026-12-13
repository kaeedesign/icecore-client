package dev.icecore.client.modern;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.File;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.List;

/** The saved skins of this PC, from the preview's data folder. Nothing is sent anywhere. */
public final class IcecoreSkins {
    public static final class Skin {
        public String id, name;
        public boolean slim, selected;
        public String capeId = "";
        public BufferedImage picture;
    }

    public static final class Cape {
        public String id, name;
    }

    private static final List<Skin> SKINS = new ArrayList<>();
    private static final List<Cape> CAPES = new ArrayList<>();
    private static String status = "";

    public static List<Skin> skins() { return SKINS; }
    public static List<Cape> capes() { return CAPES; }
    public static boolean loading() { return false; }
    public static boolean applying(Skin skin) { return false; }
    public static String status() { return status; }
    public static Skin applied() { return null; }

    public static void refresh() {
        status = "";
        if (!SKINS.isEmpty()) {
            for (Skin skin : SKINS) {
                skin.capeId = System.getProperty("preview.cape." + skin.id, skin.capeId);
                skin.slim = System.getProperty("preview.variant." + skin.id, skin.slim ? "slim" : "classic").equals("slim");
            }
            return;
        }
        File data = new File(System.getProperty("preview.data"));
        try {
            for (String line : Files.readAllLines(new File(data, "library.tsv").toPath())) {
                String[] part = line.split("\t", -1);
                if (part[0].equals("skin")) {
                    Skin skin = new Skin();
                    skin.id = part[1];
                    skin.name = part[2];
                    skin.slim = part[3].equals("slim");
                    skin.capeId = part[4];
                    skin.selected = part[5].equals("true");
                    skin.picture = ImageIO.read(new File(data, "skin-" + part[1] + ".png"));
                    SKINS.add(skin);
                } else if (part[0].equals("cape")) {
                    Cape cape = new Cape();
                    cape.name = part[2];
                    cape.id = part[3];
                    CAPES.add(cape);
                }
            }
        } catch (Exception error) {
            status = "No sample data: run data.mjs";
        }
    }

    public static void apply(Skin skin) { for (Skin other : SKINS) other.selected = other == skin; System.setProperty("preview.selected", skin.id); status = "Preview: nothing is sent."; }
    public static void importFile(boolean slim) { status = "Not in the preview."; }
    public static void importUsername(String name) { status = "Not in the preview."; }
    public static BufferedImage face() {
        for (Skin skin : SKINS) if (skin.selected) return skin.picture.getSubimage(8, 8, 8, 8);
        return null;
    }
}
