import java.awt.image.BufferedImage;

/** What the window needs from the (reloadable) menu code. */
public interface PreviewHost {
    BufferedImage frame(int width, int height, int mouseX, int mouseY);
    void press(int button, int x, int y);
    void hold(boolean down);
    void wheel(double amount);
    void key(int glfw, boolean escape, boolean enter, boolean backspace);
    void typed(int codepoint);
    int page();
    void page(int page);
}
