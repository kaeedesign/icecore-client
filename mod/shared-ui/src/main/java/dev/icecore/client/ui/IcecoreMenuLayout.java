package dev.icecore.client.ui;

/** OneConfig-style window chrome measured in design units (722 x 362), scaled to the current GUI. */
public final class IcecoreMenuLayout {
    public static final float WIDTH = 722.0F;
    public static final float HEIGHT = 362.0F;
    public static final float SIDEBAR = 137.0F;
    public static final float CONTENT_X = 150.0F;
    public static final float CONTENT_RIGHT = 704.0F;
    public static final float HEADER_Y = 18.5F;
    public static final float CHIP_Y = 45.0F;
    public static final float CHIP_H = 19.0F;
    public static final float GRID_Y = 75.0F;
    public static final float PAGE_Y = 76.0F;
    public static final float CARD_W = 131.0F;
    public static final float CARD_H = 72.0F;
    public static final float CARD_GAP_X = 10.0F;
    public static final float CARD_GAP_Y = 11.0F;
    public static final float CARD_BAR = 18.0F;
    public static final int COLUMNS = 4;
    public static final float NAV_LEFT = 10.0F;
    public static final float NAV_WIDTH = 117.0F;
    public static final float NAV_H = 17.0F;
    public static final float SEARCH_X = 553.0F;
    public static final float SEARCH_Y = 10.0F;
    public static final float SEARCH_W = 133.0F;
    public static final float SEARCH_H = 17.0F;
    public static final float CLOSE_X = 705.0F;
    public static final float PROFILE_H = 37.0F;

    // Black glass like the launcher, tinted with its theme: see IcecoreLook.
    public static int WINDOW, WINDOW_LOW, SIDEBAR_COLOR, CARD, CARD_HOVER, CHIP, CHIP_HOVER, FIELD;
    /** A solid ground for tiles, and the two ends of a preview's background. */
    public static int BASE, PANEL_TOP, PANEL_LOW;
    /** The accent, a lighter one, and the text that is readable on them. */
    public static int ICE, ICE_DEEP, ICE_LIGHT, INK;
    public static final int OUTLINE = 0x1CFFFFFF;
    public static final int OUTLINE_HOVER = 0x47FFFFFF;
    public static final int DIVIDER = 0x14FFFFFF;
    public static final int HOVER = 0x12FFFFFF;
    /** The empty part of switches and sliders. */
    public static final int TRACK = 0x2BFFFFFF;
    public static final int TEXT = 0xFFF2F4F8;
    public static final int MUTED = 0xFF9A9FA9;
    public static final int SECTION = 0xCC8F949E;
    public static final int ICON = 0xFFC9CDD6;
    public static final int DANGER = 0xFFFF6B75;

    static {
        paint(0xFF6FC3FF, 0xFF040507, 0.5F);
    }

    /** Mixes every colour from the accent and the window colour of a theme. */
    static void paint(int accent, int background, float glass) {
        int white = 0xFFFFFFFF;
        WINDOW = see(mix(background, white, 0.03F), Math.round(0xFC - 0x78 * glass));
        WINDOW_LOW = see(background, Math.round(0xFF - 0x68 * glass));
        SIDEBAR_COLOR = 0x38000000;
        BASE = mix(background, white, 0.045F);
        CARD = see(mix(background, white, 0.065F), 0xD9);
        CARD_HOVER = see(mix(mix(background, white, 0.11F), accent, 0.05F), 0xEB);
        CHIP = see(mix(background, white, 0.055F), 0xC8);
        CHIP_HOVER = see(mix(background, white, 0.13F), 0xE0);
        FIELD = see(mix(background, 0xFF000000, 0.35F), 0xD9);
        PANEL_TOP = see(mix(mix(background, white, 0.05F), accent, 0.16F), 0xD0);
        PANEL_LOW = see(mix(background, white, 0.02F), 0xD0);
        ICE_DEEP = accent;
        ICE = ICE_LIGHT = mix(accent, white, 0.35F);
        INK = mix(0xFF06080D, accent, 0.08F);
    }

    public static int see(int color, int alpha) {
        return color & 0x00FFFFFF | alpha << 24;
    }

    public static final int I_HUD = 0;
    public static final int I_SEARCH = 1;
    public static final int I_MODS = 2;
    public static final int I_PROFILES = 3;
    public static final int I_KEYBINDS = 4;
    public static final int I_THEMES = 5;
    public static final int I_PREFERENCES = 6;
    public static final int I_CREDITS = 7;
    public static final int I_BACK = 8;
    public static final int I_FORWARD = 9;
    public static final int I_CLOSE = 10;
    public static final int I_MUSIC = 11;
    public static final int I_LYRICS = 12;
    public static final int I_MOVE = 13;
    public static final int I_COMBAT = 14;
    public static final int I_SKIN = 15;
    public static final int I_CAPE = 16;
    public static final int I_FRIENDS = 17;
    public static final int I_NONE = -1;

    public final float scale;
    public final float left;
    public final float top;
    public final float height;

    public IcecoreMenuLayout(int screenWidth, int screenHeight, boolean tall) {
        float fit = Math.min(screenWidth / 1330.0F, screenHeight / 747.0F) * 1.12F;
        fit = Math.min(fit, Math.min((screenWidth - 16) / WIDTH, (screenHeight - 16) / HEIGHT));
        scale = Math.max(0.1F, fit);
        float maxHeight = (screenHeight - 16) / scale;
        height = tall ? Math.max(HEIGHT, Math.min(maxHeight, screenHeight * 0.92F / scale)) : HEIGHT;
        left = Math.round((screenWidth - WIDTH * scale) / 2.0F);
        top = Math.round((screenHeight - height * scale) / 2.0F);
    }

    /** Plain pixels from the screen's corner, {@code scale} GUI pixels each (the friends panel, laid out like the launcher's CSS). */
    public IcecoreMenuLayout(float scale) {
        this.scale = Math.max(0.05F, scale);
        left = 0.0F;
        top = 0.0F;
        height = HEIGHT;
    }

    public float x(float design) {
        return left + design * scale;
    }

    public float y(float design) {
        return top + design * scale;
    }

    public float s(float design) {
        return design * scale;
    }

    public boolean hit(int mouseX, int mouseY, float designX, float designY, float designWidth, float designHeight) {
        float localX = (mouseX - left) / scale;
        float localY = (mouseY - top) / scale;
        return localX >= designX && localX <= designX + designWidth && localY >= designY && localY <= designY + designHeight;
    }

    public static int alpha(int color, int alpha) {
        return (color & 0x00FFFFFF) | (((color >>> 24) * alpha / 255) << 24);
    }

    public static float approach(float current, boolean target, float step) {
        float goal = target ? 1.0F : 0.0F;
        float next = current + (goal - current) * Math.min(1.0F, step);
        return Math.abs(goal - next) < 0.002F ? goal : next;
    }

    public static int mix(int from, int to, float amount) {
        int a = (int) (((from >>> 24) & 255) + ((((to >>> 24) & 255) - ((from >>> 24) & 255)) * amount));
        int r = (int) (((from >>> 16) & 255) + ((((to >>> 16) & 255) - ((from >>> 16) & 255)) * amount));
        int g = (int) (((from >>> 8) & 255) + ((((to >>> 8) & 255) - ((from >>> 8) & 255)) * amount));
        int b = (int) ((from & 255) + (((to & 255) - (from & 255)) * amount));
        return (a << 24) | (r << 16) | (g << 8) | b;
    }

    /** Only lists that are between two rows need this; their edges are cut off. */
    public void clip(float designX, float designY, float designWidth, float designHeight) {
        IcecoreMenuTheme.clip(x(designX), y(designY), x(designX + designWidth), y(designY + designHeight));
    }

    public void rect(float designX, float designY, float designWidth, float designHeight, float radius, int color) {
        IcecoreMenuTheme.roundedRect(x(designX), y(designY), x(designX + designWidth), y(designY + designHeight), s(radius), color);
    }

    public void text(String text, float designX, float centerY, float size, int weight, int color) {
        IcecoreMenuTheme.drawStyled(text, x(designX), y(centerY - size * 0.70F), color, scale, size, weight);
    }

    public void centeredText(String text, float centerX, float centerY, float size, int weight, int color) {
        IcecoreMenuTheme.drawStyled(text, x(centerX) - textWidth(text, size, weight) * scale / 2.0F, y(centerY - size * 0.70F), color, scale, size, weight);
    }

    public float textWidth(String text, float size, int weight) {
        return IcecoreMenuTheme.widthStyled(text, scale, size, 0.0F, weight) / scale;
    }

    public String trim(String text, float designWidth, float size, int weight) {
        if (textWidth(text, size, weight) <= designWidth) return text;
        String result = text;
        while (result.length() > 1 && textWidth(result + "...", size, weight) > designWidth) result = result.substring(0, result.length() - 1);
        return result + "...";
    }

    public void window(int alpha) {
        if (alpha < 255) {
            paintWindow(alpha);
            return;
        }
        // The lights are the dearest part of the menu and stay the same from frame to frame.
        String key = WINDOW + "/" + WINDOW_LOW + "/" + IcecoreLook.light(true) + "/" + IcecoreLook.light(false);
        IcecoreMenuTheme.cached("window", key, x(-17.0F), y(-13.0F), x(WIDTH + 17.0F), y(height + 21.0F), () -> paintWindow(255));
    }

    private void paintWindow(int alpha) {
        for (int layer = 5; layer >= 1; layer--) {
            float spread = layer * 3.0F;
            IcecoreMenuTheme.roundedRect(x(-spread), y(-spread + 4.0F), x(WIDTH + spread), y(height + spread + 4.0F), s(16.0F + spread), alpha(0x12000000, alpha));
        }
        IcecoreMenuTheme.layeredGradientRect(x(0), y(0), x(WIDTH), y(height), s(16.0F), alpha(WINDOW, alpha), alpha(WINDOW_LOW, alpha), true);
        // The launcher's two lights: one from the bottom left, one from the top right.
        IcecoreMenuTheme.glow(x(0), y(0), x(WIDTH), y(height), s(16.0F), x(0), y(height), s(WIDTH * 0.62F), alpha(IcecoreLook.light(true), alpha));
        IcecoreMenuTheme.glow(x(0), y(0), x(WIDTH), y(height), s(16.0F), x(WIDTH), y(0), s(WIDTH * 0.56F), alpha(IcecoreLook.light(false), alpha));
        IcecoreMenuTheme.roundedRect(x(0), y(0), x(SIDEBAR), y(height), s(16.0F), 0.0F, 0.0F, s(16.0F), alpha(SIDEBAR_COLOR, alpha));
        IcecoreMenuTheme.roundedRect(x(SIDEBAR) - 0.5F, y(0), x(SIDEBAR) + 0.5F, y(height), 0.0F, alpha(DIVIDER, alpha));
        IcecoreMenuTheme.roundedRect(x(SIDEBAR), y(36.0F) - 0.5F, x(WIDTH), y(36.0F) + 0.5F, 0.0F, alpha(DIVIDER, alpha));
        IcecoreMenuTheme.outline(x(0), y(0), x(WIDTH), y(height), s(16.0F), s(0.9F), alpha(0x66FFFFFF, alpha), alpha(0x1EFFFFFF, alpha));
    }

    /** The launcher's button colour, light to accent, for switches, chosen chips and the main button. */
    public void accent(float designX, float designY, float designWidth, float designHeight, float radius, float hover, int alpha) {
        IcecoreMenuTheme.layeredGradientRect(x(designX), y(designY), x(designX + designWidth), y(designY + designHeight), s(radius),
            alpha(mix(ICE_LIGHT, 0xFFFFFFFF, hover * 0.3F), alpha), alpha(mix(ICE_DEEP, 0xFFFFFFFF, hover * 0.16F), alpha), false);
    }

    /** A switch 24 wide and 12 high. */
    public void toggle(float right, float centerY, boolean on, int alpha) {
        if (on) accent(right - 24.0F, centerY - 6.0F, 24.0F, 12.0F, 6.0F, 0.0F, alpha);
        else rect(right - 24.0F, centerY - 6.0F, 24.0F, 12.0F, 6.0F, alpha(TRACK, alpha));
        IcecoreMenuTheme.circle(x(right - (on ? 6.0F : 18.0F)), y(centerY), s(4.5F), alpha(on ? 0xFFFFFFFF : 0xFFC9CDD6, alpha));
    }

    /** A pane of glass: lighter at the top, with a bright edge where the light falls. {@code edge} colours it, 0 for plain glass. */
    public void glass(float designX, float designY, float designWidth, float designHeight, float radius, float hover, int edge, int alpha) {
        if (alpha <= 0) return;
        float l = x(designX), t = y(designY), r = x(designX + designWidth), b = y(designY + designHeight), round = s(radius);
        IcecoreMenuTheme.layeredGradientRect(l, t, r, b, round, alpha(mix(0x21FFFFFF, 0x38FFFFFF, hover), alpha), alpha(mix(0x0BFFFFFF, 0x1CFFFFFF, hover), alpha), true);
        if (edge != 0) IcecoreMenuTheme.layeredGradientRect(l, t, r, b, round, alpha(see(edge, 0x08), alpha), alpha(see(edge, 0x30), alpha), true);
        IcecoreMenuTheme.outline(l, t, r, b, round, s(edge != 0 ? 1.0F : 0.7F), alpha(edge != 0 ? edge : mix(0x4DFFFFFF, 0x8CFFFFFF, hover), alpha),
            alpha(edge != 0 ? alpha(edge, 0xA0) : mix(0x16FFFFFF, 0x38FFFFFF, hover), alpha));
    }

    /** The round mark of what is chosen. */
    public void tick(float centerX, float centerY, int color, int alpha) {
        IcecoreMenuTheme.circle(x(centerX), y(centerY), s(5.5F), alpha(color, alpha));
        int ink = alpha(INK, alpha);
        IcecoreMenuTheme.segment(x(centerX - 2.3F), y(centerY + 0.1F), x(centerX - 0.6F), y(centerY + 1.8F), s(1.3F), ink);
        IcecoreMenuTheme.segment(x(centerX - 0.6F), y(centerY + 1.8F), x(centerX + 2.5F), y(centerY - 1.8F), s(1.3F), ink);
    }

    /** The ground and edge of a tile; {@code edge} is 0 for the usual thin glass edge. */
    public void tile(float designX, float designY, float designWidth, float designHeight, float hover, int edge, int alpha) {
        glass(designX, designY, designWidth, designHeight, 11.0F, hover, edge, alpha);
    }

    public static final int OFF = 0;
    public static final int ON = 1;
    public static final int WARN = 2;

    /** The wide button at the bottom of a tile. */
    public void state(String label, float designX, float designY, float designWidth, float designHeight, int kind, float hover, int alpha) {
        if (kind == ON) accent(designX, designY, designWidth, designHeight, 6.0F, hover, alpha);
        else rect(designX, designY, designWidth, designHeight, 6.0F, alpha(kind == WARN ? see(DANGER, 0x38) : mix(0x12FFFFFF, 0x24FFFFFF, hover), alpha));
        centeredText(label, designX + designWidth / 2.0F, designY + designHeight / 2.0F, 6.5F, IcecoreMenuTheme.FONT_SEMIBOLD,
            alpha(kind == ON ? INK : kind == WARN ? DANGER : mix(MUTED, TEXT, hover), alpha));
    }

    public void logo(String brand, int accent, int alpha) {
        IcecoreMenuTheme.drawLogo(x(13.0F), y(9.0F), s(20.0F), alpha);
        text(brand, 37.0F, 16.0F, 11.0F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(TEXT, alpha));
        IcecoreMenuTheme.drawStyled("CLIENT", x(37.3F), y(25.0F - 5.0F * 0.70F), alpha(MUTED, alpha), scale, 5.0F, IcecoreMenuTheme.FONT_MEDIUM, 0.9F);
    }

    public void section(String label, float centerY, int alpha) {
        IcecoreMenuTheme.drawStyled(label, x(14.0F), y(centerY - 5.5F * 0.70F), alpha(SECTION, alpha), scale, 5.5F, IcecoreMenuTheme.FONT_SEMIBOLD, 0.6F);
    }

    public boolean navHit(int mouseX, int mouseY, float centerY) {
        return hit(mouseX, mouseY, NAV_LEFT, centerY - NAV_H / 2.0F, NAV_WIDTH, NAV_H);
    }

    public void nav(int icon, String label, float centerY, boolean active, float hover, int accent, int alpha) {
        float top = centerY - NAV_H / 2.0F;
        float shift = active ? 0.0F : hover * 2.0F;
        if (active) {
            glass(NAV_LEFT, top, NAV_WIDTH, NAV_H, 6.0F, 0.0F, 0, alpha);
            IcecoreMenuTheme.layeredGradientRect(x(NAV_LEFT), y(top), x(NAV_LEFT + NAV_WIDTH), y(top + NAV_H), s(6.0F),
                alpha(see(mix(ICE_DEEP, 0xFFFFFFFF, 0.2F), 0x40), alpha), alpha(see(ICE_DEEP, 0), alpha), false);
            IcecoreMenuTheme.roundedRect(x(NAV_LEFT + 1.0F), y(top + 4.0F), x(NAV_LEFT + 2.8F), y(top + NAV_H - 4.0F), s(0.9F), alpha(ICE_DEEP, alpha));
        } else if (hover > 0.0F) {
            rect(NAV_LEFT, top, NAV_WIDTH, NAV_H, 6.0F, alpha(HOVER, (int) (alpha * hover)));
        }
        int textColor = alpha(active ? 0xFFFFFFFF : mix(MUTED, 0xFFFFFFFF, hover), alpha);
        int iconColor = alpha(active ? ICE : mix(MUTED, 0xFFFFFFFF, hover), alpha);
        icon(icon, 21.0F + shift, centerY, 1.0F, iconColor);
        text(label, 33.0F + shift, centerY, 7.5F, active ? IcecoreMenuTheme.FONT_SEMIBOLD : IcecoreMenuTheme.FONT_MEDIUM, textColor);
    }

    public void header(String title, boolean arrows, boolean canBack, boolean canForward, int alpha) {
        float titleX = CONTENT_X + 4.0F;
        if (arrows) {
            icon(I_BACK, 157.0F, HEADER_Y, 1.0F, alpha(canBack ? TEXT : 0x669A9FA9, alpha));
            icon(I_FORWARD, 175.0F, HEADER_Y, 1.0F, alpha(canForward ? TEXT : 0x669A9FA9, alpha));
            titleX = 189.0F;
        }
        text(title, titleX, HEADER_Y, 11.5F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(TEXT, alpha));
    }

    public boolean backHit(int mouseX, int mouseY) {
        return hit(mouseX, mouseY, 150.0F, 10.0F, 15.0F, 17.0F);
    }

    public boolean forwardHit(int mouseX, int mouseY) {
        return hit(mouseX, mouseY, 168.0F, 10.0F, 15.0F, 17.0F);
    }

    public boolean searchHit(int mouseX, int mouseY) {
        return hit(mouseX, mouseY, SEARCH_X, SEARCH_Y, SEARCH_W, SEARCH_H);
    }

    public boolean closeHit(int mouseX, int mouseY) {
        return hit(mouseX, mouseY, CLOSE_X - 7.0F, SEARCH_Y, 14.0F, SEARCH_H);
    }

    public void search(String value, String placeholder, boolean focused, float hover, int accent, int alpha) {
        int outline = focused ? alpha(ICE_DEEP, alpha) : alpha(mix(OUTLINE, OUTLINE_HOVER, hover), alpha);
        rect(SEARCH_X, SEARCH_Y, SEARCH_W, SEARCH_H, 8.5F, outline);
        rect(SEARCH_X + 0.7F, SEARCH_Y + 0.7F, SEARCH_W - 1.4F, SEARCH_H - 1.4F, 7.8F, alpha(FIELD, alpha));
        float centerY = SEARCH_Y + SEARCH_H / 2.0F;
        icon(I_SEARCH, SEARCH_X + 10.0F, centerY, 0.8F, alpha(focused ? ICE : MUTED, alpha));
        float textX = SEARCH_X + 18.0F;
        float available = SEARCH_W - 24.0F;
        if (value.isEmpty()) {
            text(placeholder, textX, centerY, 6.5F, IcecoreMenuTheme.FONT_REGULAR, alpha(0xFF7D828C, alpha));
        } else {
            String visible = value;
            while (visible.length() > 1 && textWidth(visible, 6.5F, IcecoreMenuTheme.FONT_REGULAR) > available) visible = visible.substring(1);
            text(visible, textX, centerY, 6.5F, IcecoreMenuTheme.FONT_REGULAR, alpha(TEXT, alpha));
            textX += textWidth(visible, 6.5F, IcecoreMenuTheme.FONT_REGULAR) + 0.8F;
        }
        if (focused && System.currentTimeMillis() % 1000L < 520L) {
            IcecoreMenuTheme.roundedRect(x(textX), y(centerY - 4.5F), x(textX) + Math.max(1.0F, s(0.7F)), y(centerY + 4.5F), 0.0F, alpha(TEXT, alpha));
        }
    }

    public void close(float hover, int alpha) {
        icon(I_CLOSE, CLOSE_X, HEADER_Y, 0.9F, alpha(mix(MUTED, TEXT, hover), alpha));
    }

    public float chipWidth(String label, int icon) {
        return textWidth(label, 7.0F, IcecoreMenuTheme.FONT_MEDIUM) + (icon == I_NONE ? 12.0F : 23.0F);
    }

    public void chip(float designX, String label, int icon, boolean active, float hover, int accent, int alpha) {
        float width = chipWidth(label, icon);
        float top = CHIP_Y - (active ? 0.0F : hover * 0.8F);
        if (active) {
            accent(designX, top, width, CHIP_H, CHIP_H / 2.0F, hover, alpha);
        } else {
            glass(designX, top, width, CHIP_H, CHIP_H / 2.0F, hover, 0, alpha);
        }
        float centerY = top + CHIP_H / 2.0F;
        int color = alpha(active ? INK : mix(0xFFC9CDD6, TEXT, hover), alpha);
        float textX = designX + 6.0F;
        if (icon != I_NONE) {
            icon(icon, designX + 10.5F, centerY, 0.75F, color);
            textX = designX + 17.0F;
        }
        text(label, textX, centerY, 7.0F, active ? IcecoreMenuTheme.FONT_SEMIBOLD : IcecoreMenuTheme.FONT_MEDIUM, color);
    }

    public static float cardX(int index) {
        return CONTENT_X + (index % COLUMNS) * (CARD_W + CARD_GAP_X);
    }

    public static float cardY(int index) {
        return GRID_Y + (index / COLUMNS) * (CARD_H + CARD_GAP_Y);
    }

    public boolean cardHit(int mouseX, int mouseY, int index) {
        return hit(mouseX, mouseY, cardX(index), cardY(index), CARD_W, CARD_H);
    }

    public void card(int index, String label, int icon, float hover, float appear, int accent, int alpha) {
        int cardAlpha = (int) (alpha * appear);
        float lift = hover * 1.6F + (1.0F - appear) * 5.0F;
        float cardX = cardX(index);
        float cardY = cardY(index) - lift;
        if (hover > 0.01F) rect(cardX - 1.5F, cardY + 1.5F, CARD_W + 3.0F, CARD_H + 3.0F, 12.0F, alpha(see(ICE_DEEP, 0x1C), (int) (cardAlpha * hover)));
        rect(cardX, cardY, CARD_W, CARD_H, 10.0F, alpha(mix(OUTLINE, OUTLINE_HOVER, hover), cardAlpha));
        IcecoreMenuTheme.layeredGradientRect(x(cardX + 0.7F), y(cardY + 0.7F), x(cardX + CARD_W - 0.7F), y(cardY + CARD_H - 0.7F), s(9.3F),
            alpha(mix(CARD, CARD_HOVER, hover), cardAlpha), alpha(mix(see(BASE, 0x5C), see(CARD_HOVER, 0x7A), hover), cardAlpha), true);
        float tile = 26.0F;
        float tileX = cardX + 10.0F;
        float tileY = cardY + 10.0F;
        IcecoreMenuTheme.layeredGradientRect(x(tileX), y(tileY), x(tileX + tile), y(tileY + tile), s(8.0F),
            alpha(mix(see(ICE_DEEP, 0x38), see(ICE_DEEP, 0x66), hover), cardAlpha), alpha(see(ICE_DEEP, 0x12), cardAlpha), true);
        rect(tileX, tileY, tile, tile, 8.0F, alpha(see(ICE, 0x1A), cardAlpha));
        icon(icon, tileX + tile / 2.0F, tileY + tile / 2.0F, 1.3F, alpha(mix(ICE, 0xFFFFFFFF, hover), cardAlpha));
        icon(I_FORWARD, cardX + CARD_W - 14.0F, tileY + tile / 2.0F, 0.7F, alpha(mix(TRACK, ICE, hover), cardAlpha));
        text(trim(label, CARD_W - 20.0F, 8.0F, IcecoreMenuTheme.FONT_SEMIBOLD), cardX + 10.0F, cardY + CARD_H - 14.0F,
            8.0F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(TEXT, cardAlpha));
        float underline = (CARD_W - 20.0F) * hover;
        if (underline > 0.5F) IcecoreMenuTheme.layeredGradientRect(x(cardX + 10.0F), y(cardY + CARD_H - 5.0F), x(cardX + 10.0F + underline), y(cardY + CARD_H - 3.8F), s(0.6F),
            alpha(ICE_LIGHT, cardAlpha), alpha(see(ICE_DEEP, 0), cardAlpha), false);
    }

    public float avatarX() {
        return x(14.5F);
    }

    public float avatarY() {
        return y(height - PROFILE_H / 2.0F - 1.5F - 7.5F);
    }

    public float avatarSize() {
        return s(15.0F);
    }

    public void profile(String name, String subtitle, int alpha) {
        float top = height - PROFILE_H + 5.0F;
        glass(8.0F, top, SIDEBAR - 16.0F, PROFILE_H - 13.0F, 9.0F, 0.0F, 0, alpha);
        float centerY = height - PROFILE_H / 2.0F - 1.5F;
        rect(13.5F, centerY - 8.5F, 17.0F, 17.0F, 5.0F, alpha(see(ICE_DEEP, 0x22), alpha));
        text(trim(name, SIDEBAR - 52.0F, 7.0F, IcecoreMenuTheme.FONT_SEMIBOLD), 36.0F, centerY - 4.0F, 7.0F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(TEXT, alpha));
        IcecoreMenuTheme.circle(x(37.5F), y(centerY + 4.8F), s(1.6F), alpha(0xFF5EE6A8, alpha));
        text(subtitle, 41.0F, centerY + 4.8F, 5.5F, IcecoreMenuTheme.FONT_MEDIUM, alpha(MUTED, alpha));
    }

    public void icon(int icon, float centerX, float centerY, float size, int color) {
        float k = size;
        float t = 1.05F * Math.max(0.8F, Math.min(1.25F, size));
        switch (icon) {
            case I_HUD:
                box(centerX, centerY, 9.0F * k, 7.5F * k, t, color);
                rect(centerX - 3.0F * k, centerY - 2.2F * k, 3.0F * k, 2.4F * k, 0.5F, color);
                break;
            case I_SEARCH:
                ring(centerX - 1.0F * k, centerY - 1.0F * k, 3.2F * k, t, color);
                line(centerX + 1.4F * k, centerY + 1.4F * k, centerX + 3.8F * k, centerY + 3.8F * k, t, color);
                break;
            case I_MODS:
                for (int row = -1; row <= 1; row++) {
                    float lineY = centerY + row * 3.0F * k;
                    line(centerX - 4.5F * k, lineY, centerX + 4.5F * k, lineY, t, color);
                    dot(centerX + (row == 0 ? 2.0F : row < 0 ? -1.8F : -0.2F) * k, lineY, 1.4F * k, color);
                }
                break;
            case I_PROFILES:
                ring(centerX, centerY - 2.2F * k, 2.1F * k, t, color);
                line(centerX - 3.8F * k, centerY + 4.0F * k, centerX - 2.2F * k, centerY + 1.4F * k, t, color);
                line(centerX - 2.2F * k, centerY + 1.4F * k, centerX + 2.2F * k, centerY + 1.4F * k, t, color);
                line(centerX + 2.2F * k, centerY + 1.4F * k, centerX + 3.8F * k, centerY + 4.0F * k, t, color);
                break;
            case I_KEYBINDS:
                box(centerX, centerY, 10.0F * k, 7.0F * k, t, color);
                for (int key = -1; key <= 1; key++) dot(centerX + key * 2.6F * k, centerY - 1.2F * k, 0.6F * k + t * 0.25F, color);
                line(centerX - 2.4F * k, centerY + 1.6F * k, centerX + 2.4F * k, centerY + 1.6F * k, t, color);
                break;
            case I_THEMES:
                line(centerX - 3.6F * k, centerY + 3.6F * k, centerX + 2.8F * k, centerY - 2.8F * k, t, color);
                line(centerX + 2.0F * k, centerY - 4.2F * k, centerX + 4.2F * k, centerY - 2.0F * k, t, color);
                dot(centerX - 3.8F * k, centerY + 3.8F * k, 1.0F * k, color);
                break;
            case I_PREFERENCES:
                ring(centerX, centerY, 2.0F * k, t, color);
                for (int spoke = 0; spoke < 8; spoke++) {
                    double angle = spoke * Math.PI / 4.0;
                    float cos = (float) Math.cos(angle);
                    float sin = (float) Math.sin(angle);
                    line(centerX + cos * 3.4F * k, centerY + sin * 3.4F * k, centerX + cos * 4.5F * k, centerY + sin * 4.5F * k, t * 1.15F, color);
                }
                break;
            case I_CREDITS:
                ring(centerX, centerY, 4.4F * k, t, color);
                dot(centerX, centerY - 2.0F * k, 0.75F * k, color);
                line(centerX, centerY - 0.2F * k, centerX, centerY + 2.4F * k, t, color);
                break;
            case I_BACK:
                line(centerX + 4.0F * k, centerY, centerX - 4.0F * k, centerY, t, color);
                line(centerX - 4.0F * k, centerY, centerX - 1.2F * k, centerY - 2.8F * k, t, color);
                line(centerX - 4.0F * k, centerY, centerX - 1.2F * k, centerY + 2.8F * k, t, color);
                break;
            case I_FORWARD:
                line(centerX - 4.0F * k, centerY, centerX + 4.0F * k, centerY, t, color);
                line(centerX + 4.0F * k, centerY, centerX + 1.2F * k, centerY - 2.8F * k, t, color);
                line(centerX + 4.0F * k, centerY, centerX + 1.2F * k, centerY + 2.8F * k, t, color);
                break;
            case I_CLOSE:
                line(centerX - 3.3F * k, centerY - 3.3F * k, centerX + 3.3F * k, centerY + 3.3F * k, t, color);
                line(centerX + 3.3F * k, centerY - 3.3F * k, centerX - 3.3F * k, centerY + 3.3F * k, t, color);
                break;
            case I_MUSIC:
                dot(centerX - 2.2F * k, centerY + 3.0F * k, 1.9F * k, color);
                line(centerX - 0.5F * k, centerY + 3.0F * k, centerX - 0.5F * k, centerY - 4.2F * k, t, color);
                line(centerX - 0.5F * k, centerY - 4.2F * k, centerX + 3.4F * k, centerY - 2.6F * k, t, color);
                break;
            case I_LYRICS:
                line(centerX - 4.2F * k, centerY - 3.2F * k, centerX + 4.2F * k, centerY - 3.2F * k, t, color);
                line(centerX - 4.2F * k, centerY, centerX + 2.4F * k, centerY, t, color);
                line(centerX - 4.2F * k, centerY + 3.2F * k, centerX + 3.4F * k, centerY + 3.2F * k, t, color);
                break;
            case I_MOVE:
                line(centerX - 4.4F * k, centerY, centerX + 4.4F * k, centerY, t, color);
                line(centerX, centerY - 4.4F * k, centerX, centerY + 4.4F * k, t, color);
                line(centerX, centerY - 4.4F * k, centerX - 1.6F * k, centerY - 2.8F * k, t, color);
                line(centerX, centerY - 4.4F * k, centerX + 1.6F * k, centerY - 2.8F * k, t, color);
                line(centerX, centerY + 4.4F * k, centerX - 1.6F * k, centerY + 2.8F * k, t, color);
                line(centerX, centerY + 4.4F * k, centerX + 1.6F * k, centerY + 2.8F * k, t, color);
                line(centerX - 4.4F * k, centerY, centerX - 2.8F * k, centerY - 1.6F * k, t, color);
                line(centerX - 4.4F * k, centerY, centerX - 2.8F * k, centerY + 1.6F * k, t, color);
                line(centerX + 4.4F * k, centerY, centerX + 2.8F * k, centerY - 1.6F * k, t, color);
                line(centerX + 4.4F * k, centerY, centerX + 2.8F * k, centerY + 1.6F * k, t, color);
                break;
            case I_SKIN:
                line(centerX - 1.8F * k, centerY - 4.0F * k, centerX - 4.6F * k, centerY - 2.2F * k, t, color);
                line(centerX - 4.6F * k, centerY - 2.2F * k, centerX - 3.2F * k, centerY + 0.2F * k, t, color);
                line(centerX + 1.8F * k, centerY - 4.0F * k, centerX + 4.6F * k, centerY - 2.2F * k, t, color);
                line(centerX + 4.6F * k, centerY - 2.2F * k, centerX + 3.2F * k, centerY + 0.2F * k, t, color);
                line(centerX - 2.6F * k, centerY - 0.6F * k, centerX - 2.6F * k, centerY + 4.2F * k, t, color);
                line(centerX + 2.6F * k, centerY - 0.6F * k, centerX + 2.6F * k, centerY + 4.2F * k, t, color);
                line(centerX - 2.6F * k, centerY + 4.2F * k, centerX + 2.6F * k, centerY + 4.2F * k, t, color);
                line(centerX - 1.8F * k, centerY - 4.0F * k, centerX, centerY - 2.6F * k, t, color);
                line(centerX + 1.8F * k, centerY - 4.0F * k, centerX, centerY - 2.6F * k, t, color);
                break;
            case I_CAPE:
                line(centerX - 2.6F * k, centerY - 4.0F * k, centerX + 2.6F * k, centerY - 4.0F * k, t, color);
                line(centerX - 2.6F * k, centerY - 4.0F * k, centerX - 4.0F * k, centerY + 3.8F * k, t, color);
                line(centerX + 2.6F * k, centerY - 4.0F * k, centerX + 4.0F * k, centerY + 3.8F * k, t, color);
                line(centerX - 4.0F * k, centerY + 3.8F * k, centerX + 4.0F * k, centerY + 3.8F * k, t, color);
                line(centerX - 0.8F * k, centerY - 1.0F * k, centerX - 1.3F * k, centerY + 1.6F * k, t, color);
                line(centerX + 0.8F * k, centerY - 1.0F * k, centerX + 1.3F * k, centerY + 1.6F * k, t, color);
                break;
            case I_FRIENDS:
                ring(centerX - 1.6F * k, centerY - 2.0F * k, 1.9F * k, t, color);
                line(centerX - 5.0F * k, centerY + 4.0F * k, centerX - 3.8F * k, centerY + 1.2F * k, t, color);
                line(centerX - 3.8F * k, centerY + 1.2F * k, centerX + 0.6F * k, centerY + 1.2F * k, t, color);
                line(centerX + 0.6F * k, centerY + 1.2F * k, centerX + 1.8F * k, centerY + 4.0F * k, t, color);
                ring(centerX + 2.6F * k, centerY - 2.8F * k, 1.6F * k, t, color);
                line(centerX + 3.0F * k, centerY - 0.3F * k, centerX + 4.4F * k, centerY - 0.3F * k, t, color);
                line(centerX + 4.4F * k, centerY - 0.3F * k, centerX + 5.2F * k, centerY + 2.2F * k, t, color);
                break;
            case I_COMBAT:
                line(centerX - 3.8F * k, centerY + 3.8F * k, centerX + 3.6F * k, centerY - 3.6F * k, t, color);
                line(centerX - 3.6F * k, centerY + 1.2F * k, centerX - 1.2F * k, centerY + 3.6F * k, t, color);
                break;
            default:
                break;
        }
    }

    private void line(float x1, float y1, float x2, float y2, float thickness, int color) {
        IcecoreMenuTheme.segment(x(x1), y(y1), x(x2), y(y2), s(thickness), color);
    }

    private void ring(float centerX, float centerY, float radius, float thickness, int color) {
        IcecoreMenuTheme.ring(x(centerX), y(centerY), s(radius), s(thickness), color);
    }

    private void dot(float centerX, float centerY, float radius, int color) {
        IcecoreMenuTheme.circle(x(centerX), y(centerY), s(radius), color);
    }

    private void box(float centerX, float centerY, float width, float height, float thickness, int color) {
        float left = centerX - width / 2.0F;
        float right = centerX + width / 2.0F;
        float top = centerY - height / 2.0F;
        float bottom = centerY + height / 2.0F;
        line(left, top, right, top, thickness, color);
        line(right, top, right, bottom, thickness, color);
        line(right, bottom, left, bottom, thickness, color);
        line(left, bottom, left, top, thickness, color);
    }
}
