package dev.icecore.client;

import net.minecraft.client.gui.GuiButton;
import net.minecraft.client.gui.GuiScreen;

import javax.imageio.ImageIO;
import javax.swing.JFileChooser;
import javax.swing.filechooser.FileNameExtensionFilter;
import java.awt.image.BufferedImage;
import java.io.File;
import java.io.IOException;

public final class IcecoreSkinEditorScreen extends GuiScreen {
    private static final int SIZE = 64;
    private static final int SCALE = 4;
    private static final int[] COLORS = {0xFF17191D, 0xFFFFFFFF, 0xFF0875F5, 0xFF39C879, 0xFFFFC857, 0xFFEF5360, 0xFF9B74FF, 0xFF6D7785};
    private final GuiScreen parent;
    private BufferedImage skin = new BufferedImage(SIZE, SIZE, BufferedImage.TYPE_INT_ARGB);
    private int selectedColor = COLORS[2];
    private String variant = "classic";
    private String status = "Import a skin PNG or paint on the transparent canvas.";

    public IcecoreSkinEditorScreen(GuiScreen parent) {
        this.parent = parent;
    }

    @Override
    public void initGui() {
        buttonList.clear();
        int x = width / 2 + 95;
        int y = height / 2 - 100;
        buttonList.add(new GuiButton(0, x, y, 150, 20, "Import PNG"));
        buttonList.add(new GuiButton(1, x, y + 28, 150, 20, "Apply to account"));
        buttonList.add(new GuiButton(2, x, y + 56, 150, 20, "Export PNG"));
        buttonList.add(new GuiButton(3, x, y + 84, 150, 20, "Model: Classic"));
        buttonList.add(new GuiButton(4, width / 2 - 100, height - 34, 200, 20, "Back"));
    }

    @Override
    public void drawScreen(int mouseX, int mouseY, float partialTicks) {
        drawDefaultBackground();
        int left = width / 2 - 180;
        int top = height / 2 - 130;
        drawString(fontRendererObj, "ICECORE Skin Editor", left, top - 24, 0xFFFFFFFF);
        for (int py = 0; py < SIZE; py++) {
            for (int px = 0; px < SIZE; px++) {
                int color = skin.getRGB(px, py);
                if ((color >>> 24) == 0) color = (((px / 8 + py / 8) & 1) == 0) ? 0xFF34383F : 0xFF282C32;
                drawRect(left + px * SCALE, top + py * SCALE, left + (px + 1) * SCALE, top + (py + 1) * SCALE, color);
            }
        }
        int paletteX = left;
        int paletteY = top + SIZE * SCALE + 8;
        for (int index = 0; index < COLORS.length; index++) {
            int x = paletteX + index * 24;
            drawRect(x, paletteY, x + 20, paletteY + 20, COLORS[index]);
            if (COLORS[index] == selectedColor) drawRect(x - 1, paletteY - 1, x + 21, paletteY + 1, 0xFFFFFFFF);
        }
        drawString(fontRendererObj, status, left, paletteY + 28, 0xFFCFD4DC);
        super.drawScreen(mouseX, mouseY, partialTicks);
    }

    @Override
    protected void mouseClicked(int mouseX, int mouseY, int mouseButton) throws IOException {
        super.mouseClicked(mouseX, mouseY, mouseButton);
        if (mouseButton != 0) return;
        int left = width / 2 - 180;
        int top = height / 2 - 130;
        int pixelX = (mouseX - left) / SCALE;
        int pixelY = (mouseY - top) / SCALE;
        if (pixelX >= 0 && pixelX < SIZE && pixelY >= 0 && pixelY < SIZE) {
            skin.setRGB(pixelX, pixelY, selectedColor);
            return;
        }
        int paletteIndex = (mouseX - left) / 24;
        int paletteY = top + SIZE * SCALE + 8;
        if (mouseY >= paletteY && mouseY < paletteY + 20 && paletteIndex >= 0 && paletteIndex < COLORS.length) {
            selectedColor = COLORS[paletteIndex];
        }
    }

    @Override
    protected void actionPerformed(GuiButton button) {
        if (button.id == 0) importPng();
        else if (button.id == 1) applySkin();
        else if (button.id == 2) exportPng();
        else if (button.id == 3) {
            variant = "classic".equals(variant) ? "slim" : "classic";
            button.displayString = "Model: " + ("classic".equals(variant) ? "Classic" : "Slim");
        } else if (button.id == 4) mc.displayGuiScreen(parent);
    }

    private void importPng() {
        JFileChooser chooser = new JFileChooser(mc.mcDataDir);
        chooser.setFileFilter(new FileNameExtensionFilter("Minecraft skin PNG", "png"));
        if (chooser.showOpenDialog(null) != JFileChooser.APPROVE_OPTION) return;
        try {
            BufferedImage image = ImageIO.read(chooser.getSelectedFile());
            if (image == null || image.getWidth() != SIZE || (image.getHeight() != SIZE && image.getHeight() != 32)) {
                throw new IOException("Skin must be a 64 by 64 or 64 by 32 PNG.");
            }
            BufferedImage converted = new BufferedImage(SIZE, SIZE, BufferedImage.TYPE_INT_ARGB);
            java.awt.Graphics graphics = converted.getGraphics();
            try {
                graphics.drawImage(image, 0, 0, null);
            } finally {
                graphics.dispose();
            }
            skin = converted;
            status = "Loaded " + chooser.getSelectedFile().getName();
        } catch (Exception error) {
            status = error.getMessage();
        }
    }

    private void applySkin() {
        try {
            IcecoreBridge.uploadSkin(skin, variant);
            status = "Skin saved and applied through your Minecraft account.";
        } catch (Exception error) {
            status = error.getMessage();
        }
    }

    private void exportPng() {
        JFileChooser chooser = new JFileChooser(mc.mcDataDir);
        chooser.setSelectedFile(new File("icecore-skin.png"));
        chooser.setFileFilter(new FileNameExtensionFilter("PNG image", "png"));
        if (chooser.showSaveDialog(null) != JFileChooser.APPROVE_OPTION) return;
        File file = chooser.getSelectedFile();
        if (!file.getName().toLowerCase().endsWith(".png")) file = new File(file.getParentFile(), file.getName() + ".png");
        try {
            ImageIO.write(skin, "png", file);
            status = "Exported " + file.getName();
        } catch (IOException error) {
            status = error.getMessage();
        }
    }
}