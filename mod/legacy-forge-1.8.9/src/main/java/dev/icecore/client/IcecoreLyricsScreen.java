package dev.icecore.client;

import net.minecraft.client.gui.GuiButton;
import net.minecraft.client.gui.GuiScreen;

import javax.swing.JFileChooser;
import javax.swing.filechooser.FileNameExtensionFilter;
import java.io.File;
import java.io.IOException;

public final class IcecoreLyricsScreen extends GuiScreen {
    private final GuiScreen parent;
    private volatile String status = "Load a timed .lrc file to place lyrics above your character.";
    private volatile boolean loading;

    public IcecoreLyricsScreen(GuiScreen parent) {
        this.parent = parent;
    }

    @Override
    public void initGui() {
        buttonList.clear();
        buttonList.add(new GuiButton(0, width / 2 - 100, height / 2 - 55, 200, 20, "Load LRC file"));
        buttonList.add(new GuiButton(1, width / 2 - 100, height / 2 - 25, 200, 20, "Lyrics: " + (IcecoreSettings.lyricsEnabled ? "On" : "Off")));
        buttonList.add(new GuiButton(3, width / 2 - 100, height / 2 + 15, 42, 20, "-"));
        buttonList.add(new GuiButton(4, width / 2 + 58, height / 2 + 15, 42, 20, "+"));
        buttonList.add(new GuiButton(5, width / 2 - 100, height / 2 + 45, 42, 20, "-"));
        buttonList.add(new GuiButton(6, width / 2 + 58, height / 2 + 45, 42, 20, "+"));
        buttonList.add(new GuiButton(2, width / 2 - 100, height - 34, 200, 20, "Back"));
    }

    @Override
    public void drawScreen(int mouseX, int mouseY, float partialTicks) {
        drawDefaultBackground();
        drawCenteredString(fontRendererObj, "Lyrics", width / 2, height / 2 - 105, 0xFFFFFFFF);
        drawCenteredString(fontRendererObj, status, width / 2, height / 2 - 82, 0xFFB8C0CA);
        drawString(fontRendererObj, "Height offset: " + String.format("%.2f", IcecoreSettings.lyricsHeightOffset), width / 2 - 45, height / 2 + 20, 0xFFF2F4F7);
        drawString(fontRendererObj, "Text scale: " + String.format("%.2f", IcecoreSettings.lyricsScale), width / 2 - 45, height / 2 + 50, 0xFFF2F4F7);
        if (IcecoreLyrics.hasLyrics()) drawCenteredString(fontRendererObj, IcecoreLyrics.currentLine(), width / 2, height / 2 + 95, 0xFF8EC5FF);
        super.drawScreen(mouseX, mouseY, partialTicks);
    }

    @Override
    protected void actionPerformed(GuiButton button) throws IOException {
        if (button.id == 0) loadFile();
        else if (button.id == 1) {
            IcecoreSettings.lyricsEnabled = !IcecoreSettings.lyricsEnabled;
            IcecoreSettings.save();
            button.displayString = "Lyrics: " + (IcecoreSettings.lyricsEnabled ? "On" : "Off");
        } else if (button.id == 2) mc.displayGuiScreen(parent);
        else if (button.id == 3 || button.id == 4) {
            IcecoreSettings.lyricsHeightOffset = Math.max(0.0F, Math.min(3.0F, IcecoreSettings.lyricsHeightOffset + (button.id == 3 ? -0.05F : 0.05F)));
            IcecoreSettings.save();
        } else if (button.id == 5 || button.id == 6) {
            IcecoreSettings.lyricsScale = Math.max(0.5F, Math.min(2.0F, IcecoreSettings.lyricsScale + (button.id == 5 ? -0.05F : 0.05F)));
            IcecoreSettings.save();
        }
    }

    private void loadFile() {
        if (loading) return;
        loading = true;
        status = "Choose an LRC file...";
        java.awt.EventQueue.invokeLater(() -> {
            JFileChooser chooser = new JFileChooser(mc.mcDataDir);
            chooser.setFileFilter(new FileNameExtensionFilter("Timed lyrics (.lrc)", "lrc"));
            if (chooser.showOpenDialog(null) != JFileChooser.APPROVE_OPTION) {
                loading = false;
                status = "No file selected.";
                return;
            }
            File file = chooser.getSelectedFile();
            new Thread(() -> {
                try {
                    IcecoreLyrics.load(file);
                    IcecoreSettings.lyricsPath = file.getAbsolutePath();
                    IcecoreSettings.lyricsEnabled = true;
                    IcecoreSettings.save();
                    status = "Loaded " + file.getName();
                } catch (Exception error) {
                    status = error.getMessage() == null ? "Could not load the LRC file." : error.getMessage();
                } finally {
                    loading = false;
                }
            }, "ICECORE lyrics file load").start();
        });
    }
}