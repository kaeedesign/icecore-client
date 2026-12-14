package dev.icecore.client;

import net.minecraft.client.gui.Gui;
import net.minecraft.client.gui.GuiScreen;
import net.minecraft.client.gui.GuiButton;
import net.minecraft.client.gui.GuiTextField;
import net.minecraft.client.audio.PositionedSoundRecord;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.GlStateManager;
import net.minecraft.client.resources.DefaultPlayerSkin;
import net.minecraft.util.ResourceLocation;
import com.mojang.authlib.GameProfile;
import com.mojang.authlib.minecraft.MinecraftProfileTexture;
import org.lwjgl.input.Keyboard;
import dev.icecore.client.media.IcecoreLyricsPage;
import dev.icecore.client.mods.IcecoreLegacyKeys;
import dev.icecore.client.mods.IcecoreHud;
import dev.icecore.client.mods.IcecoreModsPage;
import dev.icecore.client.mods.IcecoreWaypointsPage;
import dev.icecore.client.mods.IcecoreYourModsPage;
import dev.icecore.client.ui.IcecoreCapesPage;
import dev.icecore.client.ui.IcecoreHandsPage;
import dev.icecore.client.ui.IcecoreLook;
import dev.icecore.client.ui.IcecoreSound;
import dev.icecore.client.ui.IcecoreMenuLayout;
import dev.icecore.client.ui.IcecoreMenuTheme;
import dev.icecore.client.ui.IcecoreValueInput;
import dev.icecore.client.ui.IcecorePage;

import java.io.IOException;

import static dev.icecore.client.ui.IcecoreMenuLayout.*;

public final class IcecoreMenuScreen extends GuiScreen {
    private static final String[] FEATURES = {"Skin editor", "Hand position", "Spotify", "Lyrics", "Edit HUD"};
    private static final IcecoreModsPage.Features STATES = new IcecoreModsPage.Features() {
        @Override
        public String detail(int index) {
            return new String[] {"Paint your own skin", "Place and size of hands and items", "The song that is playing", "The lyrics of the song", "Move and resize everything"}[index];
        }

        @Override
        public boolean switches(int index) {
            return index > 0 && index < 4;
        }

        @Override
        public boolean on(int index) {
            return index == 1 ? dev.icecore.client.ui.IcecoreHands.enabled : index == 2 ? dev.icecore.client.media.IcecoreLyricsStyle.widget != 0 : dev.icecore.client.media.IcecoreLyricsStyle.enabled;
        }

        @Override
        public void flip(int index) {
            if (index == 1) {
                dev.icecore.client.ui.IcecoreHands.enabled = !dev.icecore.client.ui.IcecoreHands.enabled;
                dev.icecore.client.ui.IcecoreHands.save();
                return;
            }
            if (index == 2) dev.icecore.client.media.IcecoreLyricsStyle.widget = dev.icecore.client.media.IcecoreLyricsStyle.widget == 0 ? 3 : 0;
            else dev.icecore.client.media.IcecoreLyricsStyle.enabled = !dev.icecore.client.media.IcecoreLyricsStyle.enabled;
            dev.icecore.client.media.IcecoreLyricsStyle.save();
        }
    };
    static {
        dev.icecore.client.mods.IcecoreProfiles.features(FEATURES, STATES);
    }
    private static final String[] CATEGORIES = {"All", "Combat", "HUD", "Utility & QoL", "Visual"};
    private static final int[] CATEGORY_ICONS = {I_NONE, I_COMBAT, I_HUD, I_PREFERENCES, I_THEMES};
    private static final String[] NAV_LABELS = {"Global Search", "Mods", "Your Mods", "Waypoints", "Lyrics & Music", "Profiles", "Capes", "Themes", "Preferences"};
    private static final int[] NAV_ICONS = {I_SEARCH, I_MODS, I_KEYBINDS, I_MOVE, I_MUSIC, I_PROFILES, I_CAPE, I_THEMES, I_PREFERENCES};
    private static final int[] NAV_PAGES = {-1, 0, 7, 8, 5, 1, 9, 10, 3};
    private static final float[] NAV_Y = {47.0F, 87.0F, 108.5F, 130.0F, 151.5F, 173.0F, 213.5F, 235.0F, 256.5F};
    private static volatile ResourceLocation sessionSkin;
    private static volatile boolean sessionSkinRequested;
    private GuiTextField searchField;
    private long openedAt;
    private long pageChangedAt;
    private long lastFrameAt;
    private int category;
    private int page;
    private int backPage = -1;
    private int forwardPage = -1;
    private boolean blurApplied;
    private final float[] navHover = new float[NAV_LABELS.length];
    private final float[] chipHover = new float[CATEGORIES.length];
    private final IcecoreLyricsPage lyricsPage = new IcecoreLyricsPage();
    private final IcecoreHandsPage handsPage = new IcecoreHandsPage();
    private final IcecoreYourModsPage yourModsPage = new IcecoreYourModsPage();
    private final IcecoreWaypointsPage waypointsPage = new IcecoreWaypointsPage();
    private final dev.icecore.client.mods.IcecoreProfilesPage profilesPage = new dev.icecore.client.mods.IcecoreProfilesPage();
    private final IcecoreCapesPage capesPage = new IcecoreCapesPage();
    private final dev.icecore.client.mods.IcecoreThemesPage themesPage = new dev.icecore.client.mods.IcecoreThemesPage();
    private boolean choosingMenuKey;
    private final IcecoreModsPage modsPage = new IcecoreModsPage(FEATURES, STATES, new int[] {3, 1, 2, 2, 2});
    /** True while a key is being chosen, so the menu key does not close the menu. */
    static boolean capturingKey;
    private float searchHover;
    private float closeHover;

    @Override
    public void initGui() {
        buttonList.clear();
        long now = System.currentTimeMillis();
        if (openedAt == 0L) {
            openedAt = now;
            pageChangedAt = now;
            IcecoreLook.refresh();
            IcecoreSound.opened();
            if (IcecoreWaypointsPage.requested()) {
                page = 8;
                waypointsPage.opened();
            }
        }
        applyBackdropBlur();
        requestSessionSkin();
        IcecoreMenuLayout layout = layout();
        String query = searchField == null ? "" : searchField.getText();
        boolean focused = searchField != null && searchField.isFocused();
        searchField = new GuiTextField(100, fontRendererObj, Math.round(layout.x(SEARCH_X)), Math.round(layout.y(SEARCH_Y)),
            Math.round(layout.s(SEARCH_W)), Math.round(layout.s(SEARCH_H)));
        searchField.setMaxStringLength(36);
        searchField.setText(query);
        searchField.setFocused(focused);
        searchField.setEnableBackgroundDrawing(false);
        if (page == 3) addPreferenceButtons(layout);
    }

    private IcecorePage current() {
        return page == 7 ? yourModsPage : page == 8 ? waypointsPage : page == 1 ? profilesPage : page == 9 ? capesPage : page == 10 ? themesPage : null;
    }

    /** True while text is typed, so the menu key does not close the menu. */
    boolean wantsText() {
        if (IcecoreValueInput.active()) return true;
        return current() != null ? current().wantsText() : page == 0 && searchField != null && searchField.isFocused();
    }

    private IcecoreMenuLayout layout() {
        return new IcecoreMenuLayout(width, height, false);
    }

    private void requestSessionSkin() {
        if (sessionSkinRequested) return;
        sessionSkinRequested = true;
        try {
            GameProfile profile = mc.getSession().getProfile();
            mc.getSkinManager().loadProfileTextures(profile, (type, location, texture) -> {
                if (type == MinecraftProfileTexture.Type.SKIN) sessionSkin = location;
            }, false);
        } catch (RuntimeException ignored) {
            sessionSkin = null;
        }
    }

    private void applyBackdropBlur() {
        if (blurApplied || mc.theWorld == null || mc.entityRenderer.isShaderActive()) return;
        try {
            mc.entityRenderer.loadShader(new ResourceLocation("shaders/post/blur.json"));
            blurApplied = mc.entityRenderer.isShaderActive();
        } catch (RuntimeException ignored) {
            blurApplied = false;
        }
    }

    @Override
    public void onGuiClosed() {
        IcecoreSound.closed();
        IcecoreValueInput.finish();
        if (current() != null) current().finish();
        choosingMenuKey = false;
        modsPage.bind(null);
        capturingKey = false;
        if (blurApplied && mc.entityRenderer.isShaderActive()) mc.entityRenderer.stopUseShader();
        blurApplied = false;
    }

    private void addPreferenceButtons(IcecoreMenuLayout layout) {
        int x = Math.round(layout.x(CONTENT_X));
        int buttonWidth = Math.round(layout.s(CONTENT_RIGHT - CONTENT_X));
        int buttonHeight = Math.round(layout.s(20.0F));
        int[] rows = {20, 21, 23};
        for (int index = 0; index < rows.length; index++) {
            buttonList.add(new MenuButton(rows[index], x, Math.round(layout.y(PAGE_Y + index * 25.0F)), buttonWidth, buttonHeight, ""));
        }
        buttonList.add(new MenuButton(24, x, Math.round(layout.y(PAGE_Y + rows.length * 25.0F + 8.0F)), buttonWidth, buttonHeight, "Reset client settings"));
        updatePreferenceButtons();
    }

    private void updatePreferenceButtons() {
        for (Object entry : buttonList) {
            GuiButton button = (GuiButton) entry;
            switch (button.id) {
                case 20: button.displayString = "Client menu: " + (IcecoreSettings.clientMenuEnabled ? "On" : "Off"); break;
                case 21: button.displayString = "Open key: " + (choosingMenuKey ? "Key or mouse button..." : IcecoreClientMod.keyName(IcecoreSettings.menuKey)); break;
                case 23: button.displayString = "Open animation: " + (IcecoreSettings.menuAnimation ? "On" : "Off"); break;
                default: break;
            }
        }
    }

    @Override
    public void drawScreen(int mouseX, int mouseY, float partialTicks) {
        long now = System.currentTimeMillis();
        float step = lastFrameAt == 0L ? 1.0F : Math.min(1.0F, (now - lastFrameAt) / 1000.0F * 16.0F);
        lastFrameAt = now;
        boolean animate = IcecoreSettings.menuAnimation;
        float fade = animate ? ease((now - openedAt) / 260.0F) : 1.0F;
        float pageFade = animate ? ease((now - pageChangedAt) / 180.0F) : 1.0F;
        int alpha = Math.max(0, Math.min(255, (int) (fade * 255)));
        int contentAlpha = (int) (alpha * pageFade);
        int accent = accentColor();
        if (page == 3) updatePreferenceButtons();
        IcecoreMenuLayout layout = layout();

        if (mc.theWorld == null) drawGradientRect(0, 0, width, height, 0xFF0F1418, 0xFF181E25);
        else if (!blurApplied) drawDefaultBackground();
        IcecoreMenuTheme.beginFrame(width, height);
        GlStateManager.pushMatrix();
        float rise = (1.0F - fade) * 8.0F * layout.scale;
        GlStateManager.translate(0.0F, rise, 0.0F);
        IcecoreMenuTheme.translate(0.0F, rise);

        layout.window(alpha);
        layout.logo("IceCore", accent, alpha);
        layout.section("MODS & OPTIONS", 69.0F, alpha);
        layout.section("PERSONALIZATION", 195.5F, alpha);
        for (int index = 0; index < NAV_LABELS.length; index++) {
            navHover[index] = IcecoreMenuLayout.approach(navHover[index], layout.navHit(mouseX, mouseY, NAV_Y[index]), step);
            boolean active = NAV_PAGES[index] == page || NAV_PAGES[index] == -1 && page == 0 && searchField.isFocused();
            if (NAV_PAGES[index] == 0 && searchField.isFocused()) active = false;
            layout.nav(NAV_ICONS[index], NAV_LABELS[index], NAV_Y[index], active, navHover[index], accent, alpha);
        }
        layout.profile(mc.getSession().getUsername(), "Forge 1.8.9", alpha);

        boolean modSettings = page == 0 && modsPage.settingsOpen();
        layout.header(page == 0 ? modsPage.title() : pageName(), true, backPage >= 0 || modSettings || current() != null && current().canGoBack(), forwardPage >= 0, alpha);
        closeHover = IcecoreMenuLayout.approach(closeHover, layout.closeHit(mouseX, mouseY), step);
        layout.close(closeHover, alpha);
        if (modSettings) {
            modsPage.draw(layout, mouseX, mouseY, step, searchField.getText(), category, contentAlpha);
        } else if (page == 0) {
            searchHover = IcecoreMenuLayout.approach(searchHover, layout.searchHit(mouseX, mouseY), step);
            layout.search(searchField.getText(), "Search mods...", searchField.isFocused(), searchHover, accent, alpha);
            drawCategories(layout, mouseX, mouseY, step, accent, contentAlpha);
            modsPage.draw(layout, mouseX, mouseY, step, searchField.getText(), category, contentAlpha);
        } else if (current() != null) {
            current().draw(layout, mouseX, mouseY, step, contentAlpha);
        } else if (page == 5) {
            lyricsPage.draw(layout, mouseX, mouseY, step, contentAlpha);
        } else if (page == 6) {
            handsPage.draw(layout, mouseX, mouseY, step, contentAlpha);
        } else {
            drawPage(layout, mouseX, mouseY, accent, contentAlpha);
        }
        GlStateManager.popMatrix();
        IcecoreMenuTheme.endFrame();
        // NanoVG paints the panels when the frame ends, so the head goes on top afterwards.
        drawAvatar(layout, alpha);
        super.drawScreen(mouseX, mouseY, partialTicks);
    }

    private static float ease(float progress) {
        float clamped = Math.max(0.0F, Math.min(1.0F, progress));
        return 1.0F - (float) Math.pow(1.0F - clamped, 3.0F);
    }

    private void drawAvatar(IcecoreMenuLayout layout, int alpha) {
        ResourceLocation skin = mc.thePlayer != null ? mc.thePlayer.getLocationSkin() : sessionSkin;
        if (skin == null) {
            try {
                skin = DefaultPlayerSkin.getDefaultSkin(mc.getSession().getProfile().getId());
            } catch (RuntimeException ignored) {
                skin = DefaultPlayerSkin.getDefaultSkinLegacy();
            }
        }
        int x = Math.round(layout.avatarX());
        int y = Math.round(layout.avatarY());
        int size = Math.max(1, Math.round(layout.avatarSize()));
        if (mc.getTextureManager().getTexture(skin) == null) {
            skin = DefaultPlayerSkin.getDefaultSkinLegacy();
        }
        GlStateManager.setActiveTexture(net.minecraft.client.renderer.OpenGlHelper.defaultTexUnit);
        mc.getTextureManager().bindTexture(skin);
        // NanoVG binds textures behind GlStateManager, so bind the skin for real.
        org.lwjgl.opengl.GL11.glBindTexture(org.lwjgl.opengl.GL11.GL_TEXTURE_2D, mc.getTextureManager().getTexture(skin).getGlTextureId());
        GlStateManager.enableTexture2D();
        org.lwjgl.opengl.GL11.glEnable(org.lwjgl.opengl.GL11.GL_TEXTURE_2D);
        GlStateManager.enableBlend();
        GlStateManager.color(1.0F, 1.0F, 1.0F, alpha / 255.0F);
        Gui.drawScaledCustomSizeModalRect(x, y, 8.0F, 8.0F, 8, 8, size, size, 64.0F, 64.0F);
        Gui.drawScaledCustomSizeModalRect(x, y, 40.0F, 8.0F, 8, 8, size, size, 64.0F, 64.0F);
        GlStateManager.color(1.0F, 1.0F, 1.0F, 1.0F);
    }

    private void drawCategories(IcecoreMenuLayout layout, int mouseX, int mouseY, float step, int accent, int alpha) {
        float chipX = CONTENT_X;
        for (int index = 0; index < CATEGORIES.length; index++) {
            float chipWidth = layout.chipWidth(CATEGORIES[index], CATEGORY_ICONS[index]);
            chipHover[index] = IcecoreMenuLayout.approach(chipHover[index], layout.hit(mouseX, mouseY, chipX, CHIP_Y, chipWidth, CHIP_H), step);
            layout.chip(chipX, CATEGORIES[index], CATEGORY_ICONS[index], index == category, chipHover[index], accent, alpha);
            chipX += chipWidth + 5.0F;
        }
    }

    private void drawPage(IcecoreMenuLayout layout, int mouseX, int mouseY, int accent, int alpha) {
        if (page == 3) return;
        String title = "Profiles";
        String body = "Signed in as " + mc.getSession().getUsername();
        layout.rect(CONTENT_X, PAGE_Y, CONTENT_RIGHT - CONTENT_X, 44.0F, 5.0F, IcecoreMenuLayout.alpha(CARD, alpha));
        layout.text(title, CONTENT_X + 10.0F, PAGE_Y + 15.0F, 8.0F, IcecoreMenuTheme.FONT_SEMIBOLD, IcecoreMenuLayout.alpha(TEXT, alpha));
        layout.text(body, CONTENT_X + 10.0F, PAGE_Y + 29.0F, 6.5F, IcecoreMenuTheme.FONT_REGULAR, IcecoreMenuLayout.alpha(MUTED, alpha));
    }

    private String pageName() {
        if (current() != null) return current().title();
        return page == 1 ? "Profiles" : page == 3 ? "Preferences" : page == 5 ? "Lyrics & Music" : "Hand position";
    }

    private void navigateTo(int nextPage) {
        if (nextPage == page) return;
        backPage = page;
        forwardPage = -1;
        showPage(nextPage);
    }

    private void showPage(int nextPage) {
        IcecoreValueInput.finish();
        if (current() != null) current().finish();
        page = nextPage;
        if (current() != null) current().opened();
        choosingMenuKey = false;
        pageChangedAt = System.currentTimeMillis();
        modsPage.closeSettings();
        capturingKey = false;
        initGui();
    }

    private void playClick() {
        if (IcecoreSound.click()) return;
        mc.getSoundHandler().playSound(PositionedSoundRecord.create(new ResourceLocation("gui.button.press"), 1.0F));
    }

    @Override
    protected void mouseClicked(int mouseX, int mouseY, int mouseButton) throws IOException {
        IcecoreValueInput.finish();
        IcecoreMenuLayout layout = layout();
        if (mouseButton > 0 && modsPage.listening()) {
            modsPage.bindMouse(mouseButton + 1);
            capturingKey = false;
            return;
        }
        if (choosingMenuKey) {
            chooseMenuKey(mouseButton > 0 ? "MOUSE" + (mouseButton + 1) : null);
            return;
        }
        if (mouseButton == 1 && current() != null) {
            if (current().click(layout, mouseX, mouseY, true)) playClick();
            openRequested();
            return;
        }
        if (mouseButton == 1 && page == 0) {
            openFeature(modsPage.click(layout, mouseX, mouseY, true, searchField.getText(), category));
            capturingKey = modsPage.listening();
        }
        if (mouseButton != 0) return;
        searchField.setFocused(page == 0 && !modsPage.settingsOpen() && layout.searchHit(mouseX, mouseY));
        if (current() != null && (mouseX < layout.x(CONTENT_X) || mouseY < layout.y(CHIP_Y))) current().finish();
        if (layout.closeHit(mouseX, mouseY)) {
            mc.displayGuiScreen(null);
            return;
        }
        if (page == 0 && modsPage.settingsOpen() && layout.backHit(mouseX, mouseY)) {
            modsPage.closeSettings();
            capturingKey = false;
            return;
        }
        if (layout.backHit(mouseX, mouseY) && current() != null && current().back()) return;
        if (layout.backHit(mouseX, mouseY) && backPage >= 0) {
            int previous = backPage;
            forwardPage = page;
            backPage = -1;
            showPage(previous);
            return;
        }
        if (layout.forwardHit(mouseX, mouseY) && forwardPage >= 0) {
            int next = forwardPage;
            backPage = page;
            forwardPage = -1;
            showPage(next);
            return;
        }
        for (int index = 0; index < NAV_LABELS.length; index++) {
            if (!layout.navHit(mouseX, mouseY, NAV_Y[index])) continue;
            playClick();
            modsPage.closeSettings();
            navigateTo(Math.max(0, NAV_PAGES[index]));
            if (NAV_PAGES[index] < 0) searchField.setFocused(true);
            return;
        }
        if (current() != null) {
            if (current().click(layout, mouseX, mouseY, false)) playClick();
            openRequested();
            return;
        }
        if (page == 5) {
            if (lyricsPage.click(layout, mouseX, mouseY)) playClick();
            return;
        }
        if (page == 6) {
            if (handsPage.click(layout, mouseX, mouseY)) playClick();
            return;
        }
        if (page != 0) {
            if (page == 3) super.mouseClicked(mouseX, mouseY, mouseButton);
            return;
        }
        if (modsPage.settingsOpen()) {
            openFeature(modsPage.click(layout, mouseX, mouseY, false, searchField.getText(), category));
            capturingKey = modsPage.listening();
            return;
        }
        float chipX = CONTENT_X;
        for (int index = 0; index < CATEGORIES.length; index++) {
            float chipWidth = layout.chipWidth(CATEGORIES[index], CATEGORY_ICONS[index]);
            if (layout.hit(mouseX, mouseY, chipX, CHIP_Y, chipWidth, CHIP_H)) {
                if (category != index) pageChangedAt = System.currentTimeMillis();
                category = index;
                playClick();
                return;
            }
            chipX += chipWidth + 5.0F;
        }
        openFeatureAt(layout, mouseX, mouseY);
    }

    @Override
    protected void actionPerformed(GuiButton button) {
        switch (button.id) {
            case 20:
                IcecoreSettings.clientMenuEnabled = !IcecoreSettings.clientMenuEnabled;
                break;
            case 21:
                choosingMenuKey = capturingKey = true;
                break;
            case 23:
                IcecoreSettings.menuAnimation = !IcecoreSettings.menuAnimation;
                break;
            case 24:
                IcecoreLook.choose(-1);
                IcecoreSettings.clientMenuEnabled = true;
                IcecoreSettings.menuKey = "RSHIFT";
                IcecoreSettings.menuAnimation = true;
                IcecoreClientMod.refreshMenuKey();
                break;
            default:
                return;
        }
        IcecoreSettings.save();
        updatePreferenceButtons();
    }

    private void chooseMenuKey(String key) {
        choosingMenuKey = capturingKey = false;
        if (key != null && IcecoreLegacyKeys.code(key) != Keyboard.KEY_NONE) {
            IcecoreSettings.menuKey = key;
            IcecoreClientMod.refreshMenuKey();
            IcecoreSettings.save();
        }
        updatePreferenceButtons();
    }

    private void openFeatureAt(IcecoreMenuLayout layout, int mouseX, int mouseY) {
        openFeature(modsPage.click(layout, mouseX, mouseY, false, searchField.getText(), category));
    }

    private void openRequested() {
        if (!IcecoreModsPage.requested()) return;
        navigateTo(0);
        modsPage.openRequested();
    }

    private void openFeature(int index) {
        if (index == IcecoreModsPage.NONE) return;
        playClick();
        if (index == IcecoreModsPage.WAYPOINTS) navigateTo(8);
        if (index == 0) mc.displayGuiScreen(new IcecoreSkinEditorScreen(this));
        else if (index == 1) navigateTo(6);
        else if (index == 4) mc.displayGuiScreen(new IcecoreHudEditorScreen(this));
        else if (index > 0) navigateTo(5);
    }

    @Override
    public void handleMouseInput() throws IOException {
        super.handleMouseInput();
        int wheel = org.lwjgl.input.Mouse.getEventDWheel();
        if (wheel != 0) IcecoreValueInput.finish();
        if (current() != null) current().scroll(wheel);
        if (page == 0) modsPage.scroll(wheel);
        else if (page == 5) lyricsPage.scroll(wheel);
    }

    @Override
    protected void keyTyped(char typedChar, int keyCode) throws IOException {
        if (IcecoreValueInput.active()) {
            IcecoreValueInput.key(keyCode == 1, keyCode == 28 || keyCode == 156, keyCode == 14);
            IcecoreValueInput.typed(typedChar);
            return;
        }
        if (choosingMenuKey) {
            chooseMenuKey(keyCode == Keyboard.KEY_ESCAPE || keyCode == 0 ? null : Keyboard.getKeyName(keyCode));
            return;
        }
        if (current() != null) {
            if (current().key(keyCode == 1, keyCode == 28 || keyCode == 156, keyCode == 14)) {
                if (keyCode != 1 && keyCode != 28 && keyCode != 156 && keyCode != 14) current().typed(typedChar);
                return;
            }
            if (keyCode == 1 && current().back()) return;
        }
        if (modsPage.listening()) {
            modsPage.bind(keyCode == Keyboard.KEY_ESCAPE ? IcecoreHud.NO_KEY : keyCode == 0 ? null : Keyboard.getKeyName(keyCode));
            capturingKey = false;
            return;
        }
        if (keyCode == Keyboard.KEY_ESCAPE && page == 0 && modsPage.settingsOpen()) {
            modsPage.closeSettings();
            return;
        }
        if (keyCode == Keyboard.KEY_ESCAPE) {
            mc.displayGuiScreen(null);
            return;
        }
        if (page == 0 && searchField.textboxKeyTyped(typedChar, keyCode)) return;
        super.keyTyped(typedChar, keyCode);
    }

    @Override
    public boolean doesGuiPauseGame() {
        return false;
    }

    private static int accentColor() {
        return IcecoreSettings.accentColor = IcecoreLook.use();
    }

    private final class MenuButton extends GuiButton {
        private float hover;

        private MenuButton(int id, int x, int y, int width, int height, String label) {
            super(id, x, y, width, height, label);
        }

        @Override
        public void drawButton(Minecraft minecraft, int mouseX, int mouseY) {
            if (!visible) return;
            IcecoreMenuLayout layout = layout();
            hovered = mouseX >= xPosition && mouseY >= yPosition && mouseX < xPosition + width && mouseY < yPosition + height;
            hover = IcecoreMenuLayout.approach(hover, hovered, 0.3F);
            layout.glass((xPosition - layout.x(0.0F)) / layout.scale, (yPosition - layout.y(0.0F)) / layout.scale, width / layout.scale, height / layout.scale, 6.5F, hover, 0, 255);
            int split = displayString.indexOf(": ");
            String label = split < 0 ? displayString : displayString.substring(0, split);
            float centerY = yPosition + height / 2.0F;
            float textY = centerY - layout.s(7.0F * 0.70F);
            IcecoreMenuTheme.drawStyled(label, xPosition + layout.s(10.0F), textY, TEXT, layout.scale, 7.0F, IcecoreMenuTheme.FONT_MEDIUM);
            if (split >= 0) {
                String value = displayString.substring(split + 2);
                int valueWidth = IcecoreMenuTheme.widthStyled(value, layout.scale, 7.0F, 0.0F, IcecoreMenuTheme.FONT_SEMIBOLD);
                IcecoreMenuTheme.drawStyled(value, xPosition + width - layout.s(10.0F) - valueWidth, textY, accentColor(), layout.scale, 7.0F, IcecoreMenuTheme.FONT_SEMIBOLD);
            }
        }
    }
}
