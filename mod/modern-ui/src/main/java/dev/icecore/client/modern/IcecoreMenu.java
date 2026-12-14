package dev.icecore.client.modern;

import dev.icecore.client.media.IcecoreLyricsPage;
import dev.icecore.client.mods.IcecoreHud;
import dev.icecore.client.mods.IcecoreModsPage;
import dev.icecore.client.mods.IcecoreThemesPage;
import dev.icecore.client.mods.IcecoreWaypointsPage;
import dev.icecore.client.mods.IcecoreYourModsPage;
import dev.icecore.client.ui.IcecoreHandsPage;
import dev.icecore.client.ui.IcecoreLook;
import dev.icecore.client.ui.IcecoreMenuLayout;
import dev.icecore.client.ui.IcecoreMenuTheme;
import dev.icecore.client.ui.IcecoreValueInput;
import dev.icecore.client.ui.IcecorePage;
import dev.icecore.client.ui.IcecoreSkinsPage;
import dev.icecore.client.ui.IcecoreSound;

import java.util.List;

import static dev.icecore.client.ui.IcecoreMenuLayout.*;

/** The ICECORE menu: the same pages and layout as the 1.8.9 clients, independent of the Minecraft version. */
public final class IcecoreMenu {
    private static final String[] FEATURES = {"Client menu", "Now playing", "Music HUD", "360\u00b0 View", "Hand position"};
    private static final IcecoreModsPage.Features STATES = new IcecoreModsPage.Features() {
        @Override
        public String detail(int index) {
            return new String[] {"The menu key. Ctrl + it always works", "The song that is playing, and lyrics", "The music box on your screen", "Look around without turning", "Place and size of hands and items"}[index];
        }

        @Override
        public boolean switches(int index) {
            return true;
        }

        @Override
        public boolean on(int index) {
            switch (index) {
                case 0: return IcecoreModernClient.clientMenuEnabled;
                case 1: return dev.icecore.client.media.IcecoreLyricsStyle.enabled;
                case 2: return dev.icecore.client.media.IcecoreLyricsStyle.widget != 0;
                case 3: return IcecoreModernClient.freelookEnabled;
                default: return dev.icecore.client.ui.IcecoreHands.enabled;
            }
        }

        @Override
        public void flip(int index) {
            switch (index) {
                case 0: IcecoreModernClient.clientMenuEnabled = !IcecoreModernClient.clientMenuEnabled; break;
                case 1: dev.icecore.client.media.IcecoreLyricsStyle.enabled = !dev.icecore.client.media.IcecoreLyricsStyle.enabled; break;
                case 2: dev.icecore.client.media.IcecoreLyricsStyle.widget = dev.icecore.client.media.IcecoreLyricsStyle.widget == 0 ? 3 : 0; break;
                case 3: IcecoreModernClient.freelookEnabled = !IcecoreModernClient.freelookEnabled; break;
                default: dev.icecore.client.ui.IcecoreHands.enabled = !dev.icecore.client.ui.IcecoreHands.enabled; break;
            }
            if (index == 1 || index == 2) dev.icecore.client.media.IcecoreLyricsStyle.save();
            else if (index == 4) dev.icecore.client.ui.IcecoreHands.save();
            else IcecoreModernClient.save();
        }
    };
    static {
        dev.icecore.client.mods.IcecoreProfiles.features(FEATURES, STATES);
    }
    private static final String[] CATEGORIES = {"All", "Combat", "HUD", "Utility & QoL", "Visual"};
    private static final int[] CATEGORY_ICONS = {I_NONE, I_COMBAT, I_HUD, I_PREFERENCES, I_THEMES};
    private static final String[] NAV_LABELS = {"Edit HUD", "Global Search", "Mods", "Your Mods", "Waypoints", "Lyrics & Music", "Profiles", "Skins", "Themes", "Preferences", "Friends"};
    private static final int[] NAV_ICONS = {I_HUD, I_SEARCH, I_MODS, I_KEYBINDS, I_MOVE, I_MUSIC, I_PROFILES, I_SKIN, I_THEMES, I_PREFERENCES, I_FRIENDS};
    private static final int[] NAV_PAGES = {-2, -1, 0, 11, 12, 1, 5, 8, 14, 3, 15};
    private static final float[] NAV_Y = {47.0F, 68.0F, 108.0F, 129.5F, 151.0F, 172.5F, 194.0F, 234.5F, 256.0F, 277.5F, 299.0F};
    private static final int SKINS_PAGE = 8;
    private static final int FREELOOK_PAGE = 9;
    private static final int HANDS_PAGE = 10;
    private static final int YOUR_MODS_PAGE = 11;
    private static final int WAYPOINTS_PAGE = 12;
    private static final int THEMES_PAGE = 14;
    private static final int FRIENDS_PAGE = 15;
    private final dev.icecore.client.ui.IcecoreFriendsPage friendsPage = new dev.icecore.client.ui.IcecoreFriendsPage();
    private final IcecoreLyricsPage lyricsPage = new IcecoreLyricsPage();
    private final IcecoreHandsPage handsPage = new IcecoreHandsPage();
    private final IcecoreYourModsPage yourModsPage = new IcecoreYourModsPage();
    private final IcecoreWaypointsPage waypointsPage = new IcecoreWaypointsPage();
    private final dev.icecore.client.mods.IcecoreProfilesPage profilesPage = new dev.icecore.client.mods.IcecoreProfilesPage();
    private final IcecoreThemesPage themesPage = new IcecoreThemesPage();
    private final IcecoreSkinsPage skinsPage = new IcecoreSkinsPage(new SavedSkins());
    private final IcecoreModsPage modsPage = new IcecoreModsPage(FEATURES, STATES, new int[] {3, 2, 2, 3, 1});
    private long openedAt;
    private long pageChangedAt;
    private long lastFrameAt;
    private int category;
    private int page;
    private float layoutScaleY = 1.0F;
    private int backPage = -1;
    private int forwardPage = -1;
    private final float[] navHover = new float[NAV_LABELS.length];
    private final float[] chipHover = new float[CATEGORIES.length];
    private float searchHover;
    private float closeHover;
    private String searchQuery = "";
    private boolean searchFocused;
    /** What the menu needs from the Minecraft screen that hosts it. */
    public interface Host {
        String username();
        String versionLabel();
        void playClick();
        void close();
        void openHudEditor();
    }

    /** The launcher's skins, as this version of the game keeps them. */
    private static final class SavedSkins implements IcecoreSkinsPage.Store {
        @Override
        public List<IcecoreSkinsPage.Entry> skins() {
            List<IcecoreSkinsPage.Entry> result = new java.util.ArrayList<>();
            for (IcecoreSkins.Skin skin : IcecoreSkins.skins()) {
                result.add(new IcecoreSkinsPage.Entry(skin.id, skin.name, skin.capeId, skin.slim, skin.selected, IcecoreSkins.applying(skin)));
            }
            return result;
        }

        @Override
        public boolean loading() {
            return IcecoreSkins.loading();
        }

        @Override
        public String status() {
            return IcecoreSkins.status();
        }

        @Override
        public void refresh() {
            IcecoreSkins.refresh();
        }

        @Override
        public void apply(String id) {
            for (IcecoreSkins.Skin skin : IcecoreSkins.skins()) {
                if (skin.id.equals(id) && (!skin.selected || IcecoreSkins.applied() != skin)) IcecoreSkins.apply(skin);
            }
        }

        @Override
        public void importFile(boolean slim) {
            IcecoreSkins.importFile(slim);
        }

        @Override
        public void importUsername(String name) {
            IcecoreSkins.importUsername(name);
        }
    }

    /** Where a skin's 3D model goes, in GUI pixels. */
    public static final class ModelSlot {
        public final IcecoreSkins.Skin skin;
        public final int left, top, right, bottom;
        public final float spin;

        ModelSlot(IcecoreSkins.Skin skin, float left, float top, float right, float bottom, float spin) {
            this.skin = skin;
            this.left = Math.round(left);
            this.top = Math.round(top);
            this.right = Math.round(right);
            this.bottom = Math.round(bottom);
            this.spin = spin;
        }
    }

    private final Host host;
    private int width;
    private int height;

    public IcecoreMenu(Host host) {
        this.host = host;
        openedAt = pageChangedAt = System.currentTimeMillis();
        IcecoreLook.refresh();
        IcecoreSound.opened();
        if (IcecoreWaypointsPage.requested()) {
            page = WAYPOINTS_PAGE;
            waypointsPage.opened();
        }
    }

    public void resize(int width, int height) {
        this.width = width;
        this.height = height;
    }

    private IcecorePage current() {
        return page == YOUR_MODS_PAGE ? yourModsPage : page == WAYPOINTS_PAGE ? waypointsPage : page == 5 ? profilesPage : page == SKINS_PAGE ? skinsPage : page == THEMES_PAGE ? themesPage : page == FRIENDS_PAGE ? friendsPage : null;
    }

    public void closed() {
        IcecoreSound.closed();
        IcecoreValueInput.finish();
        if (current() != null) current().finish();
        listeningRow = -1;
        capturingKey = false;
        modsPage.bind(null);
        searchFocused = false;
    }

    public float openProgress() {
        return IcecoreModernClient.menuAnimation ? ease((System.currentTimeMillis() - openedAt) / 260.0F) : 1.0F;
    }

    /** True while a text field has focus, so the menu key is typed instead of closing the menu. */
    public boolean wantsText() {
        if (IcecoreValueInput.active()) return true;
        if (current() != null) return current().wantsText();
        return page == 0 && searchFocused && !modsPage.settingsOpen();
    }

    /** Everything the menu paints, including its shadow, in GUI pixels: left, top, right, bottom. */
    public float[] bounds() {
        IcecoreMenuLayout layout = layout();
        return new float[] {Math.max(0.0F, layout.x(-16.0F)), Math.max(0.0F, layout.y(-16.0F)),
            Math.min(width, layout.x(WIDTH + 16.0F)), Math.min(height, layout.y(layout.height + 22.0F))};
    }

    /** The player head in the profile box, in GUI pixels: x, y, size. */
    public float[] avatar() {
        IcecoreMenuLayout layout = layout();
        return new float[] {layout.avatarX(), layout.avatarY(), layout.avatarSize()};
    }

    /** The skins page paints its own models since it looks like the launcher's. */
    public List<ModelSlot> models() {
        return java.util.Collections.emptyList();
    }

    public boolean scroll(double amount) {
        IcecoreValueInput.finish();
        if (current() != null) return current().scroll(amount);
        if (page == 1) return lyricsPage.scroll(amount);
        return page == 0 && modsPage.scroll(amount);
    }

    /** Right clicks open a mod's settings or step a setting back. */
    public void rightClick(int mouseX, int mouseY) {
        IcecoreValueInput.finish();
        if (current() != null) {
            if (current().click(layout(), mouseX, mouseY, true)) playClick();
            openRequested();
            return;
        }
        if (page == 1 && !layout().navHit(mouseX, mouseY, NAV_Y[0])) {
            if (lyricsPage.click(layout(), mouseX, mouseY, true)) playClick();
            return;
        }
        if (page != 0 || layout().navHit(mouseX, mouseY, NAV_Y[0])) return;
        openFeature(modsPage.click(layout(), mouseX, mouseY, true, searchQuery, category));
        capturingKey = modsPage.listening();
    }

    public void click(int mouseX, int mouseY) {
        IcecoreValueInput.finish();
        IcecoreMenuLayout layout = layout();
        searchFocused = page == 0 && !modsPage.settingsOpen() && layout.searchHit(mouseX, mouseY);
        if (searchFocused) return;
        if (current() != null && (mouseX < layout.x(CONTENT_X) || mouseY < layout.y(CHIP_Y))) current().finish();
        if (layout.closeHit(mouseX, mouseY)) {
            host.close();
            return;
        }
        if (layout.backHit(mouseX, mouseY)) {
            if (page == 0 && modsPage.settingsOpen()) {
                modsPage.closeSettings();
                capturingKey = false;
                return;
            }
            if (current() == null || !current().back()) navigateBack();
            return;
        }
        if (layout.forwardHit(mouseX, mouseY)) {
            navigateForward();
            return;
        }
        for (int index = 0; index < NAV_LABELS.length; index++) {
            if (!layout.navHit(mouseX, mouseY, NAV_Y[index])) continue;
            playClick();
            if (NAV_PAGES[index] == -2) {
                host.openHudEditor();
            } else if (NAV_PAGES[index] == -1) {
                navigateTo(0);
                searchFocused = true;
            } else {
                modsPage.closeSettings();
                navigateTo(NAV_PAGES[index]);
            }
            return;
        }
        if (settingsPage()) {
            for (int row = 0; row < settingCount(); row++) {
                if (!layout.hit(mouseX, mouseY, CONTENT_X, SET_Y + row * SET_STEP, CONTENT_RIGHT - CONTENT_X, SET_H)) continue;
                playClick();
                if (!typeSetting(layout, row, mouseX, mouseY)) changeSetting(row);
                return;
            }
            listeningRow = -1;
            capturingKey = false;
            return;
        }
        if (current() != null) {
            if (current().click(layout, mouseX, mouseY, false)) playClick();
            openRequested();
            return;
        }
        if (page == 1) {
            if (lyricsPage.click(layout, mouseX, mouseY)) playClick();
            return;
        }
        if (page == HANDS_PAGE) {
            if (handsPage.click(layout, mouseX, mouseY)) playClick();
            return;
        }
        if (page != 0) return;
        if (modsPage.settingsOpen()) {
            openFeature(modsPage.click(layout, mouseX, mouseY, false, searchQuery, category));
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
        openFeature(modsPage.click(layout, mouseX, mouseY, false, searchQuery, category));
    }

    private void openRequested() {
        if (!IcecoreModsPage.requested()) return;
        navigateTo(0);
        modsPage.openRequested();
    }

    private void openFeature(int index) {
        if (index != IcecoreModsPage.NONE) playClick();
        if (index == IcecoreModsPage.WAYPOINTS) navigateTo(WAYPOINTS_PAGE);
        if (index == 2) host.openHudEditor();
        else if (index >= 0) navigateTo(index == 0 ? 3 : index == 3 ? FREELOOK_PAGE : index == 4 ? HANDS_PAGE : 1);
    }

    /** A mouse button for a key that is being bound (1 left, 2 right, 3 middle, 4 and up at the side). True when it was used. */
    public boolean mouse(int button) {
        if (button < 2) return false;
        if (modsPage.listening()) {
            modsPage.bindMouse(button);
            capturingKey = false;
            boundAt = System.currentTimeMillis();
            return true;
        }
        if (listeningRow < 0) return false;
        bindName("MOUSE" + button);
        return true;
    }

    /** True right after a key was bound: pressing it then is not meant to use it yet. */
    public static boolean justBound() {
        return System.currentTimeMillis() - boundAt < 400L;
    }

    /** Returns true when the key was used; otherwise the screen handles it (Escape closes the menu). */
    public boolean key(int keyCode, boolean escape, boolean enter, boolean backspace) {
        if (IcecoreValueInput.key(escape, enter, backspace)) return true;
        if (current() != null) {
            if (current().key(escape, enter, backspace)) return true;
            if (escape && current().back()) return true;
        }
        if (modsPage.listening()) {
            modsPage.bind(escape ? IcecoreHud.NO_KEY : IcecoreKeys.name(keyCode));
            capturingKey = false;
            boundAt = System.currentTimeMillis();
            return true;
        }
        if (escape && page == 0 && modsPage.settingsOpen()) {
            modsPage.closeSettings();
            return true;
        }
        if (listeningRow >= 0) {
            bindKey(keyCode, escape);
            return true;
        }
        if (escape && wantsText()) {
            searchFocused = false;
            return true;
        }
        if (page == 0 && searchFocused) {
            if (backspace && !searchQuery.isEmpty()) searchQuery = searchQuery.substring(0, searchQuery.length() - 1);
            return true;
        }
        return false;
    }

    public boolean typed(int codepoint) {
        if (codepoint < 32 || codepoint == 127 || codepoint > 0xFFFF || !wantsText()) return false;
        char character = (char) codepoint;
        if (IcecoreValueInput.typed(character)) return true;
        if (current() != null) return current().typed(character);
        if (searchQuery.length() < 36) searchQuery += character;
        return true;
    }

    private void playClick() {
        if (!IcecoreSound.click()) host.playClick();
    }

    private IcecoreMenuLayout layout() {
        IcecoreMenuLayout layout = new IcecoreMenuLayout(width, height, false);
        layoutScaleY = layout.scale;
        return layout;
    }

    private static float ease(float progress) {
        float clamped = Math.max(0.0F, Math.min(1.0F, progress));
        return 1.0F - (float) Math.pow(1.0F - clamped, 3.0F);
    }

    /** Paints one frame with the theme; the fade-in of the whole window is applied when the picture is shown. */
    public void draw(int mouseX, int mouseY) {
        long now = System.currentTimeMillis();
        boolean animate = IcecoreModernClient.menuAnimation;
        float step = lastFrameAt == 0L ? 1.0F : Math.min(1.0F, (now - lastFrameAt) / 1000.0F * 16.0F);
        lastFrameAt = now;
        int alpha = 255;
        int contentAlpha = animate ? (int) (alpha * ease((now - pageChangedAt) / 180.0F)) : alpha;
        int accent = accent();
        IcecoreMenuLayout layout = layout();
        int contentX = Math.round(layout.x(CONTENT_X));
        int contentWidth = Math.round(layout.s(CONTENT_RIGHT - CONTENT_X));
        int pageY = Math.round(layout.y(PAGE_Y));

        layout.window(alpha);
        layout.logo("IceCore", accent, alpha);
        layout.section("MODS & OPTIONS", 90.0F, alpha);
        layout.section("PERSONALIZATION", 216.5F, alpha);
        for (int index = 0; index < NAV_LABELS.length; index++) {
            navHover[index] = IcecoreMenuLayout.approach(navHover[index], layout.navHit(mouseX, mouseY, NAV_Y[index]), step);
            boolean active = NAV_PAGES[index] == -1 ? page == 0 && searchFocused : NAV_PAGES[index] == page && !(page == 0 && searchFocused);
            layout.nav(NAV_ICONS[index], NAV_LABELS[index], NAV_Y[index], active, navHover[index], accent, alpha);
        }
        String username = host.username();
        layout.profile(username, host.versionLabel(), alpha);

        boolean modSettings = page == 0 && modsPage.settingsOpen();
        layout.header(page == 0 ? modsPage.title() : pageName(), true, backPage >= 0 || modSettings || current() != null && current().canGoBack(), forwardPage >= 0, alpha);
        closeHover = IcecoreMenuLayout.approach(closeHover, layout.closeHit(mouseX, mouseY), step);
        layout.close(closeHover, alpha);
        if (modSettings) {
            modsPage.draw(layout, mouseX, mouseY, step, searchQuery, category, contentAlpha);
        } else if (page == 0) {
            searchHover = IcecoreMenuLayout.approach(searchHover, layout.searchHit(mouseX, mouseY), step);
            layout.search(searchQuery, "Search mods...", searchFocused, searchHover, accent, alpha);
            float chipX = CONTENT_X;
            for (int index = 0; index < CATEGORIES.length; index++) {
                float chipWidth = layout.chipWidth(CATEGORIES[index], CATEGORY_ICONS[index]);
                chipHover[index] = IcecoreMenuLayout.approach(chipHover[index], layout.hit(mouseX, mouseY, chipX, CHIP_Y, chipWidth, CHIP_H), step);
                layout.chip(chipX, CATEGORIES[index], CATEGORY_ICONS[index], index == category, chipHover[index], accent, contentAlpha);
                chipX += chipWidth + 5.0F;
            }
            modsPage.draw(layout, mouseX, mouseY, step, searchQuery, category, contentAlpha);
        } else if (current() != null) {
            current().draw(layout, mouseX, mouseY, step, contentAlpha);
        } else if (page == 1) {
            lyricsPage.draw(layout, mouseX, mouseY, step, contentAlpha);
        } else if (page == HANDS_PAGE) {
            handsPage.draw(layout, mouseX, mouseY, step, contentAlpha);
        } else if (settingsPage()) {
            drawSettings(layout, mouseX, mouseY, step, accent, contentAlpha);
        } else {
            drawPage(contentX, pageY, contentWidth, contentAlpha);
        }
    }

    private void drawPage(int x, int y, int availableWidth, int alpha) {
        drawLabel(pageName(), x, y, withAlpha(IcecoreMenuTheme.TEXT, alpha));
        String description = page == 5 ? "Instance profiles" : "ICECORE client";
        drawPreferenceRow(x, y + 32, availableWidth, description, alpha);
    }

    private static final int ROW_TOGGLE = 0;
    private static final int ROW_CYCLE = 1;
    private static final int ROW_KEY = 2;
    private static final float SET_Y = 48.0F;
    private static final float SET_H = 28.0F;
    private static final float SET_STEP = 32.0F;
    private final float[] settingHover = new float[6];
    private int listeningRow = -1;
    /** True while a key-binding row is waiting for a key, so the menu shortcut doesn't close the menu. */
    public static boolean capturingKey;
    private static long boundAt;

    private boolean settingsPage() {
        return page == 3 || page == FREELOOK_PAGE;
    }

    private int settingCount() {
        return page == 3 ? 6 : page == FREELOOK_PAGE ? 5 : 0;
    }

    private int settingType(int row) {
        if (page == 3) return row == 1 ? ROW_KEY : ROW_TOGGLE;
        return row == 1 ? ROW_KEY : row == 2 || row == 4 ? ROW_CYCLE : ROW_TOGGLE;
    }

    private String settingLabel(int row) {
        if (page == 3) {
            return new String[] {"Client menu", "Menu key", "Open animation", "ICEMEDIA badge", "Name tag in third person", "Clips"}[row];
        }
        return new String[] {"360\u00b0 view", "Look key", "Mode", "Invert vertical look", "Look sensitivity"}[row];
    }

    private String settingDescription(int row) {
        if (page == 3) {
            return new String[] {
                "Open this menu with the menu key while in game",
                "Click, then press the key or mouse button that opens this menu",
                "Fade and slide the menu in when it opens",
                "Logo next to your name in the tab list and on your name tag",
                "Show your own name tag when you look at yourself in F5",
                "Let the launcher save clips: your clip key, or the island's name and \"clip that\""
            }[row];
        }
        return new String[] {
            "Orbit the camera around you without turning your character",
            "Click, then press the key or mouse button that starts the 360\u00b0 view",
            "Hold the key to look around, or press it once to turn it on and off",
            "Flip up and down while looking around",
            "How fast the camera turns while looking around"
        }[row];
    }

    private boolean settingOn(int row) {
        if (page == 3) {
            switch (row) {
                case 0: return IcecoreModernClient.clientMenuEnabled;
                case 2: return IcecoreModernClient.menuAnimation;
                case 3: return IcecoreModernClient.badgeEnabled;
                case 5: return IcecoreModernClient.clipsEnabled;
                default: return IcecoreModernClient.ownNametag;
            }
        }
        return row == 0 ? IcecoreModernClient.freelookEnabled : IcecoreModernClient.freelookInvert;
    }

    private String settingValue(int row) {
        if (settingType(row) == ROW_KEY) {
            if (listeningRow == row) return page == 3 ? "Press a key..." : "Press a key (Esc: none)";
            return IcecoreKeys.label(page == 3 ? IcecoreModernClient.menuKey : IcecoreModernClient.freelookKey);
        }
        return row == 2 ? (IcecoreModernClient.freelookHold ? "Hold" : "Toggle") : IcecoreValueInput.show("sensitivity", Math.round(IcecoreModernClient.freelookSensitivity * 100.0F) + "%");
    }

    /** The look sensitivity can be typed. */
    private boolean typeSetting(IcecoreMenuLayout layout, int row, int mouseX, int mouseY) {
        if (page != FREELOOK_PAGE || row != 4) return false;
        float pillWidth = Math.max(54.0F, layout.textWidth(settingValue(row), 6.5F, IcecoreMenuTheme.FONT_SEMIBOLD) + 18.0F);
        if (!layout.hit(mouseX, mouseY, CONTENT_RIGHT - 11.0F - pillWidth, SET_Y + row * SET_STEP, pillWidth, SET_H)) return false;
        IcecoreValueInput.start("sensitivity", Integer.toString(Math.round(IcecoreModernClient.freelookSensitivity * 100.0F)), text -> {
            IcecoreModernClient.freelookSensitivity = IcecoreValueInput.number(text, IcecoreModernClient.freelookSensitivity * 100.0F, 25.0F, 300.0F) / 100.0F;
            IcecoreModernClient.save();
        });
        return true;
    }

    private void changeSetting(int row) {
        int type = settingType(row);
        if (type == ROW_KEY) {
            listeningRow = listeningRow == row ? -1 : row;
            capturingKey = listeningRow >= 0;
            return;
        }
        if (page == 3) {
            switch (row) {
                case 0: IcecoreModernClient.clientMenuEnabled = !IcecoreModernClient.clientMenuEnabled; break;
                case 2: IcecoreModernClient.menuAnimation = !IcecoreModernClient.menuAnimation; break;
                case 3: IcecoreModernClient.badgeEnabled = !IcecoreModernClient.badgeEnabled; break;
                case 5: IcecoreModernClient.clipsEnabled = !IcecoreModernClient.clipsEnabled; break;
                default: IcecoreModernClient.ownNametag = !IcecoreModernClient.ownNametag; break;
            }
        } else {
            switch (row) {
                case 0: IcecoreModernClient.freelookEnabled = !IcecoreModernClient.freelookEnabled; break;
                case 2: IcecoreModernClient.freelookHold = !IcecoreModernClient.freelookHold; break;
                case 3: IcecoreModernClient.freelookInvert = !IcecoreModernClient.freelookInvert; break;
                default: IcecoreModernClient.freelookSensitivity = nextSensitivity(IcecoreModernClient.freelookSensitivity); break;
            }
        }
        IcecoreModernClient.save();
    }

    private void bindKey(int keyCode, boolean escape) {
        // Without its own key the menu could not be opened any more, so there Escape keeps the old one.
        bindName(!escape ? IcecoreKeys.name(keyCode) : page == 3 ? null : IcecoreHud.NO_KEY);
    }

    private void bindName(String name) {
        boundAt = System.currentTimeMillis();
        if (name != null) {
            if (page == 3) IcecoreModernClient.menuKey = name;
            else IcecoreModernClient.freelookKey = name;
            IcecoreModernClient.save();
        }
        listeningRow = -1;
        capturingKey = false;
    }

    private void drawSettings(IcecoreMenuLayout layout, int mouseX, int mouseY, float step, int accent, int alpha) {
        float width = CONTENT_RIGHT - CONTENT_X;
        for (int row = 0; row < settingCount(); row++) {
            float top = SET_Y + row * SET_STEP;
            settingHover[row] = IcecoreMenuLayout.approach(settingHover[row], layout.hit(mouseX, mouseY, CONTENT_X, top, width, SET_H), step);
            float hover = settingHover[row];
            boolean listening = listeningRow == row;
            layout.glass(CONTENT_X, top, width, SET_H, 8.5F, hover, listening ? accent : 0, alpha);
            float centerY = top + SET_H / 2.0F;
            layout.text(settingLabel(row), CONTENT_X + 11.0F, centerY - 4.0F, 7.5F, IcecoreMenuTheme.FONT_SEMIBOLD, IcecoreMenuLayout.alpha(TEXT, alpha));
            layout.text(settingDescription(row), CONTENT_X + 11.0F, centerY + 5.5F, 5.5F, IcecoreMenuTheme.FONT_REGULAR, IcecoreMenuLayout.alpha(MUTED, alpha));
            float right = CONTENT_RIGHT - 11.0F;
            int type = settingType(row);
            if (type == ROW_TOGGLE) {
                boolean on = settingOn(row);
                layout.toggle(right, centerY, on, alpha);
            } else {
                String value = settingValue(row);
                float textWidth = layout.textWidth(value, 6.5F, IcecoreMenuTheme.FONT_SEMIBOLD);
                float pillWidth = Math.max(54.0F, textWidth + 18.0F);
                float pillX = right - pillWidth;
                boolean pulse = listening && (System.currentTimeMillis() / 450L) % 2L == 0L;
                layout.rect(pillX, centerY - 7.5F, pillWidth, 15.0F, 5.0F,
                    IcecoreMenuLayout.alpha(listening ? accent : IcecoreMenuLayout.mix(OUTLINE, OUTLINE_HOVER, hover), alpha));
                layout.rect(pillX + 0.6F, centerY - 6.9F, pillWidth - 1.2F, 13.8F, 4.4F, IcecoreMenuLayout.alpha(FIELD, alpha));
                layout.centeredText(value, pillX + pillWidth / 2.0F, centerY, 6.5F, IcecoreMenuTheme.FONT_SEMIBOLD,
                    IcecoreMenuLayout.alpha(listening ? (pulse ? accent : TEXT) : type == ROW_KEY ? ICE : TEXT, alpha));
            }
        }
        float hintY = SET_Y + settingCount() * SET_STEP + 6.0F;
        String hint = page == 3 ? "Hold Ctrl and press the menu key to open this menu even when it's turned off."
            : "While looking around you keep walking the way you were facing. Release the key to snap back.";
        layout.text(hint, CONTENT_X + 2.0F, hintY, 6.0F, IcecoreMenuTheme.FONT_REGULAR, IcecoreMenuLayout.alpha(SECTION, alpha));
    }

    private static int accent() {
        return IcecoreModernClient.accentColor = IcecoreLook.use();
    }

    private void drawPreferenceRow(int x, int y, int availableWidth, String label, int alpha) {
        int rowWidth = Math.min(360, availableWidth);
            drawRoundedRect(x, y, x + rowWidth, y + 24, (int) IcecoreMenuTheme.R_XS, withAlpha(IcecoreMenuTheme.SURFACE, alpha));
        drawLabel(label, x + 10, y + 4, withAlpha(IcecoreMenuTheme.TEXT, alpha));
    }

    private String pageName() {
        if (current() != null) return current().title();
        return page == 1 ? "Lyrics & Music" : page == 5 ? "Profiles"
            : page == FREELOOK_PAGE ? "360\u00b0 View" : page == HANDS_PAGE ? "Hand position" : "Preferences";
    }

    private void navigateTo(int nextPage) {
        if (nextPage == page) return;
        backPage = page;
        forwardPage = -1;
        showPage(nextPage);
    }

    private void navigateBack() {
        if (backPage < 0) return;
        int previous = backPage;
        forwardPage = page;
        backPage = -1;
        showPage(previous);
    }

    private void navigateForward() {
        if (forwardPage < 0) return;
        int next = forwardPage;
        backPage = page;
        forwardPage = -1;
        showPage(next);
    }

    private void showPage(int nextPage) {
        IcecoreValueInput.finish();
        if (current() != null) current().finish();
        page = nextPage;
        pageChangedAt = System.currentTimeMillis();
        modsPage.closeSettings();
        if (current() != null) current().opened();
    }

    private static String next(String[] values, String current) {
        for (int index = 0; index < values.length; index++) if (values[index].equals(current)) return values[(index + 1) % values.length];
        return values[0];
    }

    private static float nextSensitivity(float current) {
        float[] steps = {0.5F, 0.75F, 1.0F, 1.25F, 1.5F, 2.0F};
        for (int index = 0; index < steps.length; index++) if (Math.abs(steps[index] - current) < 0.01F) return steps[(index + 1) % steps.length];
        return 1.0F;
    }

    private int withAlpha(int color, int alpha) {
        int combined = (color >>> 24) * alpha / 255;
        return (color & 0x00FFFFFF) | (combined << 24);
    }

    private void drawLabel(String text, int x, int y, int color) {
        IcecoreMenuTheme.drawStyled(text, x, y, color, layoutScaleY, IcecoreMenuTheme.SMALL, IcecoreMenuTheme.FONT_REGULAR);
    }

    private void drawRoundedRect(int left, int top, int right, int bottom, int radius, int color) {
        int boundedRadius = Math.max(0, Math.min(radius, Math.min((right - left) / 2, (bottom - top) / 2)));
        IcecoreMenuTheme.roundedRect(left, top, right, bottom, boundedRadius, color);
    }
}
