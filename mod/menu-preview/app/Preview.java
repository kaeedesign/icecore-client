import javax.imageio.ImageIO;
import javax.swing.JComponent;
import javax.swing.JFrame;
import javax.swing.SwingUtilities;
import javax.swing.Timer;
import javax.tools.ToolProvider;
import java.awt.Color;
import java.awt.Dimension;
import java.awt.Font;
import java.awt.Graphics;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.event.KeyAdapter;
import java.awt.event.KeyEvent;
import java.awt.event.MouseAdapter;
import java.awt.event.MouseEvent;
import java.awt.event.MouseWheelEvent;
import java.awt.image.BufferedImage;
import java.awt.image.ConvolveOp;
import java.awt.image.Kernel;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.net.URL;
import java.net.URLClassLoader;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.stream.Stream;

/**
 * Shows the in-game menu in a normal window, without Minecraft. When a source file changes the code is compiled and
 * shown again by itself. "--shot out.png page mouseX mouseY" only saves one picture.
 */
public final class Preview extends JComponent {
    private static Path mod, data;
    private static PreviewHost menu;
    private static String problem = "";
    private static long stamp;
    private static int build;
    private BufferedImage backdrop;
    private int mouseX = -1, mouseY = -1;

    public static void main(String[] args) throws Exception {
        mod = Path.of(args[0]).toAbsolutePath();
        data = mod.resolve("menu-preview/data");
        System.setProperty("preview.data", data.toString());
        if (args.length > 1 && args[1].equals("--shot")) System.setProperty("icecore.silent", "true");
        PreviewBridge.start(data);
        stamp = newest();
        reload();
        if (args.length > 2 && args[1].equals("--shot")) {
            shot(args);
            System.exit(0);
        }
        SwingUtilities.invokeLater(Preview::open);
    }

    private static void shot(String[] args) throws Exception {
        if (menu == null) {
            System.out.println(problem);
            System.exit(1);
        }
        int width = 1920, height = 1080;
        Preview view = new Preview();
        for (int index = 2; index + 3 < args.length; index += 4) {
            int x = Integer.parseInt(args[index + 2]), y = Integer.parseInt(args[index + 3]);
            // "click" instead of a page presses the mouse there first, "drag" pulls it 300 pixels to the right, "wheel" scrolls down by one.
            if (args[index + 1].equals("click")) menu.press(1, x, y);
            else if (args[index + 1].equals("film")) {
                menu.press(1, x, y);
                long began = System.nanoTime();
                for (int at = 0; at < 8; at++) {
                    BufferedImage shown = null;
                    int frames = 0;
                    do {
                        shown = menu.frame(width, height, x, y);
                        frames++;
                    } while (System.nanoTime() - began < (at + 1) * 70000000L);
                    System.out.println(frames + " frames in 70 ms");
                    BufferedImage whole = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
                    whole.createGraphics().drawImage(shown, 0, 0, null);
                    ImageIO.write(whole, "png", new File(args[index] + "-" + at + ".png"));
                }
            } else if (args[index + 1].equals("drag")) {
                menu.hold(true);
                menu.press(1, x, y);
                for (int move = 0; move <= 300; move += 30) menu.frame(width, height, x + move, y);
                menu.hold(false);
            } else if (args[index + 1].equals("wheel")) {
                menu.frame(width, height, x, y);
                menu.wheel(-1);
                long began = System.nanoTime();
                int frames = 0;
                while (System.nanoTime() - began < 90000000L) {
                    menu.frame(width, height, x, y);
                    frames++;
                }
                System.out.println(frames + " frames in 90 ms");
                ImageIO.write(menu.frame(width, height, x, y), "png", new File(args[index] + "-moving.png"));
            }
            else menu.page(Integer.parseInt(args[index + 1]));
            for (int step = 0; step < 14; step++) {
                menu.frame(width, height, x, y);
                Thread.sleep(45);
            }
            BufferedImage image = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
            Graphics2D graphics = image.createGraphics();
            graphics.drawImage(view.backdrop(width, height), 0, 0, null);
            long started = System.nanoTime();
            BufferedImage frame = menu.frame(width, height, x, y);
            System.out.println("frame " + (System.nanoTime() - started) / 1000000.0 + " ms");
            graphics.drawImage(frame, 0, 0, null);
            ImageIO.write(image, "png", new File(args[index]));
        }
    }

    private static void open() {
        JFrame frame = new JFrame("IceCore - menu preview");
        Preview view = new Preview();
        view.setPreferredSize(new Dimension(1440, 810));
        frame.add(view);
        frame.pack();
        frame.setLocationRelativeTo(null);
        frame.setDefaultCloseOperation(JFrame.EXIT_ON_CLOSE);
        frame.setVisible(true);
        view.setFocusable(true);
        view.setFocusTraversalKeysEnabled(false);
        view.requestFocusInWindow();
        new Timer(10, event -> view.repaint()).start();
        Thread watcher = new Thread(() -> {
            while (true) {
                try {
                    Thread.sleep(500);
                    long now = newest();
                    if (now == stamp) continue;
                    Thread.sleep(400);
                    stamp = newest();
                    reload();
                } catch (Exception ignored) {
                }
            }
        });
        watcher.setDaemon(true);
        watcher.start();
    }

    private Preview() {
        MouseAdapter mouse = new MouseAdapter() {
            public void mouseMoved(MouseEvent event) { at(event); }
            public void mouseDragged(MouseEvent event) { at(event); }
            public void mouseExited(MouseEvent event) { mouseX = mouseY = -1; }
            public void mousePressed(MouseEvent event) {
                requestFocusInWindow();
                at(event);
                if (event.getButton() == 1) guard(() -> menu.hold(true));
                guard(() -> menu.press(event.getButton(), mouseX, mouseY));
            }
            public void mouseReleased(MouseEvent event) {
                at(event);
                if (event.getButton() == 1) guard(() -> menu.hold(false));
            }
            public void mouseWheelMoved(MouseWheelEvent event) { guard(() -> menu.wheel(-event.getPreciseWheelRotation())); }
        };
        addMouseListener(mouse);
        addMouseMotionListener(mouse);
        addMouseWheelListener(mouse);
        addKeyListener(new KeyAdapter() {
            public void keyPressed(KeyEvent event) {
                int code = event.getKeyCode();
                int glfw = code == KeyEvent.VK_ESCAPE ? 256 : code == KeyEvent.VK_ENTER ? 257 : code == KeyEvent.VK_BACK_SPACE ? 259 : code;
                guard(() -> menu.key(glfw, glfw == 256, glfw == 257, glfw == 259));
            }
            public void keyTyped(KeyEvent event) {
                if (event.getKeyChar() >= 32 && event.getKeyChar() != 127) guard(() -> menu.typed(event.getKeyChar()));
            }
        });
    }

    private static void guard(Runnable action) {
        if (menu == null) return;
        try {
            action.run();
        } catch (Throwable error) {
            error.printStackTrace();
        }
    }

    private double pixels() {
        return getGraphicsConfiguration() == null ? 1.0 : getGraphicsConfiguration().getDefaultTransform().getScaleX();
    }

    private void at(MouseEvent event) {
        mouseX = (int) (event.getX() * pixels());
        mouseY = (int) (event.getY() * pixels());
    }

    @Override
    protected void paintComponent(Graphics target) {
        Graphics2D graphics = (Graphics2D) target;
        double pixels = pixels();
        graphics.scale(1.0 / pixels, 1.0 / pixels);
        int width = (int) (getWidth() * pixels), height = (int) (getHeight() * pixels);
        graphics.drawImage(backdrop(width, height), 0, 0, null);
        PreviewHost shown = menu;
        if (shown != null) {
            try {
                graphics.drawImage(shown.frame(width, height, mouseX, mouseY), 0, 0, null);
            } catch (Throwable error) {
                problem = error.toString();
                error.printStackTrace();
            }
        }
        if (!problem.isEmpty()) {
            graphics.setColor(new Color(0xD0200808, true));
            graphics.fillRect(0, 0, width, 60);
            graphics.setColor(Color.WHITE);
            graphics.setFont(new Font(Font.SANS_SERIF, Font.PLAIN, 14));
            String[] lines = problem.split("\n");
            for (int index = 0; index < Math.min(3, lines.length); index++) graphics.drawString(lines[index], 12, 18 + index * 18);
        }
    }

    /** The game blurs and darkens the world behind the menu. */
    private BufferedImage backdrop(int width, int height) {
        if (backdrop != null && backdrop.getWidth() == width && backdrop.getHeight() == height) return backdrop;
        BufferedImage result = new BufferedImage(Math.max(1, width), Math.max(1, height), BufferedImage.TYPE_INT_RGB);
        Graphics2D graphics = result.createGraphics();
        graphics.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
        try {
            BufferedImage world = ImageIO.read(data.resolve("background.png").toFile());
            BufferedImage small = new BufferedImage(width / 4 + 1, height / 4 + 1, BufferedImage.TYPE_INT_RGB);
            Graphics2D shrink = small.createGraphics();
            shrink.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
            shrink.drawImage(world, 0, 0, small.getWidth(), small.getHeight(), null);
            shrink.dispose();
            float[] weights = new float[25];
            Arrays.fill(weights, 1.0F / 25.0F);
            ConvolveOp blur = new ConvolveOp(new Kernel(5, 5, weights), ConvolveOp.EDGE_NO_OP, null);
            small = blur.filter(blur.filter(small, null), null);
            graphics.drawImage(small, 0, 0, width, height, null);
        } catch (Exception error) {
            graphics.setColor(new Color(0x3C6E8F));
            graphics.fillRect(0, 0, width, height);
        }
        graphics.setColor(new Color(0x4C07111D, true));
        graphics.fillRect(0, 0, width, height);
        graphics.dispose();
        return backdrop = result;
    }

    private static List<Path> sources() throws Exception {
        List<Path> result = new ArrayList<>();
        for (String folder : new String[] {"shared-ui/src/main/java", "modern-ui/src/main/java", "menu-preview/stubs"}) {
            try (Stream<Path> files = Files.walk(mod.resolve(folder))) {
                files.filter(file -> file.toString().endsWith(".java")).forEach(result::add);
            }
        }
        return result;
    }

    private static long newest() throws Exception {
        long result = 0;
        for (Path file : sources()) result = Math.max(result, Files.getLastModifiedTime(file).toMillis());
        return result;
    }

    private static void reload() throws Exception {
        Path out = Files.createTempDirectory("icecore-menu-preview");
        String classes = System.getProperty("java.class.path");
        List<String> options = new ArrayList<>(Arrays.asList("-nowarn", "-proc:none", "-encoding", "UTF-8", "-d", out.toString(), "-cp", classes, "-sourcepath",
            String.join(File.pathSeparator, mod.resolve("menu-preview/stubs").toString(), mod.resolve("shared-ui/src/main/java").toString(), mod.resolve("modern-ui/src/main/java").toString()),
            mod.resolve("menu-preview/app/PreviewMenu.java").toString()));
        ByteArrayOutputStream errors = new ByteArrayOutputStream();
        if (ToolProvider.getSystemJavaCompiler().run(null, errors, errors, options.toArray(new String[0])) != 0) {
            problem = errors.toString();
            System.out.println(problem);
            return;
        }
        int page = menu == null ? -1 : menu.page();
        URLClassLoader loader = new URLClassLoader(new URL[] {out.toUri().toURL(), mod.resolve("shared-ui/src/main/resources").toUri().toURL()}, Preview.class.getClassLoader());
        PreviewHost next = (PreviewHost) loader.loadClass("PreviewMenu").getDeclaredConstructor().newInstance();
        if (page >= 0) next.page(page);
        problem = "";
        menu = next;
        System.out.println("shown #" + ++build);
    }
}
