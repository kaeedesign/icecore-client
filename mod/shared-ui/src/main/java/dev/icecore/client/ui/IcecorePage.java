package dev.icecore.client.ui;

import static dev.icecore.client.ui.IcecoreMenuLayout.*;

/** A page of the menu that every loader shows the same way, with at most one text field in use. */
public abstract class IcecorePage {
    protected static final int RED = DANGER;
    protected static final float ROW_Y = 70.0F;
    protected static final float ROW_H = 25.0F;
    protected static final float ROW_STEP = 28.0F;
    protected static final int ROWS = 9;
    protected static final float WIDTH_ALL = CONTENT_RIGHT - CONTENT_X;
    protected final float[] hover = new float[ROWS + 1];
    protected int scroll;
    private final IcecoreScroll smooth = new IcecoreScroll();
    /** The text being typed; null when no field is in use. */
    protected String typing;

    public abstract String title();
    public abstract void draw(IcecoreMenuLayout layout, int mouseX, int mouseY, float step, int alpha);
    /** True when something was clicked. */
    public abstract boolean click(IcecoreMenuLayout layout, int mouseX, int mouseY, boolean rightButton);
    protected abstract int rows();
    /** Takes over the typed text. */
    protected abstract void commit(String text);
    protected abstract boolean allowed(char character);

    /** One step back inside the page; false when it has nowhere to go back to. */
    public boolean back() {
        return false;
    }

    public boolean canGoBack() {
        return false;
    }

    /** Where the list is right now, in rows. */
    protected float position() {
        return smooth.follow(scroll);
    }

    /** Shows the list without moving there. */
    protected void jump() {
        smooth.jump(scroll);
    }

    /** True where the rows and tiles are. */
    protected static boolean inList(IcecoreMenuLayout layout, int mouseX, int mouseY, float top, float height) {
        return layout.hit(mouseX, mouseY, CONTENT_X - 2.0F, top, WIDTH_ALL + 4.0F, height);
    }

    public void opened() {
        scroll = 0;
        smooth.jump(0);
        typing = null;
    }

    public boolean wantsText() {
        return typing != null;
    }

    public void finish() {
        if (typing == null) return;
        String text = typing;
        typing = null;
        commit(text);
    }

    public boolean scroll(double amount) {
        if (amount == 0.0) return false;
        finish();
        scroll = Math.max(0, Math.min(Math.max(0, rows() - ROWS), scroll + (amount > 0 ? -1 : 1)));
        return true;
    }

    /** True when the key was used. */
    public boolean key(boolean escape, boolean enter, boolean backspace) {
        if (typing == null) return false;
        if (escape) typing = null;
        else if (enter) finish();
        else if (backspace && !typing.isEmpty()) typing = typing.substring(0, typing.length() - 1);
        return true;
    }

    public boolean typed(char character) {
        if (typing == null || character < 32 || character == 127) return false;
        if (typing.length() < 120 && allowed(character)) typing += character;
        return true;
    }

    protected void row(IcecoreMenuLayout layout, int row, float top, int mouseX, int mouseY, float step, int alpha) {
        row %= hover.length;
        float over = hover[row] = approach(hover[row], layout.hit(mouseX, mouseY, CONTENT_X, top, WIDTH_ALL, ROW_H), step);
        layout.glass(CONTENT_X, top, WIDTH_ALL, ROW_H, 8.0F, over, 0, alpha);
    }

    protected static void toggle(IcecoreMenuLayout layout, float right, float center, boolean on, int alpha) {
        layout.toggle(right, center, on, alpha);
    }

    protected void field(IcecoreMenuLayout layout, float x, float center, float width, String value, boolean active, int alpha) {
        layout.rect(x, center - 8.0F, width, 16.0F, 5.0F, alpha(active ? ICE_DEEP : OUTLINE, alpha));
        layout.rect(x + 0.6F, center - 7.4F, width - 1.2F, 14.8F, 4.4F, alpha(FIELD, alpha));
        String shown = value;
        if (active) {
            shown = typing + (System.currentTimeMillis() / 500L % 2L == 0L ? "_" : "");
            // The end of a long text stays visible while typing.
            while (shown.length() > 1 && layout.textWidth(shown, 6.5F, IcecoreMenuTheme.FONT_MEDIUM) > width - 14.0F) shown = shown.substring(1);
        } else {
            shown = layout.trim(shown, width - 14.0F, 6.5F, IcecoreMenuTheme.FONT_MEDIUM);
        }
        layout.text(shown, x + 7.0F, center, 6.5F, IcecoreMenuTheme.FONT_MEDIUM, alpha(TEXT, alpha));
    }

    protected void scrollbar(IcecoreMenuLayout layout, int alpha) {
        if (rows() <= ROWS) return;
        float track = ROWS * ROW_STEP - 3.0F;
        float thumb = Math.max(8.0F, track * ROWS / rows());
        layout.rect(CONTENT_RIGHT + 5.0F, ROW_Y, 2.0F, track, 1.0F, alpha(OUTLINE, alpha));
        layout.rect(CONTENT_RIGHT + 5.0F, ROW_Y + (track - thumb) * Math.max(0.0F, Math.min(1.0F, position() / (rows() - ROWS))), 2.0F, thumb, 1.0F, alpha(ICE_DEEP, alpha));
    }
}
