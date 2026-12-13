package dev.icecore.client.ui;

import dev.icecore.client.mods.IcecoreHud;

import java.util.List;

import static dev.icecore.client.ui.IcecoreMenuLayout.*;

/** The player's capes: a click tries one on in the preview, the button wears it for real. */
public final class IcecoreCapesPage extends IcecorePage {
    private static final float TOP = 46.0F;
    private static final float PANEL_W = 188.0F;
    private static final float PANEL_H = 300.0F;
    private static final float CENTER = CONTENT_X + PANEL_W / 2.0F;
    private static final float FIGURE_H = 224.0F;
    private static final float FIGURE_W = FIGURE_H * IcecoreFigure.WIDTH / IcecoreFigure.HEIGHT;
    private static final float NAME_Y = TOP + 238.0F;
    private static final float INNER_X = CONTENT_X + 11.0F;
    private static final float INNER_W = PANEL_W - 22.0F;
    private static final float BUTTON_Y = TOP + 255.0F;
    private static final float BUTTON_H = 21.0F;
    private static final float STATUS_Y = TOP + 288.0F;
    private static final float GRID_X = CONTENT_X + PANEL_W + 12.0F;
    private static final int COLUMNS = 4;
    private static final int VISIBLE = 3;
    private static final float GAP = 8.0F;
    private static final float TILE_W = (CONTENT_RIGHT - GRID_X - GAP * (COLUMNS - 1)) / COLUMNS;
    private static final float TILE_STEP = (PANEL_H + GAP) / VISIBLE;
    private static final float TILE_H = TILE_STEP - GAP;
    private static final float CAPE_W = 37.5F;
    private static final float CAPE_H = 60.0F;
    /** In degrees: where the figure starts, from the cape's side, and how far it turns by itself in a second. */
    private static final float START = 165.0F, TURN = 42.0F;

    private final IcecoreWardrobe wardrobe;
    /** Seconds since the page began to appear; its parts come in one after another. */
    float shownFor = 10.0F;
    private static final IcecoreFigure figure = new IcecoreFigure(IcecoreFigure.WIDTH, IcecoreFigure.HEIGHT);
    private final Runnable changed;
    /** The saved skin the cape is for; null for the skin worn now. */
    private IcecoreSkinsPage.Entry skin;
    private IcecoreFigure.Pixels skinPixels;
    /** The cape saved with that skin while it is not worn. */
    private volatile String saved = "";
    /** The mouse turns the figure while the button is down; afterwards it goes back to turning by itself. */
    private boolean dragging;
    private int dragX;
    private float speed = TURN;
    private float[] tileHover = new float[1];
    private float buttonHover;
    /** The tried-on cape's id, empty for none, or null to follow the worn one. */
    private String chosen;
    private float yaw = START;
    private long last;
    private final long start = System.nanoTime();

    public IcecoreCapesPage() {
        this(new IcecoreWardrobe(), () -> { });
    }

    IcecoreCapesPage(IcecoreWardrobe wardrobe, Runnable changed) {
        this.wardrobe = wardrobe;
        this.changed = changed;
    }

    /** Shows the capes for a saved skin. */
    void open(IcecoreSkinsPage.Entry skin, IcecoreFigure.Pixels pixels) {
        this.skin = skin;
        skinPixels = pixels;
        saved = skin.capeId;
        opened();
    }

    /** True when a click changes what the player wears, not only what is saved. */
    private boolean worn() {
        return skin == null || skin.selected;
    }

    private String active() {
        return worn() ? wardrobe.active() : saved;
    }

    @Override
    public String title() {
        return "Capes";
    }

    @Override
    public void opened() {
        super.opened();
        chosen = null;
        yaw = START;
        speed = TURN;
        dragging = false;
        last = 0L;
        wardrobe.load();
    }

    private String shown() {
        return chosen == null ? active() : chosen;
    }

    private static float tileX(int index) {
        return GRID_X + index % COLUMNS * (TILE_W + GAP);
    }

    private float tileY(int index, float position) {
        return TOP + (index / COLUMNS - position) * TILE_STEP;
    }

    @Override
    public void draw(IcecoreMenuLayout layout, int mouseX, int mouseY, float step, int alpha) {
        float part = arrived(0.0F), away = layout.s(-16.0F) * (1.0F - part);
        IcecoreMenuTheme.translate(away, 0.0F);
        drawPreview(layout, mouseX, mouseY, step, (int) (alpha * Math.min(1.0F, part * 1.15F)));
        IcecoreMenuTheme.translate(-away, 0.0F);
        drawTiles(layout, mouseX, mouseY, step, alpha);
    }

    /** From 0 to 1, quick at first and then settling softly, for a part that starts after some seconds. */
    private float arrived(float after) {
        float part = Math.max(0.0F, Math.min(1.0F, (shownFor - after) / 0.42F));
        return 1.0F - (float) Math.pow(1.0F - part, 4.0);
    }

    private void drawPreview(IcecoreMenuLayout layout, int mouseX, int mouseY, float step, int alpha) {
        String id = shown();
        IcecoreWardrobe.Cape cape = wardrobe.find(id);
        boolean worn = id.equals(active());
        layout.glass(CONTENT_X, TOP, PANEL_W, PANEL_H, 12.0F, 0.0F, 0, alpha);
        IcecoreMenuTheme.glow(layout.x(CONTENT_X), layout.y(TOP), layout.x(CONTENT_X + PANEL_W), layout.y(TOP + PANEL_H), layout.s(12.0F),
            layout.x(CENTER), layout.y(TOP + 118.0F), layout.s(118.0F), alpha(see(ICE_DEEP, 0x46), alpha));

        turn(layout, mouseX);
        // A soft shadow under the feet.
        for (int ring = 0; ring < 5; ring++) {
            float wide = 46.0F - ring * 7.0F, flat = 7.0F - ring;
            layout.rect(CENTER - wide / 2.0F, TOP + 215.5F - flat / 2.0F, wide, flat, flat / 2.0F, alpha(0x18000000, alpha));
        }
        IcecoreFigure.Pixels body = skinPixels == null ? wardrobe.skin() : skinPixels;
        if (body != null) {
            int texture = figure.texture(body, skin == null ? wardrobe.slim() : skin.slim, cape == null ? null : cape.pixels, yaw, 5.0F, (System.nanoTime() - start) / 1.0E9F);
            if (texture != 0) IcecoreMenuTheme.drawImage(texture, layout.x(CENTER - FIGURE_W / 2.0F), layout.y(TOP + 2.0F), layout.x(CENTER + FIGURE_W / 2.0F), layout.y(TOP + 2.0F + FIGURE_H), alpha);
        }
        if (wardrobe.loaded()) {
            String mark = !worn ? "Trying on" : worn() ? "Wearing" : "Saved";
            float width = layout.textWidth(mark, 5.8F, IcecoreMenuTheme.FONT_SEMIBOLD) + 12.0F;
            if (worn) layout.rect(CONTENT_X + 9.0F, TOP + 9.0F, width, 13.0F, 6.5F, alpha(see(ICE_DEEP, 0x3C), alpha));
            else layout.rect(CONTENT_X + 9.0F, TOP + 9.0F, width, 13.0F, 6.5F, alpha(0x1CFFFFFF, alpha));
            layout.centeredText(mark, CONTENT_X + 9.0F + width / 2.0F, TOP + 15.5F, 5.8F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(worn ? ICE : ICON, alpha));
            layout.centeredText(layout.trim(cape == null ? "No cape" : cape.name, INNER_W, 9.5F, IcecoreMenuTheme.FONT_SEMIBOLD), CENTER, NAME_Y, 9.5F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(TEXT, alpha));
        }

        boolean usable = canWear();
        buttonHover = approach(buttonHover, usable && layout.hit(mouseX, mouseY, INNER_X, BUTTON_Y, INNER_W, BUTTON_H), step);
        String label = wardrobe.busy() && !wardrobe.message().isEmpty() ? "Saving..." : worn && !id.isEmpty() ? "Take off" : worn ? "Pick a cape" : id.isEmpty() ? "No cape" : worn() ? "Wear this cape" : "Use this cape";
        boolean main = usable && !worn;
        if (main) layout.accent(INNER_X, BUTTON_Y, INNER_W, BUTTON_H, 7.0F, buttonHover, alpha);
        else layout.rect(INNER_X, BUTTON_Y, INNER_W, BUTTON_H, 7.0F, alpha(mix(0x1AFFFFFF, 0x30FFFFFF, buttonHover), alpha));
        layout.centeredText(label, CENTER, BUTTON_Y + BUTTON_H / 2.0F, 7.5F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(main ? INK : usable ? TEXT : MUTED, alpha));
        String status = wardrobe.message().isEmpty() || wardrobe.busy() || !worn && !wardrobe.failed() ? "Drag to turn around" : wardrobe.message();
        layout.centeredText(layout.trim(status, PANEL_W - 10.0F, 5.8F, IcecoreMenuTheme.FONT_MEDIUM), CENTER, STATUS_Y, 5.8F, IcecoreMenuTheme.FONT_MEDIUM,
            alpha(wardrobe.failed() ? DANGER : MUTED, alpha));
    }

    /** Only to the sides, as in the launcher: it turns by itself, and the mouse can drag it around. */
    private void turn(IcecoreMenuLayout layout, int mouseX) {
        long now = System.nanoTime();
        float seconds = last == 0L ? 0.0F : Math.min(0.1F, (now - last) / 1.0E9F);
        last = now;
        if (dragging) {
            if (!IcecoreHud.mouseDown(1)) dragging = false;
            else if (mouseX != dragX) {
                // The figure's height is one full turn, like in the launcher.
                float turned = (mouseX - dragX) / layout.s(FIGURE_H) * 360.0F;
                dragX = mouseX;
                yaw += turned;
                if (seconds > 0.001F) speed += (turned / seconds - speed) * 0.4F;
            } else speed *= (float) Math.exp(-seconds * 12.0F);
            if (dragging) return;
        }
        speed += (TURN - speed) * (1.0F - (float) Math.exp(-seconds * 2.2F));
        yaw = (yaw + Math.max(-540.0F, Math.min(540.0F, speed)) * seconds) % 360.0F;
    }

    private boolean canWear() {
        return wardrobe.loaded() && !wardrobe.busy() && !(shown().isEmpty() && active().isEmpty());
    }

    private int tiles() {
        return wardrobe.loaded() ? wardrobe.capes().size() + 1 : 0;
    }

    private void drawTiles(IcecoreMenuLayout layout, int mouseX, int mouseY, float step, int fullAlpha) {
        int alpha = fullAlpha;
        int count = tiles();
        if (count <= 1) {
            String text = !wardrobe.loaded() ? wardrobe.failed() ? wardrobe.message() : "Loading your capes..." : "Your account has no capes yet. They show up here once you get one.";
            layout.centeredText(layout.trim(text, CONTENT_RIGHT - GRID_X - 8.0F, 7.5F, IcecoreMenuTheme.FONT_MEDIUM), (GRID_X + CONTENT_RIGHT) / 2.0F, TOP + PANEL_H / 2.0F, 7.5F,
                IcecoreMenuTheme.FONT_MEDIUM, alpha(wardrobe.failed() ? DANGER : MUTED, (int) (alpha * arrived(0.08F))));
            return;
        }
        if (tileHover.length != count) tileHover = new float[count];
        List<IcecoreWardrobe.Cape> capes = wardrobe.capes();
        float position = position();
        boolean scrolls = rows() > VISIBLE;
        if (scrolls) layout.clip(GRID_X - 2.0F, TOP - 1.2F, CONTENT_RIGHT - GRID_X + 4.0F, PANEL_H + 2.4F);
        for (int index = 0; index < count && index <= capes.size(); index++) {
            float x = tileX(index), y = tileY(index, position);
            if (y + TILE_H < TOP || y > TOP + PANEL_H) continue;
            // They rise into place as a wave from the corner next to the figure.
            float part = arrived(0.05F + 0.035F * (index % COLUMNS + Math.max(0.0F, index / COLUMNS - position))), low = layout.s(18.0F) * (1.0F - part);
            alpha = (int) (fullAlpha * Math.min(1.0F, part * 1.1F));
            if (alpha <= 0) continue;
            IcecoreMenuTheme.translate(0.0F, low);
            IcecoreWardrobe.Cape cape = index == 0 ? null : capes.get(index - 1);
            String id = cape == null ? "" : cape.id;
            boolean picked = id.equals(shown()), worn = id.equals(active());
            float over = tileHover[index] = approach(tileHover[index], inGrid(layout, mouseX, mouseY) && layout.hit(mouseX, mouseY, x, y, TILE_W, TILE_H), step);
            layout.tile(x, y, TILE_W, TILE_H, over, picked ? ICE_DEEP : 0, alpha);
            if (picked) layout.rect(x, y, TILE_W, TILE_H, 10.0F, alpha(see(ICE_DEEP, 0x1A), alpha));
            float center = x + TILE_W / 2.0F, lift = over * 1.5F;
            float capeTop = y + 9.0F - lift;
            if (cape == null) {
                layout.rect(center - CAPE_W / 2.0F, capeTop, CAPE_W, CAPE_H, 3.0F, alpha(0x12FFFFFF, alpha));
                IcecoreMenuTheme.ring(layout.x(center), layout.y(capeTop + CAPE_H / 2.0F), layout.s(8.0F), layout.s(1.3F), alpha(mix(MUTED, TEXT, over), alpha));
                IcecoreMenuTheme.segment(layout.x(center - 5.2F), layout.y(capeTop + CAPE_H / 2.0F + 5.2F), layout.x(center + 5.2F), layout.y(capeTop + CAPE_H / 2.0F - 5.2F), layout.s(1.3F), alpha(mix(MUTED, TEXT, over), alpha));
            } else {
                if (cape.texture == 0) cape.texture = IcecoreMenuTheme.uploadImage(cape.front);
                layout.rect(center - CAPE_W / 2.0F - 1.0F, capeTop + 1.5F, CAPE_W + 2.0F, CAPE_H + 1.5F, 2.5F, alpha(0x50000000, alpha));
                IcecoreMenuTheme.drawImage(cape.texture, layout.x(center - CAPE_W / 2.0F), layout.y(capeTop), layout.x(center + CAPE_W / 2.0F), layout.y(capeTop + CAPE_H), alpha);
            }
            layout.centeredText(layout.trim(cape == null ? "No cape" : cape.name, TILE_W - 10.0F, 6.5F, IcecoreMenuTheme.FONT_MEDIUM), center, y + TILE_H - 11.0F, 6.5F, IcecoreMenuTheme.FONT_MEDIUM,
                alpha(picked ? TEXT : mix(ICON, TEXT, over), alpha));
            if (worn) layout.tick(x + TILE_W - 10.5F, y + 10.5F, ICE_DEEP, alpha);
            IcecoreMenuTheme.translate(0.0F, -low);
        }
        alpha = fullAlpha;
        if (!scrolls) return;
        IcecoreMenuTheme.unclip();
        float thumb = PANEL_H * VISIBLE / rows();
        layout.rect(CONTENT_RIGHT + 5.0F, TOP, 2.0F, PANEL_H, 1.0F, alpha(OUTLINE, alpha));
        layout.rect(CONTENT_RIGHT + 5.0F, TOP + (PANEL_H - thumb) * Math.max(0.0F, Math.min(1.0F, position / (rows() - VISIBLE))), 2.0F, thumb, 1.0F, alpha(ICE_DEEP, alpha));
    }

    private static boolean inGrid(IcecoreMenuLayout layout, int mouseX, int mouseY) {
        return layout.hit(mouseX, mouseY, GRID_X - 1.0F, TOP, CONTENT_RIGHT - GRID_X + 2.0F, PANEL_H);
    }

    @Override
    public boolean click(IcecoreMenuLayout layout, int mouseX, int mouseY, boolean rightButton) {
        if (rightButton) return false;
        if (canWear() && layout.hit(mouseX, mouseY, INNER_X, BUTTON_Y, INNER_W, BUTTON_H)) {
            String id = shown();
            final String cape = id.equals(active()) ? "" : id;
            chosen = cape;
            if (worn()) wardrobe.wear(cape, changed);
            else wardrobe.keep(skin.id, skin.slim, cape, () -> {
                saved = cape;
                changed.run();
            });
            return true;
        }
        if (layout.hit(mouseX, mouseY, CONTENT_X, TOP, PANEL_W, FIGURE_H)) {
            dragging = true;
            dragX = mouseX;
            speed = 0.0F;
            return false;
        }
        if (!inGrid(layout, mouseX, mouseY)) return false;
        for (int index = 0; index < tiles(); index++) {
            if (!layout.hit(mouseX, mouseY, tileX(index), tileY(index, position()), TILE_W, TILE_H)) continue;
            List<IcecoreWardrobe.Cape> capes = wardrobe.capes();
            chosen = index == 0 || index > capes.size() ? "" : capes.get(index - 1).id;
            return true;
        }
        return false;
    }

    @Override
    public boolean scroll(double amount) {
        if (amount == 0.0) return false;
        scroll = Math.max(0, Math.min(Math.max(0, rows() - VISIBLE), scroll + (amount > 0 ? -1 : 1)));
        return true;
    }

    @Override
    protected int rows() {
        return (tiles() + COLUMNS - 1) / COLUMNS;
    }

    @Override
    protected void commit(String text) {
    }

    @Override
    protected boolean allowed(char character) {
        return false;
    }
}
