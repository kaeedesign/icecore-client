import dev.icecore.client.modern.IcecoreMenu;
import dev.icecore.client.modern.IcecoreSkins;
import dev.icecore.client.mods.IcecoreHud;
import dev.icecore.client.mods.IcecoreMods;
import dev.icecore.client.mods.IcecoreYourMods;
import dev.icecore.client.ui.IcecoreMenuTheme;

import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.File;
import java.lang.reflect.Field;

/** Runs the real menu the way the game's screen does. Loaded again after every change of the code. */
public final class PreviewMenu implements PreviewHost, IcecoreMenu.Host {
    private static final float GUI_SCALE = 2.0F;
    private final IcecoreMenu menu;
    private boolean held;

    public PreviewMenu() {
        File config = new File(System.getProperty("preview.data"), "config");
        config.mkdirs();
        IcecoreMods.load(config);
        IcecoreHud.install(new IcecoreHud.Game() {
            public boolean keyDown(String name) { return held && name.equals("MOUSE1"); }
            public String keyLabel(String name) { return dev.icecore.client.modern.IcecoreKeys.label(name); }
            public void fill(IcecoreHud.Data data) {}
            public void sprint(boolean down) {}
            public void sneak(boolean down) {}
            public void smoothMouse(boolean on) {}
        });
        IcecoreYourMods.install(list -> {
            String[][] mods = {{"embeddium", "Embeddium", "1.0.15", "A fast renderer"}, {"oculus", "Oculus", "1.8.0", "Shader packs"}, {"jei", "Just Enough Items", "19.21", "Recipes"}};
            for (String[] mod : mods) list.add(new IcecoreYourMods.Entry(mod[0], mod[1], mod[2], mod[3], () -> {}));
        });
        menu = new IcecoreMenu(this);
        IcecoreSkins.refresh();
    }

    public BufferedImage frame(int width, int height, int mouseX, int mouseY) {
        int guiWidth = (int) Math.ceil(width / GUI_SCALE), guiHeight = (int) Math.ceil(height / GUI_SCALE);
        menu.resize(guiWidth, guiHeight);
        BufferedImage image = new BufferedImage(width, height, BufferedImage.TYPE_INT_ARGB);
        Graphics2D graphics = image.createGraphics();
        graphics.scale(GUI_SCALE, GUI_SCALE);
        synchronized (IcecoreMenuTheme.class) {
            IcecoreMenuTheme.begin(graphics);
            menu.draw((int) (mouseX / GUI_SCALE), (int) (mouseY / GUI_SCALE));
            IcecoreMenuTheme.end();
        }
        BufferedImage face = IcecoreSkins.face();
        graphics.setRenderingHint(java.awt.RenderingHints.KEY_INTERPOLATION, java.awt.RenderingHints.VALUE_INTERPOLATION_NEAREST_NEIGHBOR);
        if (face != null) {
            float[] head = menu.avatar();
            graphics.drawImage(face, java.awt.geom.AffineTransform.getTranslateInstance(head[0], head[1]), null);
            graphics.drawImage(face, new java.awt.geom.AffineTransform(head[2] / face.getWidth(), 0, 0, head[2] / face.getHeight(), head[0], head[1]), null);
        }
        graphics.dispose();
        return image;
    }

    public void press(int button, int x, int y) {
        int gx = (int) (x / GUI_SCALE), gy = (int) (y / GUI_SCALE);
        if (button == 1) menu.click(gx, gy);
        else if (button == 3) menu.rightClick(gx, gy);
    }

    public void hold(boolean down) { held = down; }
    public void wheel(double amount) { menu.scroll(amount); }
    public void key(int glfw, boolean escape, boolean enter, boolean backspace) { menu.key(glfw, escape, enter, backspace); }
    public void typed(int codepoint) { menu.typed(codepoint); }

    private Field field() throws ReflectiveOperationException {
        Field field = IcecoreMenu.class.getDeclaredField("page");
        field.setAccessible(true);
        return field;
    }

    public int page() {
        try { return field().getInt(menu); } catch (ReflectiveOperationException error) { return 0; }
    }

    public void page(int page) {
        try {
            java.lang.reflect.Method show = IcecoreMenu.class.getDeclaredMethod("showPage", int.class);
            show.setAccessible(true);
            show.invoke(menu, page);
        } catch (ReflectiveOperationException ignored) {
        }
    }

    public String username() { return System.getProperty("preview.name", "Player"); }
    public String versionLabel() { return "Minecraft 1.21.11"; }
    public void playClick() {}
    public void close() { System.out.println("close"); }
    public void openHudEditor() { System.out.println("HUD editor"); }
}
