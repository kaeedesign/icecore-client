package dev.icecore.client.ui;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;

import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static dev.icecore.client.ui.IcecoreMenuLayout.*;

/** The launcher's saved skins with a cape for each of them. The same page on every version. */
public final class IcecoreSkinsPage extends IcecorePage {
    /** A saved skin, as the game's own list knows it. */
    public static final class Entry {
        public final String id, name, capeId;
        public final boolean slim, selected, applying;

        public Entry(String id, String name, String capeId, boolean slim, boolean selected, boolean applying) {
            this.id = id;
            this.name = name;
            this.capeId = capeId;
            this.slim = slim;
            this.selected = selected;
            this.applying = applying;
        }
    }

    /** What differs between versions: files are chosen and the own player is changed by the game's side. */
    public interface Store {
        List<Entry> skins();
        boolean loading();
        String status();
        void refresh();
        void apply(String id);
        void importFile(boolean slim);
        void importUsername(String name);
    }

    private static final int ACROSS = 5, DOWN = 2;
    private static final float GAP = 9.0F, TOP = 71.0F;
    private static final float CARD_W = (WIDTH_ALL - GAP * (ACROSS - 1)) / ACROSS, CARD_H = 133.0F, STEP_Y = CARD_H + 8.0F;
    private static final float FIGURE_H = 88.0F, FIGURE_W = FIGURE_H * IcecoreFigure.WIDTH / IcecoreFigure.HEIGHT;
    private static final float CAPE_X = 7.0F, CAPE_Y = 113.0F, CAPE_H = 14.0F;
    private static final float ARMS_W = 31.0F, ARMS_H = 11.0F;
    private static final float FILE_W = 74.0F, MODEL_X = CONTENT_X + 79.0F, MODEL_W = 44.0F, USER_X = CONTENT_X + 129.0F, USER_W = 118.0F, ADD_X = USER_X + USER_W + 5.0F, ADD_W = 58.0F;
    private static final float REST = 28.0F;

    private final Store store;
    private final IcecoreWardrobe wardrobe = new IcecoreWardrobe();
    private final IcecoreCapesPage capes;
    /** Kept from one opening of the menu to the next, so the models are there at once. */
    private static final Map<String, IcecoreFigure> FIGURES = new HashMap<>();
    private final IcecoreSpin spin = new IcecoreSpin();
    private static volatile Map<String, IcecoreFigure.Pixels> pictures = Collections.emptyMap();
    private volatile boolean asking, saving, reload;
    private volatile String message = "";
    private long askedAt;
    private float[] cardHover = new float[0], capeHover = new float[0];
    private final float[] toolHover = new float[4];
    private boolean slimImport;
    /** The capes are open; unfold says how far they have replaced the skins. */
    private boolean open;
    private float unfold;
    private long unfoldAt;

    public IcecoreSkinsPage(Store store) {
        this.store = store;
        capes = new IcecoreCapesPage(wardrobe, () -> reload = true);
    }

    @Override
    public String title() {
        return open ? "Choose a cape" : "Skins";
    }

    @Override
    public void opened() {
        super.opened();
        open = false;
        unfold = 0.0F;
        message = "";
        askedAt = 0L;
        store.refresh();
        wardrobe.load();
    }

    @Override
    public boolean canGoBack() {
        return open;
    }

    @Override
    public boolean back() {
        if (!open) return false;
        open = false;
        IcecoreSound.unfold(false);
        return true;
    }

    private static float cardX(int index) {
        return CONTENT_X + index % ACROSS * (CARD_W + GAP);
    }

    private static float cardY(int index, float position) {
        return TOP + (index / ACROSS - position) * STEP_Y;
    }

    private static boolean inGrid(IcecoreMenuLayout layout, int mouseX, int mouseY) {
        return inList(layout, mouseX, mouseY, TOP - 2.0F, DOWN * STEP_Y);
    }

    @Override
    public void draw(IcecoreMenuLayout layout, int mouseX, int mouseY, float step, int alpha) {
        if (reload) {
            reload = false;
            store.refresh();
        }
        long now = System.nanoTime();
        // Never more than two frames at once, so a slow first frame does not skip the beginning.
        float seconds = Math.min(0.034F, (now - unfoldAt) / 1.0E9F);
        unfoldAt = now;
        unfold = Math.max(0.0F, Math.min(1.0F, unfold + (open ? seconds / 0.14F : -seconds / 0.22F)));
        if (open) capes.shownFor += seconds;
        boolean still = open ? capes.shownFor > 0.55F : unfold <= 0.0F;
        float part = unfold * unfold * (3.0F - 2.0F * unfold);
        if (unfold < 1.0F) {
            // The skins step back while the capes come in, and return the same way.
            float away = layout.s(-12.0F) * part;
            IcecoreMenuTheme.translate(away, 0.0F);
            drawLibrary(layout, still ? mouseX : -1, still ? mouseY : -1, step, (int) (alpha * (1.0F - part)));
            IcecoreMenuTheme.translate(-away, 0.0F);
        }
        if (unfold <= 0.0F) return;
        float back = open ? 0.0F : layout.s(14.0F) * (1.0F - part);
        IcecoreMenuTheme.translate(back, 0.0F);
        capes.draw(layout, still ? mouseX : -1, still ? mouseY : -1, step, open ? alpha : (int) (alpha * part));
        IcecoreMenuTheme.translate(-back, 0.0F);
    }

    private void tool(IcecoreMenuLayout layout, int index, float x, float width, String label, boolean main, int mouseX, int mouseY, float step, int alpha) {
        float over = toolHover[index] = approach(toolHover[index], layout.hit(mouseX, mouseY, x, CHIP_Y, width, CHIP_H), step);
        if (main) layout.accent(x, CHIP_Y, width, CHIP_H, 6.5F, over, alpha);
        else layout.glass(x, CHIP_Y, width, CHIP_H, 6.5F, over, 0, alpha);
        layout.centeredText(label, x + width / 2.0F, CHIP_Y + CHIP_H / 2.0F, 6.5F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(main ? INK : TEXT, alpha));
    }

    private void drawLibrary(IcecoreMenuLayout layout, int mouseX, int mouseY, float step, int alpha) {
        List<Entry> skins = store.skins();
        if (FIGURES.size() > skins.size() && !skins.isEmpty()) FIGURES.entrySet().removeIf(figure -> {
            for (Entry skin : skins) if (skin.id.equals(figure.getKey())) return false;
            figure.getValue().forget();
            return true;
        });
        tool(layout, 0, CONTENT_X, FILE_W, "+ Add from file", true, mouseX, mouseY, step, alpha);
        tool(layout, 1, MODEL_X, MODEL_W, slimImport ? "Slim" : "Classic", false, mouseX, mouseY, step, alpha);
        toolHover[2] = approach(toolHover[2], layout.hit(mouseX, mouseY, USER_X, CHIP_Y, USER_W, CHIP_H), step);
        int edge = alpha(typing != null ? ICE_DEEP : mix(OUTLINE, OUTLINE_HOVER, toolHover[2]), alpha);
        layout.rect(USER_X, CHIP_Y, USER_W, CHIP_H, 6.5F, alpha(FIELD, alpha));
        IcecoreMenuTheme.outline(layout.x(USER_X), layout.y(CHIP_Y), layout.x(USER_X + USER_W), layout.y(CHIP_Y + CHIP_H), layout.s(6.5F), layout.s(0.7F), edge, edge);
        String shown = typing == null ? "Player username" : typing + (System.currentTimeMillis() / 500L % 2L == 0L ? "_" : "");
        layout.text(shown, USER_X + 7.0F, CHIP_Y + CHIP_H / 2.0F, 6.5F, IcecoreMenuTheme.FONT_MEDIUM, alpha(typing == null ? MUTED : TEXT, alpha));
        tool(layout, 3, ADD_X, ADD_W, "Add player", false, mouseX, mouseY, step, alpha);

        String status = message.isEmpty() ? store.status() : message;
        if (status.isEmpty()) status = store.loading() && skins.isEmpty() ? "Loading your skins..." : "Click a skin to wear it.";
        float statusX = ADD_X + ADD_W + 8.0F;
        layout.text(layout.trim(status, CONTENT_RIGHT - statusX, 6.0F, IcecoreMenuTheme.FONT_REGULAR), statusX, CHIP_Y + CHIP_H / 2.0F, 6.0F, IcecoreMenuTheme.FONT_REGULAR, alpha(MUTED, alpha));

        if (cardHover.length != skins.size()) {
            cardHover = new float[skins.size()];
            capeHover = new float[skins.size()];
        }
        fetch(skins);
        spin.update(cardHover);
        float position = position();
        boolean between = position != Math.round(position);
        if (between) layout.clip(CONTENT_X - 2.0F, TOP - 2.0F, WIDTH_ALL + 4.0F, DOWN * STEP_Y);
        for (int index = 0; index < skins.size(); index++) {
            float y = cardY(index, position);
            if (y + CARD_H > TOP - 1.0F && y < TOP + DOWN * STEP_Y - 4.0F) drawCard(layout, skins.get(index), index, cardX(index), y, mouseX, mouseY, step, alpha);
        }
        if (between) IcecoreMenuTheme.unclip();
        if (rows() > DOWN) {
            float track = DOWN * STEP_Y - 8.0F, thumb = track * DOWN / rows();
            layout.rect(CONTENT_RIGHT + 5.0F, TOP, 2.0F, track, 1.0F, alpha(OUTLINE, alpha));
            layout.rect(CONTENT_RIGHT + 5.0F, TOP + (track - thumb) * Math.max(0.0F, Math.min(1.0F, position / (rows() - DOWN))), 2.0F, thumb, 1.0F, alpha(ICE_DEEP, alpha));
        }
        if (skins.isEmpty() && !store.loading()) {
            layout.centeredText("Add a skin from a file or a player's username to get started.", CONTENT_X + WIDTH_ALL / 2.0F, TOP + 70.0F, 7.5F, IcecoreMenuTheme.FONT_MEDIUM, alpha(MUTED, alpha));
        }
    }

    private void drawCard(IcecoreMenuLayout layout, Entry skin, int index, float x, float y, int mouseX, int mouseY, float step, int alpha) {
        boolean inside = inGrid(layout, mouseX, mouseY);
        float over = cardHover[index] = approach(cardHover[index], inside && layout.hit(mouseX, mouseY, x, y, CARD_W, CARD_H), step);
        boolean overCape = inside && layout.hit(mouseX, mouseY, x + CAPE_X, y + CAPE_Y, CARD_W - 2 * CAPE_X, CAPE_H);
        float cape = capeHover[index] = approach(capeHover[index], overCape, step);
        float middle = x + CARD_W / 2.0F;
        layout.glass(x, y, CARD_W, CARD_H, 11.0F, over, skin.selected ? ICE_DEEP : 0, alpha);
        IcecoreMenuTheme.glow(layout.x(x), layout.y(y), layout.x(x + CARD_W), layout.y(y + CARD_H), layout.s(11.0F), layout.x(middle), layout.y(y + 50.0F), layout.s(52.0F),
            alpha(see(ICE_DEEP, (int) (0x2C + 0x22 * over)), alpha));
        IcecoreFigure.Pixels picture = pictures.get(skin.id);
        if (picture != null) {
            IcecoreFigure figure = FIGURES.get(skin.id);
            if (figure == null) FIGURES.put(skin.id, figure = new IcecoreFigure(220, 260));
            IcecoreWardrobe.Cape worn = wardrobe.find(skin.capeId);
            // Still until the mouse is over it, so a full page of skins costs nothing.
            int texture = figure.texture(picture, skin.slim, worn == null ? null : worn.pixels, REST + spin.angle(index), 5.0F, 0.0F);
            if (texture != 0) IcecoreMenuTheme.drawImage(texture, layout.x(middle - FIGURE_W / 2.0F), layout.y(y + 6.0F), layout.x(middle + FIGURE_W / 2.0F), layout.y(y + 6.0F + FIGURE_H), alpha);
        }
        if (skin.selected) layout.tick(x + 12.0F, y + 12.0F, ICE_DEEP, alpha);
        boolean overArms = inside && armsHit(layout, mouseX, mouseY, x, y);
        layout.rect(x + CARD_W - ARMS_W - 6.0F, y + 6.5F, ARMS_W, ARMS_H, ARMS_H / 2.0F, alpha(overArms ? 0x36FFFFFF : 0x1AFFFFFF, alpha));
        layout.centeredText(skin.slim ? "Slim" : "Classic", x + CARD_W - ARMS_W / 2.0F - 6.0F, y + 6.5F + ARMS_H / 2.0F, 5.5F, IcecoreMenuTheme.FONT_MEDIUM, alpha(overArms ? TEXT : MUTED, alpha));

        String name = skin.applying ? "Saving..." : over > 0.5F && !skin.selected && !overCape && !overArms ? "Click to wear" : skin.name;
        layout.centeredText(layout.trim(name, CARD_W - 12.0F, 7.0F, IcecoreMenuTheme.FONT_SEMIBOLD), middle, y + 103.0F, 7.0F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(skin.selected ? ICE : TEXT, alpha));
        layout.glass(x + CAPE_X, y + CAPE_Y, CARD_W - 2 * CAPE_X, CAPE_H, 5.5F, 0.35F + 0.65F * cape, 0, alpha);
        int ink = alpha(mix(ICON, 0xFFFFFFFF, cape), alpha);
        layout.icon(I_CAPE, middle - 25.0F, y + CAPE_Y + CAPE_H / 2.0F, 0.75F, ink);
        layout.text("Choose cape", middle - 17.5F, y + CAPE_Y + CAPE_H / 2.0F, 6.5F, IcecoreMenuTheme.FONT_SEMIBOLD, ink);
    }

    private static boolean armsHit(IcecoreMenuLayout layout, int mouseX, int mouseY, float x, float y) {
        return layout.hit(mouseX, mouseY, x + CARD_W - ARMS_W - 7.0F, y + 5.0F, ARMS_W + 4.0F, ARMS_H + 3.0F);
    }

    /** Gets the pictures of skins that are new in the list. */
    private void fetch(List<Entry> skins) {
        boolean missing = false;
        for (Entry skin : skins) if (!pictures.containsKey(skin.id)) missing = true;
        long now = System.currentTimeMillis();
        if (!missing || asking || askedAt != 0L && now - askedAt < 3000L || !IcecoreLink.available()) return;
        asking = true;
        askedAt = now;
        Thread thread = new Thread(() -> {
            try {
                JsonObject answer = IcecoreLink.request("GET", "/api/skins");
                Map<String, IcecoreFigure.Pixels> found = new HashMap<>();
                if (answer.has("skins")) for (JsonElement element : answer.getAsJsonArray("skins")) {
                    JsonObject skin = element.getAsJsonObject();
                    String id = IcecoreLink.string(skin, "id");
                    IcecoreFigure.Pixels known = pictures.get(id);
                    if (known == null) known = IcecoreWardrobe.pixels(IcecoreLink.string(skin, "image"));
                    if (known != null) found.put(id, known);
                }
                pictures = found;
            } catch (Exception unavailable) {
                // The list itself says what is wrong.
            } finally {
                asking = false;
            }
        }, "ICECORE skin pictures");
        thread.setDaemon(true);
        thread.start();
    }

    private void arms(Entry skin) {
        if (saving) return;
        saving = true;
        message = "Saving...";
        Thread thread = new Thread(() -> {
            try {
                IcecoreWardrobe.update(skin.id, !skin.slim, skin.capeId);
                message = skin.slim ? "Classic arms saved." : "Slim arms saved.";
                reload = true;
            } catch (Exception error) {
                message = error.getMessage() == null ? "The skin could not be changed." : error.getMessage();
            } finally {
                saving = false;
            }
        }, "ICECORE skin change");
        thread.setDaemon(true);
        thread.start();
    }

    @Override
    public boolean click(IcecoreMenuLayout layout, int mouseX, int mouseY, boolean rightButton) {
        if (open) return capes.shownFor > 0.3F && capes.click(layout, mouseX, mouseY, rightButton);
        if (rightButton || unfold > 0.0F) return false;
        if (layout.hit(mouseX, mouseY, USER_X, CHIP_Y, USER_W, CHIP_H)) {
            if (typing == null) typing = "";
            return true;
        }
        if (layout.hit(mouseX, mouseY, ADD_X, CHIP_Y, ADD_W, CHIP_H)) {
            if (typing == null) typing = "";
            else finish();
            return true;
        }
        typing = null;
        if (layout.hit(mouseX, mouseY, CONTENT_X, CHIP_Y, FILE_W, CHIP_H)) {
            message = "";
            store.importFile(slimImport);
            return true;
        }
        if (layout.hit(mouseX, mouseY, MODEL_X, CHIP_Y, MODEL_W, CHIP_H)) {
            slimImport = !slimImport;
            return true;
        }
        if (!inGrid(layout, mouseX, mouseY)) return false;
        List<Entry> skins = store.skins();
        float position = position();
        for (int index = 0; index < skins.size(); index++) {
            float x = cardX(index), y = cardY(index, position);
            if (!layout.hit(mouseX, mouseY, x, y, CARD_W, CARD_H)) continue;
            Entry skin = skins.get(index);
            if (layout.hit(mouseX, mouseY, x + CAPE_X, y + CAPE_Y, CARD_W - 2 * CAPE_X, CAPE_H)) {
                capes.shownFor = -0.07F;
                IcecoreSound.unfold(true);
                open = true;
                unfoldAt = System.nanoTime();
                capes.open(skin, pictures.get(skin.id));
            } else if (armsHit(layout, mouseX, mouseY, x, y)) {
                arms(skin);
            } else {
                message = "";
                store.apply(skin.id);
            }
            return true;
        }
        return false;
    }

    @Override
    public boolean scroll(double amount) {
        if (amount == 0.0) return false;
        if (open) return capes.scroll(amount);
        scroll = Math.max(0, Math.min(Math.max(0, rows() - DOWN), scroll + (amount > 0 ? -1 : 1)));
        return true;
    }

    @Override
    protected int rows() {
        return (store.skins().size() + ACROSS - 1) / ACROSS;
    }

    @Override
    protected void commit(String text) {
        if (text.trim().isEmpty()) return;
        message = "";
        store.importUsername(text.trim());
    }

    @Override
    protected boolean allowed(char character) {
        return typing.length() < 16 && character < 128 && (Character.isLetterOrDigit(character) || character == '_');
    }
}
