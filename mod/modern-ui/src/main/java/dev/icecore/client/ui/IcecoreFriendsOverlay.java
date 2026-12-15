package dev.icecore.client.ui;

import java.awt.Graphics2D;
import java.awt.Shape;
import java.awt.geom.RoundRectangle2D;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;

import static dev.icecore.client.ui.IcecoreMenuLayout.*;

/**
 * The launcher's friends panel in the game's pause menu, drawn to the launcher's own measurements: the tab at the
 * right edge, the panel that slides in (who is online, requests, add a player) and the chat window in the corner with
 * emoji, GIFs and voice messages. Sizes are the launcher's CSS pixels; {@link #unit} turns them into GUI pixels.
 */
public final class IcecoreFriendsOverlay {
    public static final IcecoreFriendsOverlay INSTANCE = new IcecoreFriendsOverlay();

    // The launcher's colours (index.html).
    private static final int INK_TEXT = 0xFFEDF6FF, MUTED_TEXT = 0xFF92A7B9, GREEN_TEXT = 0xFF6FDC8C, BAD_TEXT = 0xFFFF8A8D;
    private static final int ONLINE = 0xFF3BA55D, AWAY = 0xFFF0B232, DND = 0xFFF23F43, OFFLINE = 0xFF7D8794;
    private static final int PLAYING = 0xFF7EE2A0;
    private static final int NONE = 0, SEARCH = 1, ADD = 2, CHAT = 3, GIF_SEARCH = 4;
    private static final int NO_PICKER = 0, EMOJI = 1, GIFS = 2;
    private static final float PANEL_W = 334.0F, DM_W = 380.0F;
    private static final float BUBBLE_TEXT = 13.5F, BUBBLE_LINE = 18.9F;

    private static final class Hit {
        final float x, y, w, h;
        final Runnable action;

        Hit(float x, float y, float w, float h, Runnable action) {
            this.x = x;
            this.y = y;
            this.w = w;
            this.h = h;
            this.action = action;
        }
    }

    private List<Hit> hits = new ArrayList<>();
    private List<Hit> drawing = new ArrayList<>();
    private IcecoreMenuLayout layout = new IcecoreMenuLayout(1.0F);
    private float W = 1000.0F, H = 600.0F;
    private float mouseX = -1, mouseY = -1;
    private long lastFrame, friendsAt, chatAt;

    private boolean open;
    /** The launcher's CSS transitions: where the panel, tab, chat window and pickers are, as time goes by. */
    private final Move panelMove = new Move(), panelFade = new Move(), tabMove = new Move(), tabHoverMove = new Move();
    private final Move dmIn = new Move(), dmFade = new Move(), dmOut = new Move();
    private float openness, tabHover, dmShown;
    private IcecoreSocial.Friend chat;
    /** The chat window being drawn: the open chat, or the one sliding away after it closed. */
    private IcecoreSocial.Friend dmFriend;
    private long pickerAt;
    /** When each message was first seen; those there when the chat loaded count as old (0). */
    private final java.util.Map<Long, Long> bornAt = new java.util.HashMap<>();
    private String seededFor = "";
    private int focus = NONE;
    private String search = "", addName = "", draft = "", gifQuery = "";
    private boolean adding;
    private String clearedFor = "";
    private float listScroll, listMax;
    private float chatScroll, chatSmooth;
    private int picker = NO_PICKER, emojiCategory;
    private float pickerScroll, pickerMax;
    private String armed = "";
    private long armedAt;
    /** The panel and chat sit inside this part of the screen (CSS pixels from the left). */
    private float areaLeft;

    private IcecoreFriendsOverlay() {
    }

    // ---- What the pause screen asks ---------------------------------------------------------------------------------

    /** CSS pixels to GUI pixels: the launcher's window is about 1180 x 640 of them. */
    /** The game's GUI scale, set before each frame (see IcecoreFriendsLayer); 0 when unknown. */
    public static volatile float guiScale;

    /**
     * GUI pixels per launcher pixel. Like the launcher on a 1080p screen, one launcher pixel is about one real pixel
     * (a bit more on bigger screens), and it never grows past what fits.
     */
    public static float unit(int guiWidth, int guiHeight) {
        float fit = Math.min(guiWidth / 1180.0F, guiHeight / 640.0F);
        float real = guiScale > 0.0F ? Math.max(0.85F, Math.min(2.0F, guiHeight * guiScale / 1080.0F)) / guiScale : fit * 0.62F;
        return Math.max(0.25F, Math.min(3.0F, Math.min(fit, real)));
    }

    /** Where the picture goes, in GUI pixels: left, top, width, height. Only the right part of the screen is painted. */
    public float[] area(int guiWidth, int guiHeight) {
        float unit = unit(guiWidth, guiHeight);
        float left = Math.max(0.0F, guiWidth - 430.0F * unit);
        return new float[] {(float) Math.floor(left), 0.0F, guiWidth - (float) Math.floor(left), guiHeight};
    }

    /** True while something moves, so the picture is painted every frame; otherwise a few times a second is enough. */
    public boolean busy() {
        long now = System.currentTimeMillis();
        return open || chat != null || dmFriend != null || openness > 0.001F || panelMove.moving(now) || tabMove.moving(now) || tabHoverMove.moving(now) || IcecoreSocial.recording;
    }

    /** True while a text field has the keyboard. */
    public boolean typing() {
        return focus != NONE && (open || chat != null);
    }

    public void opened() {
        friendsAt = 0L;
    }

    public void paint(int guiWidth, int guiHeight, double mouseGuiX, double mouseGuiY) {
        float unit = unit(guiWidth, guiHeight);
        if (layout.scale != unit) layout = new IcecoreMenuLayout(unit);
        W = guiWidth / unit;
        H = guiHeight / unit;
        areaLeft = Math.max(0.0F, W - 430.0F);
        mouseX = (float) (mouseGuiX / unit);
        mouseY = (float) (mouseGuiY / unit);
        long now = System.currentTimeMillis();
        float seconds = lastFrame == 0L ? 0.016F : Math.min(0.1F, (now - lastFrame) / 1000.0F);
        lastFrame = now;
        float ease = 1.0F - (float) Math.exp(-seconds * 16.0F);
        openness = panelMove.value(now);
        if (!open && openness <= 0.0F) panelFade.jump(0.0F);
        tabHover = tabHoverMove.value(now);
        if (dmFriend != null && chat == null && !dmOut.moving(now)) dmFriend = null;
        dmShown = dmFriend == null ? 0.0F : 1.0F;
        if (now - friendsAt > (open || chat != null ? 5000L : 20000L)) {
            friendsAt = now;
            IcecoreSocial.refreshFriends();
        }
        if (chat != null && now - chatAt > 2500L) {
            chatAt = now;
            IcecoreSocial.refreshChat();
        }
        if (!armed.isEmpty() && now - armedAt > 3000L) armed = "";
        drawing = new ArrayList<>();
        if (openness > 0.0F) {
            int before = drawing.size();
            drawPanel(now);
            if (!open) drawing.subList(before, drawing.size()).clear();
        }
        drawTab(now);
        if (dmFriend != null) {
            int before = drawing.size();
            drawChat(now);
            if (chat == null) drawing.subList(before, drawing.size()).clear();
        }
        hits = drawing;
    }

    public boolean click(double mouseGuiX, double mouseGuiY, int button) {
        float x = (float) (mouseGuiX / layout.scale), y = (float) (mouseGuiY / layout.scale);
        // Clicks near the right edge go to the log, so a click that does nothing can be traced.
        if (x > W - 430.0F) {
            StringBuilder where = new StringBuilder();
            for (Hit hit : hits) where.append(" [").append(Math.round(hit.x)).append(',').append(Math.round(hit.y)).append(' ').append(Math.round(hit.w)).append('x').append(Math.round(hit.h)).append(hit.action == BLOCK ? " block]" : "]");
            System.out.println("[ICECORE] Friends click " + button + " at " + Math.round(x) + "," + Math.round(y) + " (gui " + Math.round(mouseGuiX) + "," + Math.round(mouseGuiY) + ", scale " + layout.scale + ") of " + Math.round(W) + "x" + Math.round(H) + ":" + where);
        }
        if (button == 1) return inside(x, y);
        for (int index = hits.size() - 1; index >= 0; index--) {
            Hit hit = hits.get(index);
            if (x < hit.x || x > hit.x + hit.w || y < hit.y || y > hit.y + hit.h) continue;
            long before = IcecoreSocial.soundAt;
            hit.action.run();
            if (IcecoreSocial.soundAt == before) IcecoreSocial.sound("click", false);
            return true;
        }
        // A click elsewhere leaves the text fields and closes the pickers.
        boolean mine = inside(x, y);
        if (picker != NO_PICKER) closePicker();
        if (!mine) focus = NONE;
        return mine;
    }

    /** True over the tab, the open panel or the chat window. */
    private boolean inside(float x, float y) {
        for (Hit hit : hits) if (hit.action == BLOCK && x >= hit.x && x <= hit.x + hit.w && y >= hit.y && y <= hit.y + hit.h) return true;
        return false;
    }

    private static final Runnable BLOCK = () -> { };

    public boolean scroll(double mouseGuiX, double mouseGuiY, double amount) {
        float x = (float) (mouseGuiX / layout.scale), y = (float) (mouseGuiY / layout.scale);
        if (amount == 0.0 || !inside(x, y)) return false;
        float step = (float) -amount * 40.0F;
        if (chat != null && picker != NO_PICKER && overPicker(x, y)) pickerScroll = clamp(pickerScroll + step, 0.0F, pickerMax);
        else if (chat != null && overChat(x, y)) chatScroll = Math.max(0.0F, chatScroll - step);
        else if (open) listScroll = clamp(listScroll + step, 0.0F, listMax);
        return true;
    }

    /** GLFW key codes: Escape 256, Enter 257/335, Backspace 259. */
    public boolean key(int code) {
        return key(code, false);
    }

    /** A key with Ctrl (Cmd on a Mac) held or not; letters come as GLFW codes (A = 65). */
    public boolean key(int code, boolean control) {
        if (code == 256) {
            if (picker != NO_PICKER) {
                closePicker();
                return true;
            }
            if (focus != NONE) {
                if (focus == ADD) adding = false;
                focus = NONE;
                return true;
            }
            if (chat != null) {
                closeChat();
                return true;
            }
            if (open) {
                setOpen(false);
                IcecoreSocial.sound("panel", false);
                return true;
            }
            return false;
        }
        if (focus == NONE) return false;
        if (selected && selectedField != focus) selected = false;
        if (control && (code >= 65 && code <= 90 || code == 259)) {
            String value = field();
            if (code == 65) {
                selected = !value.isEmpty();
                selectedField = focus;
            } else if (code == 67 || code == 88) {
                if (selected && !value.isEmpty()) {
                    IcecoreClipboard.set(value);
                    if (code == 88) edit("", false);
                }
            } else if (code == 86) {
                String pasted = IcecoreClipboard.get().replace("\r", "").replace('\n', ' ').replace('\t', ' ');
                StringBuilder clean = new StringBuilder();
                for (int i = 0; i < pasted.length(); i++) if (pasted.charAt(i) >= 32 && pasted.charAt(i) != 127) clean.append(pasted.charAt(i));
                String result = (selected ? "" : value) + clean;
                edit(result.length() > limit() ? result.substring(0, limit()) : result, false);
            } else if (code == 90) undo(true);
            else if (code == 89) undo(false);
            else if (code == 259) edit(selected ? "" : dropWord(value), false);
            return true;
        }
        if (code == 257 || code == 335) {
            if (focus == ADD) IcecoreSocial.add(addName);
            else if (focus == CHAT && chat != null) sendTyped();
            else if (focus == GIF_SEARCH) {
                gifQuery = gifQuery.trim();
                pickerScroll = 0.0F;
                IcecoreSocial.searchGifs(gifQuery);
            }
            return true;
        }
        if (code == 259) {
            edit(selected ? "" : backspace(field()), true);
            return true;
        }
        // Other keys (letters, the menu key) belong to the text field while it is open.
        return true;
    }

    public boolean typed(char character) {
        if (focus == NONE || character < 32 || character == 127) return false;
        boolean replacing = selected && selectedField == focus;
        String value = replacing ? "" : field();
        if (value.length() < limit()) edit(value + character, !replacing);
        return true;
    }

    private int limit() {
        return focus == ADD ? 16 : focus == CHAT ? 500 : 100;
    }

    // ---- Editing: Ctrl+A selects the whole field, Ctrl+Z / Ctrl+Y undo and redo ----------------------------------

    private boolean selected;
    private int selectedField = NONE;
    private final java.util.Map<Integer, java.util.ArrayDeque<String>> undos = new java.util.HashMap<>(), redos = new java.util.HashMap<>();
    private long editAt;
    private int editField = NONE;

    private java.util.ArrayDeque<String> stack(java.util.Map<Integer, java.util.ArrayDeque<String>> stacks) {
        java.util.ArrayDeque<String> stack = stacks.get(focus);
        if (stack == null) stacks.put(focus, stack = new java.util.ArrayDeque<>());
        return stack;
    }

    /** Changes the focused field, remembering what it was; typing in one go is undone together. */
    private void edit(String value, boolean typing) {
        String old = field();
        selected = false;
        if (value.equals(old)) return;
        long now = System.currentTimeMillis();
        if (!typing || now - editAt > 900L || editField != focus || stack(undos).isEmpty()) {
            java.util.ArrayDeque<String> undo = stack(undos);
            undo.push(old);
            while (undo.size() > 100) undo.removeLast();
        }
        editAt = typing ? now : 0L;
        editField = focus;
        stack(redos).clear();
        setField(value);
    }

    private void undo(boolean back) {
        java.util.ArrayDeque<String> from = stack(back ? undos : redos), to = stack(back ? redos : undos);
        if (from.isEmpty()) return;
        to.push(field());
        setField(from.pop());
        selected = false;
        editAt = 0L;
    }

    /** Ctrl+Backspace: the last word and the spaces after it. */
    private static String dropWord(String text) {
        int end = text.length();
        while (end > 0 && Character.isWhitespace(text.charAt(end - 1))) end--;
        while (end > 0 && !Character.isWhitespace(text.charAt(end - 1))) end--;
        return text.substring(0, end);
    }

    private String field() {
        return focus == SEARCH ? search : focus == ADD ? addName : focus == GIF_SEARCH ? gifQuery : draft;
    }

    private void setField(String value) {
        if (focus == SEARCH) {
            search = value;
            listScroll = 0.0F;
        } else if (focus == ADD) addName = value;
        else if (focus == GIF_SEARCH) gifQuery = value;
        else draft = value;
    }

    private static String backspace(String text) {
        if (text.isEmpty()) return text;
        List<String> pieces = IcecoreSocial.pieces(text);
        String last = pieces.get(pieces.size() - 1);
        return last.startsWith("\u0000") ? text.substring(0, text.length() - (last.length() - 1)) : text.substring(0, text.length() - 1);
    }

    // ---- The tab ----------------------------------------------------------------------------------------------------

    private void drawTab(long now) {
        float moved = tabMove.value(now);
        float right = 14.0F + 348.0F * moved;
        float width = 26.0F + 4.0F * tabHover;
        float x = W - right - width, y = H / 2.0F - 33.0F, h = 66.0F;
        boolean over = over(x, y, width, h);
        // .friends-tab: width .18s ease, right .28s cubic-bezier(.2,.8,.2,1).
        if (tabHoverMove.target() != (over ? 1.0F : 0.0F)) tabHoverMove.go(over ? 1.0F : 0.0F, now, 180, 0.25F, 0.1F, 0.25F, 1.0F);
        // Its shadow to the left, then glass over dark blue.
        for (int ring = 1; ring <= 4; ring++) layout.rect(x - ring * 2.0F, y + 2.0F - ring, width + ring * 2.0F, h + ring * 2.0F, 14.0F + ring * 2.0F, 0x0A000000);
        layout.rect(x, y, width, h, 14.0F, mix(tone(0.03F, 0.08F, 0xD9), tone(0.03F, 0.08F, 0xE6), tabHover));
        IcecoreMenuTheme.gradientRect(layout.x(x), layout.y(y), layout.x(x + width), layout.y(y + h), layout.s(14.0F),
            mix(0x1CFFFFFF, see(ICE_DEEP, 0x4D), tabHover), 0x08FFFFFF, true);
        IcecoreMenuTheme.outline(layout.x(x), layout.y(y), layout.x(x + width), layout.y(y + h), layout.s(14.0F), layout.s(1.0F), 0x1FFFFFFF, 0x1FFFFFFF);
        layout.rect(x + 3.0F, y + 1.0F, width - 6.0F, 1.0F, 0.5F, 0x14FFFFFF);
        // The chevron points left, and right while the panel is open.
        int ink = mix(0xFFDFEFFF, 0xFFFFFFFF, tabHover);
        float cx = x + width / 2.0F, cy = y + h / 2.0F, turn = 1.0F - 2.0F * moved;
        line(cx + 2.0F * turn, cy - 4.0F, cx - 2.0F * turn, cy, 1.4F, ink);
        line(cx - 2.0F * turn, cy, cx + 2.0F * turn, cy + 4.0F, 1.4F, ink);
        // How many are online, or red with the number of friend requests.
        int waiting = IcecoreSocial.requests.size();
        int online = 0;
        for (IcecoreSocial.Friend friend : IcecoreSocial.friends) if (friend.online) online++;
        String count = waiting > 0 ? String.valueOf(waiting) : online > 0 ? String.valueOf(online) : "";
        if (!count.isEmpty()) {
            float bw = Math.max(18.0F, layout.textWidth(count, 9.5F, IcecoreMenuTheme.FONT_SEMIBOLD) + 10.0F);
            layout.rect(x - 7.0F, y - 7.0F, bw, 18.0F, 9.0F, tone(0.03F, 0.08F, 0xFF));
            layout.rect(x - 5.0F, y - 5.0F, bw - 4.0F, 14.0F, 7.0F, waiting > 0 ? DND : ONLINE);
            layout.centeredText(count, x - 7.0F + bw / 2.0F, y + 2.0F, 9.5F, IcecoreMenuTheme.FONT_SEMIBOLD, waiting > 0 ? 0xFFFFFFFF : 0xFF04130A);
        }
        drawing.add(new Hit(x - 7.0F, y - 7.0F, width + 7.0F, h + 7.0F, BLOCK));
        drawing.add(new Hit(x, y, width, h, () -> {
            setOpen(!open);
            IcecoreSocial.sound("panel", open);
        }));
    }

    // ---- The panel --------------------------------------------------------------------------------------------------

    private void drawPanel(long now) {
        // .friends-panel: transform .3s cubic-bezier(.2,.8,.2,1), opacity .2s; it slides away without fading.
        float shown = openness;
        int alpha = (int) (255 * clamp(panelFade.value(System.currentTimeMillis()), 0.0F, 1.0F));
        float x = W - 14.0F - PANEL_W + (PANEL_W + 30.0F) * (1.0F - shown), y = 18.0F, h = H - 36.0F;
        layout.rect(x, y, PANEL_W, h, 18.0F, alpha(tone(0.02F, 0.06F, 0xF0), alpha));
        IcecoreMenuTheme.gradientRect(layout.x(x), layout.y(y), layout.x(x + PANEL_W), layout.y(y + h * 0.5F), layout.s(18.0F), alpha(0x10FFFFFF, alpha), alpha(0x03FFFFFF, alpha), true);
        IcecoreMenuTheme.outline(layout.x(x), layout.y(y), layout.x(x + PANEL_W), layout.y(y + h), layout.s(18.0F), layout.s(1.0F), alpha(0x1AFFFFFF, alpha), alpha(0x1AFFFFFF, alpha));
        layout.rect(x + 8.0F, y + 1.0F, PANEL_W - 16.0F, 1.0F, 0.5F, alpha(0x14FFFFFF, alpha));
        drawing.add(new Hit(x, y, PANEL_W, h, BLOCK));

        // Head: "Friends", how many are online, close.
        List<IcecoreSocial.Friend> friends = IcecoreSocial.friends;
        int online = 0;
        for (IcecoreSocial.Friend friend : friends) if (friend.online) online++;
        layout.text("Friends", x + 18.0F, y + 28.5F, 19.0F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(INK_TEXT, alpha));
        if (IcecoreSocial.loaded) layout.text(online + " online", x + 18.0F, y + 48.0F, 10.5F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(GREEN_TEXT, alpha));
        iconButton(x + PANEL_W - 16.0F - 30.0F, y + 21.0F, 0, alpha, () -> {
            setOpen(false);
            IcecoreSocial.sound("panel", false);
        }, Glyph.CLOSE);

        // Search and "Add player".
        float tools = y + 68.6F;
        float searchW = PANEL_W - 28.0F - 38.0F - 8.0F;
        boolean searching = focus == SEARCH;
        layout.rect(x + 14.0F, tools, searchW, 38.0F, 19.0F, alpha(0x08FFFFFF, alpha));
        border(x + 14.0F, tools, searchW, 38.0F, 19.0F, searching ? see(ICE_DEEP, 0x99) : 0x14FFFFFF, alpha);
        glyph(Glyph.SEARCH, x + 14.0F + 12.0F + 7.5F, tools + 19.0F, 15.0F, alpha(MUTED_TEXT, alpha));
        fieldText(search, "Search friends", x + 14.0F + 35.0F, tools + 19.0F, searchW - 47.0F, 12.0F, searching, alpha, now);
        drawing.add(new Hit(x + 14.0F, tools, searchW, 38.0F, () -> focus = SEARCH));
        float addX = x + PANEL_W - 14.0F - 38.0F;
        boolean overAdd = over(addX, tools, 38.0F, 38.0F);
        for (int ring = 1; ring <= 3; ring++) IcecoreMenuTheme.circle(layout.x(addX + 19.0F), layout.y(tools + 25.0F), layout.s(19.0F + ring * 2.0F), alpha(see(ICE_DEEP, 0x12), alpha));
        IcecoreMenuTheme.push();
        IcecoreMenuTheme.gradientRect(layout.x(addX), layout.y(tools - (overAdd ? 1.0F : 0.0F)), layout.x(addX + 38.0F), layout.y(tools + 38.0F - (overAdd ? 1.0F : 0.0F)), layout.s(19.0F),
            alpha(mix(ICE_DEEP, 0xFFFFFFFF, overAdd ? 0.12F : 0.0F), alpha), alpha(mix(ICE_LIGHT, 0xFF7A5CFF, 0.35F), alpha), false);
        IcecoreMenuTheme.pop();
        glyph(Glyph.USER_PLUS, addX + 19.0F, tools + 19.0F - (overAdd ? 1.0F : 0.0F), 16.0F, alpha(0xFFFFFFFF, alpha));
        drawing.add(new Hit(addX, tools, 38.0F, 38.0F, () -> {
            adding = !adding;
            IcecoreSocial.sound("add", adding);
            IcecoreSocial.addNote = "";
            focus = adding ? ADD : focus == ADD ? NONE : focus;
        }));

        // The "Minecraft name" field under it.
        float listTop = tools + 38.0F + 8.0F;
        if (adding) {
            float rowY = listTop + 2.0F, sendW = layout.textWidth("Send", 11.5F, IcecoreMenuTheme.FONT_SEMIBOLD) + 28.0F;
            float inputW = PANEL_W - 28.0F - 4.0F - 6.0F - sendW;
            layout.rect(x + 16.0F, rowY, inputW, 36.0F, 10.0F, alpha(0x0AFFFFFF, alpha));
            border(x + 16.0F, rowY, inputW, 36.0F, 10.0F, focus == ADD ? see(ICE_DEEP, 0x99) : 0x1CFFFFFF, alpha);
            fieldText(addName, "Minecraft name", x + 28.0F, rowY + 18.0F, inputW - 24.0F, 12.0F, focus == ADD, alpha, now);
            drawing.add(new Hit(x + 16.0F, rowY, inputW, 36.0F, () -> focus = ADD));
            float sendX = x + 16.0F + inputW + 6.0F;
            boolean busy = IcecoreSocial.adding;
            layout.rect(sendX, rowY, sendW, 36.0F, 10.0F, alpha(mix(ICE_DEEP, tone(0.03F, 0.08F, 0xFF), 0.3F), busy ? alpha * 6 / 10 : alpha));
            layout.centeredText("Send", sendX + sendW / 2.0F, rowY + 18.0F, 11.5F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(0xFFFFFFFF, alpha));
            drawing.add(new Hit(sendX, rowY, sendW, 36.0F, () -> IcecoreSocial.add(addName)));
            listTop = rowY + 36.0F + 2.0F;
            String note = IcecoreSocial.addNote;
            if (!note.isEmpty()) {
                layout.text(layout.trim(note, PANEL_W - 36.0F, 10.5F, IcecoreMenuTheme.FONT_MEDIUM), x + 18.0F, listTop + 6.0F + 7.0F, 10.5F, IcecoreMenuTheme.FONT_MEDIUM,
                    alpha(IcecoreSocial.addGood ? GREEN_TEXT : BAD_TEXT, alpha));
                listTop += 6.0F + 15.0F;
                // A request that went out empties the field, once.
                if (IcecoreSocial.addGood && !note.equals(clearedFor)) {
                    clearedFor = note;
                    addName = "";
                }
            }
            listTop += 8.0F;
        }
        drawList(x, listTop, y + h, alpha, now);
    }

    private void drawList(float x, float top, float bottom, int alpha, long now) {
        float left = x + 8.0F, width = PANEL_W - 16.0F, viewTop = top + 2.0F, viewBottom = bottom - 14.0F;
        if (!IcecoreSocial.problem.isEmpty() && IcecoreSocial.friends.isEmpty()) {
            empty(IcecoreSocial.problem, x, top, alpha);
            return;
        }
        if (!IcecoreSocial.loaded) {
            empty("Loading friends…", x, top, alpha);
            return;
        }
        String wanted = search.trim().toLowerCase();
        List<IcecoreSocial.Person> requests = new ArrayList<>(), sent = new ArrayList<>();
        List<IcecoreSocial.Friend> on = new ArrayList<>(), off = new ArrayList<>();
        for (IcecoreSocial.Person person : IcecoreSocial.requests) if (person.name.toLowerCase().contains(wanted)) requests.add(person);
        for (IcecoreSocial.Person person : IcecoreSocial.sent) if (person.name.toLowerCase().contains(wanted)) sent.add(person);
        for (IcecoreSocial.Friend friend : IcecoreSocial.friends) {
            if (!friend.name.toLowerCase().contains(wanted)) continue;
            (friend.online ? on : off).add(friend);
        }
        if (requests.isEmpty() && sent.isEmpty() && on.isEmpty() && off.isEmpty()) {
            if (wanted.isEmpty()) {
                glyph(Glyph.USERS, x + PANEL_W / 2.0F, top + 54.0F, 28.0F, alpha(MUTED_TEXT, alpha));
                empty("No friends yet. Press + and add a player by their Minecraft name.", x, top + 30.0F, alpha);
            } else empty("Nobody called \"" + search.trim() + "\".", x, top, alpha);
            return;
        }
        clipPush(left, viewTop, width, viewBottom - viewTop);
        float y = viewTop - listScroll;
        y = section("Requests — " + requests.size(), requests.size(), left, y, alpha);
        for (final IcecoreSocial.Person person : requests) {
            y = personRow(person.uuid, person.name, null, "Wants to be your friend", false, left, y, width, viewTop, viewBottom, alpha);
            float bx = left + width - 8.0F - 30.0F;
            rowButton(bx, y - 48.0F + 9.0F, viewTop, viewBottom, alpha, Glyph.CLOSE, 0xFFB8333A, false,
                () -> IcecoreSocial.act("friendDecline", person.uuid, ""));
            rowButton(bx - 34.0F, y - 48.0F + 9.0F, viewTop, viewBottom, alpha, Glyph.CHECK, 0xFF2F8F4E, false,
                () -> IcecoreSocial.act("friendAccept", person.uuid, "You and " + person.name + " are friends now."));
        }
        y = section("Online — " + on.size(), on.size(), left, y, alpha);
        for (IcecoreSocial.Friend friend : on) y = friendRow(friend, left, y, width, viewTop, viewBottom, alpha);
        y = section("Offline — " + off.size(), off.size(), left, y, alpha);
        for (IcecoreSocial.Friend friend : off) y = friendRow(friend, left, y, width, viewTop, viewBottom, alpha);
        y = section("Sent — " + sent.size(), sent.size(), left, y, alpha);
        for (final IcecoreSocial.Person person : sent) {
            boolean hover = over(left, y, width, 48.0F) && mouseY >= viewTop && mouseY <= viewBottom;
            y = personRow(person.uuid, person.name, null, "Request sent", false, left, y, width, viewTop, viewBottom, alpha);
            if (hover) rowButton(left + width - 8.0F - 30.0F, y - 39.0F, viewTop, viewBottom, alpha, Glyph.CLOSE, 0xFFB8333A, false,
                () -> IcecoreSocial.act("friendRemove", person.uuid, ""));
        }
        clipPop();
        listMax = Math.max(0.0F, y + listScroll - viewBottom);
        listScroll = clamp(listScroll, 0.0F, listMax);
    }

    private float section(String title, int count, float left, float y, int alpha) {
        if (count == 0) return y;
        layout.text(title.toUpperCase(), left + 10.0F, y + 12.0F + 4.75F, 9.5F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(MUTED_TEXT, alpha));
        return y + 12.0F + 9.5F + 5.0F;
    }

    private float friendRow(final IcecoreSocial.Friend friend, float left, float y, float width, float viewTop, float viewBottom, int alpha) {
        boolean hover = over(left, y, width, 48.0F) && mouseY >= viewTop && mouseY <= viewBottom;
        boolean playing = friend.online && !friend.playing.isEmpty() || !friend.hosting.isEmpty();
        float next = personRow(friend.uuid, friend.name, friend, describe(friend), playing, left, y, width, viewTop, viewBottom, alpha);
        if (y + 48.0F < viewTop || y > viewBottom) return next;
        // Message, then remove (only while the row is under the mouse); Invite first while the player hosts a world.
        float bx = left + width - 8.0F - 30.0F, by = y + 9.0F;
        final String removeKey = "remove" + friend.uuid;
        if (hover || armed.equals(removeKey)) {
            boolean sure = armed.equals(removeKey);
            rowButton(bx, by, viewTop, viewBottom, alpha, Glyph.USER_MINUS, 0xFFB8333A, sure, () -> {
                if (armed.equals(removeKey)) {
                    armed = "";
                    IcecoreSocial.act("friendRemove", friend.uuid, friend.name + " is no longer your friend.");
                } else {
                    armed = removeKey;
                    armedAt = System.currentTimeMillis();
                }
            });
            if (sure) layout.text("Click again to remove", left + 56.0F, y + 7.0F + 30.0F, 9.0F, IcecoreMenuTheme.FONT_MEDIUM, alpha(BAD_TEXT, alpha));
        }
        bx -= 34.0F;
        rowButton(bx, by, viewTop, viewBottom, alpha, Glyph.MESSAGE, 0, false, () -> openChat(friend));
        if (IcecoreSocial.hosting && friend.online && friend.hosting.isEmpty()) {
            bx -= 34.0F;
            rowButton(bx, by, viewTop, viewBottom, alpha, Glyph.SEND, 0xFF2F8F4E, false, () -> IcecoreSocial.invite(friend));
        }
        return next;
    }

    /** One row: the face with its status, the name and a line under it. Returns where the next row starts. */
    private float personRow(String uuid, String name, IcecoreSocial.Friend friend, String line, boolean playing, float left, float y, float width,
                            float viewTop, float viewBottom, int alpha) {
        if (y + 48.0F < viewTop || y > viewBottom) return y + 48.0F;
        boolean hover = over(left, y, width, 48.0F) && mouseY >= viewTop && mouseY <= viewBottom;
        if (hover) layout.rect(left, y, width, 48.0F, 12.0F, alpha(0x0AFFFFFF, alpha));
        boolean offline = friend != null && !friend.online;
        int faded = offline ? alpha * 55 / 100 : alpha;
        face(uuid, name, left + 8.0F, y + 7.0F, 34.0F, 10.0F, faded);
        if (friend != null) badge(friend, left + 8.0F + 34.0F + 4.0F - 14.0F, y + 7.0F + 34.0F + 4.0F - 14.0F, 14.0F, tone(0.03F, 0.06F, 0xFF), alpha);
        float textX = left + 8.0F + 34.0F + 11.0F, textW = width - 8.0F - 34.0F - 11.0F - 8.0F - (hover ? 104.0F : 70.0F);
        layout.text(layout.trim(name, textW, 12.5F, IcecoreMenuTheme.FONT_SEMIBOLD), textX, y + 7.0F + 1.0F + 7.8F, 12.5F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(INK_TEXT, faded));
        layout.text(layout.trim(line, textW, 10.5F, IcecoreMenuTheme.FONT_MEDIUM), textX, y + 7.0F + 1.0F + 15.6F + 2.0F + 6.8F, 10.5F, IcecoreMenuTheme.FONT_MEDIUM,
            alpha(playing ? PLAYING : MUTED_TEXT, alpha));
        if (friend != null && hover) drawing.add(new Hit(left, y, width - 80.0F, 48.0F, () -> openChat(friend)));
        return y + 48.0F;
    }

    /** A round button in a row; red or green on hover for remove, decline, accept and invite. */
    private void rowButton(float x, float y, float viewTop, float viewBottom, int alpha, Glyph glyph, int hoverColour, boolean on, Runnable action) {
        if (y + 30.0F < viewTop || y > viewBottom) return;
        iconButton(x, y, hoverColour, on ? alpha | 0x1000 : alpha, action, glyph);
    }

    /** The launcher's 30-pixel round icon button. */
    private void iconButton(float x, float y, int hoverColour, int alphaFlags, Runnable action, Glyph glyph) {
        int alpha = alphaFlags & 0xFFF;
        boolean on = (alphaFlags & 0x1000) != 0;
        boolean hover = over(x, y, 30.0F, 30.0F) || on;
        int ground = hover ? hoverColour != 0 ? hoverColour : 0x1CFFFFFF : 0x0AFFFFFF;
        IcecoreMenuTheme.circle(layout.x(x + 15.0F), layout.y(y + 15.0F), layout.s(15.0F), alpha(ground, alpha));
        glyph(glyph, x + 15.0F, y + 15.0F, 15.0F, alpha(hover ? 0xFFFFFFFF : 0xFFB8C7D6, alpha));
        drawing.add(new Hit(x, y, 30.0F, 30.0F, action));
    }

    private void empty(String text, float x, float top, int alpha) {
        float y = top + 40.0F + 30.0F;
        for (String row : wrap(text, PANEL_W - 44.0F, 12.0F)) {
            layout.centeredText(row, x + PANEL_W / 2.0F, y, 12.0F, IcecoreMenuTheme.FONT_MEDIUM, alpha(MUTED_TEXT, alpha));
            y += 18.0F;
        }
    }

    private static String describe(IcecoreSocial.Friend friend) {
        if (!friend.hosting.isEmpty()) return "Hosting " + friend.hosting;
        if (friend.online && !friend.playing.isEmpty()) return "Playing " + friend.playing;
        if (friend.online) return "dnd".equals(friend.status) ? "Do not disturb" : "away".equals(friend.status) ? "Away" : "Online";
        if (friend.lastSeen <= 0L) return "Offline";
        long minutes = (System.currentTimeMillis() - friend.lastSeen) / 60000L;
        return minutes < 60 ? "Last seen " + Math.max(1, minutes) + " min ago" : minutes < 1440 ? "Last seen " + minutes / 60 + " h ago" : "Last seen " + minutes / 1440 + " d ago";
    }

    /** The status dot: green, yellow moon, red with a bar, or a grey ring. */
    private void badge(IcecoreSocial.Friend friend, float x, float y, float size, int edge, int alpha) {
        float cx = x + size / 2.0F, cy = y + size / 2.0F, r = size / 2.0F;
        IcecoreMenuTheme.circle(layout.x(cx), layout.y(cy), layout.s(r), alpha(edge, alpha));
        float inner = r - 3.0F;
        if (!friend.online) {
            IcecoreMenuTheme.circle(layout.x(cx), layout.y(cy), layout.s(inner), alpha(OFFLINE, alpha));
            IcecoreMenuTheme.circle(layout.x(cx), layout.y(cy), layout.s(inner * 0.47F), alpha(edge, alpha));
        } else if ("dnd".equals(friend.status)) {
            IcecoreMenuTheme.circle(layout.x(cx), layout.y(cy), layout.s(inner), alpha(DND, alpha));
            layout.rect(cx - inner * 0.55F, cy - 1.0F, inner * 1.1F, 2.0F, 1.0F, alpha(0xFFFFFFFF, alpha));
        } else if ("away".equals(friend.status)) {
            IcecoreMenuTheme.circle(layout.x(cx), layout.y(cy), layout.s(inner), alpha(AWAY, alpha));
            IcecoreMenuTheme.circle(layout.x(cx - inner * 0.44F), layout.y(cy - inner * 0.4F), layout.s(inner * 0.68F), alpha(edge, alpha));
        } else IcecoreMenuTheme.circle(layout.x(cx), layout.y(cy), layout.s(inner), alpha(ONLINE, alpha));
    }

    // ---- The chat window --------------------------------------------------------------------------------------------

    private void openChat(IcecoreSocial.Friend friend) {
        if (chat == null || !chat.uuid.equals(friend.uuid)) {
            if (IcecoreSocial.recording) IcecoreSocial.stopVoice(true);
            chat = friend;
            seededFor = "";
            chatScroll = chatSmooth = 0.0F;
            draft = "";
            picker = NO_PICKER;
            IcecoreSocial.openChat(friend.uuid);
        }
        long now = System.currentTimeMillis();
        chatAt = now;
        if (dmFriend == null || dmOut.target() > 0.0F) {
            // .dm-window: opacity .2s, transform .28s cubic-bezier(.2,.9,.3,1.15) from translateY(16px) scale(.97).
            dmIn.jump(0.0F);
            dmIn.go(1.0F, now, 280, 0.2F, 0.9F, 0.3F, 1.15F);
            dmFade.jump(dmFriend == null ? 0.0F : 1.0F);
            dmFade.go(1.0F, now, 200, 0.0F, 0.0F, 1.0F, 1.0F);
            dmOut.jump(0.0F);
        }
        dmFriend = chat;
        // The launcher closes the friends panel when a chat opens.
        if (open) {
            setOpen(false);
            IcecoreSocial.sound("panel", false);
        }
        focus = CHAT;
    }

    private void setOpen(boolean value) {
        if (open == value) return;
        open = value;
        long now = System.currentTimeMillis();
        panelMove.go(open ? 1.0F : 0.0F, now, 300, 0.2F, 0.8F, 0.2F, 1.0F);
        tabMove.go(open ? 1.0F : 0.0F, now, 280, 0.2F, 0.8F, 0.2F, 1.0F);
        if (open) {
            panelFade.go(1.0F, now, 200, 0.0F, 0.0F, 1.0F, 1.0F);
            friendsAt = 0L;
        } else {
            panelFade.jump(panelFade.value(now));
            if (focus == SEARCH || focus == ADD) focus = NONE;
        }
        System.out.println("[ICECORE] Friends panel " + (open ? "opened" : "closed"));
    }

    private void closeChat() {
        if (IcecoreSocial.recording) IcecoreSocial.stopVoice(true);
        if (chat != null) {
            // Slides down out of the corner instead of fading.
            dmOut.jump(0.0F);
            dmOut.go(1.0F, System.currentTimeMillis(), 300, 0.2F, 0.8F, 0.2F, 1.0F);
        }
        chat = null;
        picker = NO_PICKER;
        if (focus == CHAT || focus == GIF_SEARCH) focus = NONE;
    }

    private void closePicker() {
        picker = NO_PICKER;
        if (focus == GIF_SEARCH) focus = CHAT;
    }

    /** The friend as the list has them now (their status changes while the chat is open). */
    private IcecoreSocial.Friend current() {
        for (IcecoreSocial.Friend friend : IcecoreSocial.friends) {
            if (!friend.uuid.equals(dmFriend.uuid)) continue;
            if (chat != null) chat = friend;
            return dmFriend = friend;
        }
        return dmFriend;
    }

    private float dmHeight() {
        return Math.min(560.0F, H - 120.0F);
    }

    private boolean overChat(float x, float y) {
        float h = dmHeight();
        return x >= W - 22.0F - DM_W && x <= W - 22.0F && y >= H - 22.0F - h && y <= H - 22.0F;
    }

    private void drawChat(long now) {
        final IcecoreSocial.Friend friend = current();
        float in = dmIn.value(now), out = dmOut.value(now);
        int alpha = (int) (255 * clamp(dmFade.value(now), 0.0F, 1.0F));
        float h = dmHeight();
        float x = W - 22.0F - DM_W, y = H - 22.0F - h + 16.0F * (1.0F - in) + (h + 60.0F) * out;
        float grow = 0.97F + 0.03F * in;
        IcecoreMenuTheme.push();
        if (grow != 1.0F) {
            // transform-origin: bottom right.
            float ox = layout.x(x + DM_W), oy = layout.y(y + h);
            IcecoreMenuTheme.translate(ox, oy);
            IcecoreMenuTheme.scale(grow, grow);
            IcecoreMenuTheme.translate(-ox, -oy);
        }
        try {
            drawChatAt(friend, x, y, h, alpha, now);
        } finally {
            IcecoreMenuTheme.pop();
        }
    }

    private void drawChatAt(final IcecoreSocial.Friend friend, float x, float y, float h, int alpha, long now) {
        for (int ring = 1; ring <= 5; ring++) layout.rect(x - ring * 3.0F, y + 6.0F - ring * 2.0F + ring * 2.0F, DM_W + ring * 6.0F, h + ring * 4.0F, 18.0F + ring * 3.0F, alpha(0x14000000, alpha));
        IcecoreMenuTheme.gradientRect(layout.x(x), layout.y(y), layout.x(x + DM_W), layout.y(y + h), layout.s(18.0F), alpha(tone(0.08F, 0.10F, 0xFF), alpha), alpha(tone(0.02F, 0.06F, 0xFF), alpha), true);
        IcecoreMenuTheme.outline(layout.x(x), layout.y(y), layout.x(x + DM_W), layout.y(y + h), layout.s(18.0F), layout.s(1.0F), alpha(0x1CFFFFFF, alpha), alpha(0x1CFFFFFF, alpha));
        layout.rect(x + 8.0F, y + 1.0F, DM_W - 16.0F, 1.0F, 0.5F, alpha(0x14FFFFFF, alpha));
        drawing.add(new Hit(x, y, DM_W, h, BLOCK));
        float inX = x + 12.0F, inY = y + 12.0F, inW = DM_W - 24.0F, inBottom = y + h - 12.0F;

        // Head: face, name, "Direct messages", close.
        face(friend.uuid, friend.name, inX + 4.0F, inY + 2.0F, 38.0F, 10.0F, alpha);
        badge(friend, inX + 4.0F + 38.0F - 10.0F, inY + 2.0F + 38.0F - 10.0F, 13.0F, tone(0.05F, 0.08F, 0xFF), alpha);
        float whoX = inX + 4.0F + 38.0F + 11.0F;
        layout.text(layout.trim(friend.name, inW - 140.0F, 14.0F, IcecoreMenuTheme.FONT_SEMIBOLD), whoX, inY + 2.0F + 12.0F, 14.0F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(0xFFFFFFFF, alpha));
        String sub = friend.online && (!friend.playing.isEmpty() || !friend.hosting.isEmpty()) ? describe(friend) : "Direct messages";
        layout.text(layout.trim(sub, inW - 140.0F, 11.0F, IcecoreMenuTheme.FONT_MEDIUM), whoX, inY + 2.0F + 29.0F, 11.0F, IcecoreMenuTheme.FONT_MEDIUM,
            alpha(sub.equals("Direct messages") ? MUTED_TEXT : PLAYING, alpha));
        // Invite while the player hosts a world.
        if (IcecoreSocial.hosting && friend.online && friend.hosting.isEmpty()) {
            float iw = layout.textWidth("Invite", 11.5F, IcecoreMenuTheme.FONT_SEMIBOLD) + 22.0F, ix = inX + inW - 32.0F - iw - 6.0F, iy = inY + 7.0F;
            boolean hover = over(ix, iy, iw, 28.0F);
            IcecoreMenuTheme.gradientRect(layout.x(ix), layout.y(iy), layout.x(ix + iw), layout.y(iy + 28.0F), layout.s(14.0F),
                alpha(mix(0xFF6EE39A, 0xFFFFFFFF, hover ? 0.1F : 0.0F), alpha), alpha(ONLINE, alpha), false);
            layout.centeredText("Invite", ix + iw / 2.0F, iy + 14.0F, 11.5F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(0xFF04130A, alpha));
            drawing.add(new Hit(ix, iy, iw, 28.0F, () -> IcecoreSocial.invite(friend)));
        }
        float cx = inX + inW - 24.0F, cy = inY;
        boolean overClose = over(cx, cy, 24.0F, 24.0F);
        if (overClose) layout.rect(cx, cy, 24.0F, 24.0F, 8.0F, alpha(0x14FFFFFF, alpha));
        glyph(Glyph.CLOSE, cx + 12.0F, cy + 12.0F, 14.0F, alpha(overClose ? 0xFFFFFFFF : 0xFF9AA7B6, alpha));
        drawing.add(new Hit(cx, cy, 24.0F, 24.0F, this::closeChat));
        float headBottom = inY + 2.0F + 38.0F + 12.0F;
        layout.rect(inX, headBottom - 1.0F, inW, 1.0F, 0.0F, alpha(0x10FFFFFF, alpha));

        float composerTop = inBottom - 48.0F;
        drawMessages(friend, inX, headBottom + 10.0F, inW, composerTop - 10.0F, alpha, now);
        drawComposer(friend, inX, composerTop, inW, alpha, now);
        String note = IcecoreSocial.note;
        if (!note.isEmpty() && now - IcecoreSocial.noteAt < 5000L) {
            float fade = Math.min(1.0F, (5000L - (now - IcecoreSocial.noteAt)) / 400.0F);
            float nw = Math.min(inW - 20.0F, layout.textWidth(note, 11.0F, IcecoreMenuTheme.FONT_MEDIUM) + 22.0F);
            float ny = composerTop - 36.0F;
            layout.rect(inX + (inW - nw) / 2.0F, ny, nw, 26.0F, 13.0F, alpha(0xE6000000, (int) (alpha * fade)));
            layout.centeredText(layout.trim(note, nw - 20.0F, 11.0F, IcecoreMenuTheme.FONT_MEDIUM), inX + inW / 2.0F, ny + 13.0F, 11.0F, IcecoreMenuTheme.FONT_MEDIUM, alpha(0xFFFFFFFF, (int) (alpha * fade)));
        }
        if (picker != NO_PICKER && chat != null) {
            // .gif-picker: opacity .16s, transform .2s cubic-bezier(.2,.9,.3,1.15) from translateY(8px) scale(.97).
            long age = now - pickerAt;
            float rise = bezier(0.2F, 0.9F, 0.3F, 1.15F, clamp(age / 200.0F, 0.0F, 1.0F));
            int pickerAlpha = (int) (alpha * clamp(age / 160.0F, 0.0F, 1.0F));
            float px = inX + inW - DM_W, py = composerTop - 10.0F - 430.0F + 8.0F * (1.0F - rise), grow = 0.97F + 0.03F * rise;
            IcecoreMenuTheme.push();
            float ox = layout.x(inX + inW), oy = layout.y(composerTop - 10.0F);
            IcecoreMenuTheme.translate(ox, oy);
            IcecoreMenuTheme.scale(grow, grow);
            IcecoreMenuTheme.translate(-ox, -oy);
            try {
                if (picker == EMOJI) drawEmojiPicker(px, py, pickerAlpha);
                else drawGifPicker(friend, px, py, pickerAlpha, now);
            } finally {
                IcecoreMenuTheme.pop();
            }
        }
    }

    private static final class Laid {
        final IcecoreSocial.Message message;
        final boolean day, grouped;
        final float height;
        final List<List<String>> lines;
        final float textWidth;

        Laid(IcecoreSocial.Message message, boolean day, boolean grouped, float height, List<List<String>> lines, float textWidth) {
            this.message = message;
            this.day = day;
            this.grouped = grouped;
            this.height = height;
            this.lines = lines;
            this.textWidth = textWidth;
        }
    }

    private void drawMessages(IcecoreSocial.Friend friend, float x, float top, float w, float bottom, int alpha, long now) {
        List<IcecoreSocial.Message> messages = IcecoreSocial.messages;
        if (messages.isEmpty()) {
            float cy = top + 70.0F + 14.0F;
            if (IcecoreSocial.chatLoaded) {
                glyph(Glyph.MESSAGE, x + w / 2.0F, cy, 28.0F, alpha(ICE, alpha * 7 / 10));
                layout.centeredText("Say hi to " + friend.name, x + w / 2.0F, cy + 28.0F, 15.0F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(0xFFE6EEF6, alpha));
                layout.centeredText("Only the two of you see these messages.", x + w / 2.0F, cy + 48.0F, 12.0F, IcecoreMenuTheme.FONT_MEDIUM, alpha(MUTED_TEXT, alpha));
            } else layout.centeredText("Loading…", x + w / 2.0F, cy + 20.0F, 12.0F, IcecoreMenuTheme.FONT_MEDIUM, alpha(MUTED_TEXT, alpha));
            return;
        }
        // New messages come in like the launcher's chat-in: up 8px and in, .32s cubic-bezier(.2,.9,.3,1.15).
        boolean seed = IcecoreSocial.chatLoaded && !seededFor.equals(IcecoreSocial.chatWith);
        if (seed) seededFor = IcecoreSocial.chatWith;
        for (IcecoreSocial.Message message : messages) {
            if (seed) bornAt.put(message.id, 0L);
            else if (!bornAt.containsKey(message.id)) bornAt.put(message.id, seededFor.isEmpty() ? 0L : now);
        }
        float otherMax = (w - 8.0F - 38.0F) * 0.8F, mineMax = (w - 8.0F) * 0.8F;
        List<Laid> laid = new ArrayList<>();
        float total = 0.0F;
        for (int index = 0; index < messages.size(); index++) {
            IcecoreSocial.Message message = messages.get(index), before = index > 0 ? messages.get(index - 1) : null;
            boolean day = before == null || dayOf(before.created) != dayOf(message.created);
            boolean grouped = !day && before.mine == message.mine && message.created - before.created < 5 * 60000L;
            float max = (message.mine ? mineMax : otherMax) - 24.0F;
            List<List<String>> lines = message.text.isEmpty() ? new ArrayList<List<String>>() : lines(message.text, max);
            float textWidth = 0.0F;
            for (List<String> line : lines) textWidth = Math.max(textWidth, lineWidth(line));
            float content = 0.0F;
            if (!lines.isEmpty()) content += lines.size() * BUBBLE_LINE + 14.0F;
            if (!message.gif.isEmpty()) content += (content > 0 ? 4.0F : 0.0F) + gifSize(message.gif)[1];
            if (!message.voice.isEmpty()) content += (content > 0 ? 4.0F : 0.0F) + 36.0F;
            float height = (day ? 18.0F + 10.5F + 6.0F : 0.0F) + (grouped ? 2.0F : 10.0F) + Math.max(content, message.mine ? 0.0F : 28.0F) + 2.0F;
            laid.add(new Laid(message, day, grouped, height, lines, textWidth));
            total += height;
        }
        float view = bottom - top;
        chatScroll = clamp(chatScroll, 0.0F, Math.max(0.0F, total - view + 6.0F));
        chatSmooth += (chatScroll - chatSmooth) * 0.35F;
        if (Math.abs(chatSmooth - chatScroll) < 0.3F) chatSmooth = chatScroll;
        clipPush(x - 4.0F, top, w + 8.0F, view);
        float end = bottom + chatSmooth;
        for (int index = laid.size() - 1; index >= 0; index--) {
            Laid item = laid.get(index);
            float start = end - item.height;
            if (end < top - 60.0F) break;
            if (start < bottom + 10.0F) {
                Long born = bornAt.get(item.message.id);
                float fresh = born == null || born == 0L ? 1.0F : bezier(0.2F, 0.9F, 0.3F, 1.15F, clamp((now - born) / 320.0F, 0.0F, 1.0F));
                paintMessage(friend, item, index + 1 < laid.size() && laid.get(index + 1).grouped, x, start + 8.0F * (1.0F - fresh), w, top, bottom, (int) (alpha * clamp(fresh, 0.0F, 1.0F)), now);
            }
            end = start;
        }
        clipPop();
    }

    private void paintMessage(IcecoreSocial.Friend friend, Laid item, boolean nextGrouped, float x, float y, float w, float top, float bottom, int alpha, long now) {
        final IcecoreSocial.Message message = item.message;
        if (item.day) {
            String label = dayLabel(message.created);
            float lw = layout.textWidth(label, 10.5F, IcecoreMenuTheme.FONT_SEMIBOLD);
            float ly = y + 18.0F + 5.25F;
            layout.rect(x + 8.0F, ly, (w - 16.0F - lw - 24.0F) / 2.0F, 1.0F, 0.0F, alpha(0x12FFFFFF, alpha));
            layout.rect(x + w - 8.0F - (w - 16.0F - lw - 24.0F) / 2.0F, ly, (w - 16.0F - lw - 24.0F) / 2.0F, 1.0F, 0.0F, alpha(0x12FFFFFF, alpha));
            layout.centeredText(label, x + w / 2.0F, ly, 10.5F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(0xFF7D8A99, alpha));
            y += 18.0F + 10.5F + 6.0F;
        }
        y += (item.grouped ? 2.0F : 10.0F) + 1.0F;
        float rowTop = y;
        float side = message.mine ? x + w - 4.0F : x + 4.0F + 30.0F + 8.0F;
        float right = side, contentBottom = y;
        if (!message.mine && !nextGrouped) {
            // The face sits by the last message of a group, at its bottom.
            float content = 0.0F;
            if (!item.lines.isEmpty()) content += item.lines.size() * BUBBLE_LINE + 14.0F;
            if (!message.gif.isEmpty()) content += (content > 0 ? 4.0F : 0.0F) + gifSize(message.gif)[1];
            if (!message.voice.isEmpty()) content += (content > 0 ? 4.0F : 0.0F) + 36.0F;
            face(friend.uuid, friend.name, x + 4.0F + 1.0F, y + Math.max(content, 28.0F) - 28.0F, 28.0F, 14.0F, alpha);
        }
        float leftMost = side;
        if (!item.lines.isEmpty()) {
            float bw = item.textWidth + 24.0F, bh = item.lines.size() * BUBBLE_LINE + 14.0F;
            float bx = message.mine ? side - bw : side;
            leftMost = Math.min(leftMost, bx);
            float topLeft = !message.mine && item.grouped ? 6.0F : 18.0F, topRight = message.mine && item.grouped ? 6.0F : 18.0F;
            if (message.mine) {
                IcecoreMenuTheme.push();
                Graphics2D graphics = IcecoreMenuTheme.graphics();
                Shape before = graphics == null ? null : graphics.getClip();
                if (graphics != null) graphics.clip(corners(bx, y, bw, bh, topLeft, topRight));
                IcecoreMenuTheme.gradientRect(layout.x(bx), layout.y(y), layout.x(bx + bw), layout.y(y + bh), 0.0F, alpha(ICE_LIGHT, alpha), alpha(ICE_DEEP, alpha), false);
                if (graphics != null) graphics.setClip(before);
                IcecoreMenuTheme.pop();
            } else IcecoreMenuTheme.roundedRect(layout.x(bx), layout.y(y), layout.x(bx + bw), layout.y(y + bh), layout.s(topLeft), layout.s(topRight), layout.s(18.0F), layout.s(18.0F), alpha(tone(0.15F, 0.10F, 0xFF), alpha));
            for (int row = 0; row < item.lines.size(); row++) drawLine(item.lines.get(row), bx + 12.0F, y + 7.0F + BUBBLE_LINE * row + BUBBLE_LINE / 2.0F, message.mine ? INK : 0xFFEEF3F8, alpha);
            y += bh + 4.0F;
        }
        if (!message.gif.isEmpty()) {
            float[] size = gifSize(message.gif);
            float gx = message.mine ? side - size[0] : side;
            leftMost = Math.min(leftMost, gx);
            picture(IcecoreSocial.smallOf(message.gif), gx, y, size[0], size[1], 14.0F, alpha, now);
            y += size[1] + 4.0F;
        }
        if (!message.voice.isEmpty()) {
            float vw = 190.0F, vx = message.mine ? side - vw : side;
            leftMost = Math.min(leftMost, vx);
            voice(message, vx, y, vw, top, bottom, alpha, now);
            y += 36.0F + 4.0F;
        }
        contentBottom = y - 4.0F;
        // My messages can be taken back: a red bin beside them, click twice.
        final String key = "unsend" + message.id;
        boolean hover = over(Math.min(leftMost - 40.0F, side - 40.0F), rowTop, right - Math.min(leftMost - 40.0F, side - 40.0F), contentBottom - rowTop) && mouseY >= top && mouseY <= bottom;
        if (message.mine && message.id > 0 && (hover || armed.equals(key))) {
            boolean sure = armed.equals(key);
            float bx = leftMost - 6.0F - 30.0F, by = (rowTop + contentBottom) / 2.0F - 15.0F;
            boolean overBin = over(bx, by, 30.0F, 30.0F);
            for (int ring = 1; ring <= 2; ring++) IcecoreMenuTheme.circle(layout.x(bx + 15.0F), layout.y(by + 17.0F), layout.s(15.0F + ring * 2.0F), alpha(0x18000000, alpha));
            IcecoreMenuTheme.circle(layout.x(bx + 15.0F), layout.y(by + 15.0F), layout.s(15.0F), alpha(sure || overBin ? 0xFFE5484D : 0xFF2A171B, alpha));
            glyph(Glyph.TRASH, bx + 15.0F, by + 15.0F, 14.0F, alpha(sure || overBin ? 0xFFFFFFFF : 0xFFFF8F8F, alpha));
            if (by > top && by + 30.0F < bottom) drawing.add(new Hit(bx, by, 30.0F, 30.0F, () -> {
                if (armed.equals(key)) {
                    armed = "";
                    IcecoreSocial.unsend(message.id);
                } else {
                    armed = key;
                    armedAt = System.currentTimeMillis();
                }
            }));
        }
    }

    private void voice(IcecoreSocial.Message message, float x, float y, float w, float top, float bottom, int alpha, long now) {
        final String url = message.voice;
        final int seconds = message.seconds;
        boolean playing = url.equals(IcecoreSocial.playingVoice) && now - IcecoreSocial.playingSince < seconds * 1000L + 400L;
        boolean hover = over(x, y, w, 36.0F);
        if (message.mine) IcecoreMenuTheme.gradientRect(layout.x(x), layout.y(y), layout.x(x + w), layout.y(y + 36.0F), layout.s(18.0F), alpha(ICE_LIGHT, alpha), alpha(ICE_DEEP, alpha), false);
        else layout.rect(x, y, w, 36.0F, 18.0F, alpha(hover ? tone(0.19F, 0.11F, 0xFF) : tone(0.15F, 0.10F, 0xFF), alpha));
        int ink = message.mine ? INK : 0xFFEEF3F8;
        IcecoreMenuTheme.circle(layout.x(x + 18.0F), layout.y(y + 18.0F), layout.s(13.0F), alpha(message.mine ? 0x2A000000 : 0x1FFFFFFF, alpha));
        if (playing) {
            layout.rect(x + 13.5F, y + 12.5F, 3.2F, 11.0F, 1.0F, alpha(ink, alpha));
            layout.rect(x + 19.3F, y + 12.5F, 3.2F, 11.0F, 1.0F, alpha(ink, alpha));
        } else glyph(Glyph.PLAY, x + 19.0F, y + 18.0F, 12.0F, alpha(ink, alpha));
        float progress = playing ? Math.min(1.0F, (now - IcecoreSocial.playingSince) / (seconds * 1000.0F)) : 0.0F;
        int bars = 22;
        for (int bar = 0; bar < bars; bar++) {
            float tall = 4.0F + (float) Math.abs(Math.sin(bar * 1.7 + url.hashCode() % 7)) * 12.0F;
            boolean done = bar / (float) bars < progress;
            layout.rect(x + 38.0F + bar * 5.0F, y + 18.0F - tall / 2.0F, 2.6F, tall, 1.3F, alpha(done ? ink : ink & 0x00FFFFFF | 0x80000000, alpha));
        }
        layout.text(seconds / 60 + ":" + (seconds % 60 < 10 ? "0" : "") + seconds % 60, x + w - 34.0F, y + 18.0F, 11.0F, IcecoreMenuTheme.FONT_MEDIUM, alpha(ink, alpha));
        if (y > top && y + 36.0F < bottom) drawing.add(new Hit(x, y, w, 36.0F, () -> IcecoreSocial.playVoice(url, seconds)));
    }

    private float[] gifSize(String url) {
        IcecoreSocial.Animation picture = IcecoreSocial.picture(IcecoreSocial.smallOf(url));
        float width = 220.0F;
        if (picture == null) return new float[] {width, 150.0F};
        float height = width * picture.height / Math.max(1, picture.width);
        if (height > 260.0F) {
            width *= 260.0F / height;
            height = 260.0F;
        }
        return new float[] {width, height};
    }

    private void drawComposer(final IcecoreSocial.Friend friend, float x, float y, float w, int alpha, long now) {
        boolean focused = focus == CHAT;
        layout.rect(x, y, w, 48.0F, 14.0F, alpha(tone(0.02F, 0.06F, 0xCC), alpha));
        if (focused) IcecoreMenuTheme.outline(layout.x(x - 3.0F), layout.y(y - 3.0F), layout.x(x + w + 3.0F), layout.y(y + 51.0F), layout.s(17.0F), layout.s(3.0F), alpha(see(ICE_DEEP, 0x24), alpha), alpha(see(ICE_DEEP, 0x24), alpha));
        border(x, y, w, 48.0F, 14.0F, focused ? see(ICE_DEEP, 0x8C) : 0x1AFFFFFF, alpha);
        float cy = y + 24.0F;
        float sendW = 38.0F, gifW = layout.textWidth("GIF", 11.0F, IcecoreMenuTheme.FONT_SEMIBOLD) + 18.0F;
        float sendX = x + w - 6.0F - sendW, gifX = sendX - 4.0F - gifW, emojiX = gifX - 4.0F - 36.0F, micX = emojiX - 4.0F - 36.0F;
        float inputX = x + 7.0F, inputW = micX - 4.0F - inputX;
        if (IcecoreSocial.recording) {
            long seconds = (now - IcecoreSocial.recordingSince) / 1000L;
            float pulse = 0.5F + 0.5F * (float) Math.sin(now / 160.0);
            IcecoreMenuTheme.circle(layout.x(inputX + 12.0F), layout.y(cy), layout.s(5.0F), alpha(0xFFE5484D, (int) (alpha * (0.5F + pulse * 0.5F))));
            layout.text(layout.trim("Recording " + seconds / 60 + ":" + (seconds % 60 < 10 ? "0" : "") + seconds % 60 + " · click the mic to send", inputW - 50.0F, 13.0F, IcecoreMenuTheme.FONT_MEDIUM),
                inputX + 24.0F, cy, 13.0F, IcecoreMenuTheme.FONT_MEDIUM, alpha(0xFFEEF3F8, alpha));
            float cancelX = inputX + inputW - 26.0F;
            boolean hover = over(cancelX, cy - 13.0F, 26.0F, 26.0F);
            glyph(Glyph.CLOSE, cancelX + 13.0F, cy, 14.0F, alpha(hover ? 0xFFFFFFFF : MUTED_TEXT, alpha));
            drawing.add(new Hit(cancelX, cy - 13.0F, 26.0F, 26.0F, () -> IcecoreSocial.stopVoice(true)));
        } else {
            if (draft.isEmpty() && !focused) layout.text(layout.trim("Message " + friend.name, inputW - 10.0F, 13.5F, IcecoreMenuTheme.FONT_REGULAR), inputX + 6.0F, cy, 13.5F, IcecoreMenuTheme.FONT_REGULAR, alpha(0xFF6E7F8F, alpha));
            else {
                List<String> pieces = IcecoreSocial.pieces(draft);
                // The end of a long message stays in view while typing.
                while (!pieces.isEmpty() && lineWidth(pieces) > inputW - 14.0F) {
                    String head = pieces.get(0);
                    if (head.startsWith("\u0000") || head.length() <= 1) pieces.remove(0);
                    else pieces.set(0, head.substring(1));
                }
                if (focused && selected && selectedField == CHAT) layout.rect(inputX + 5.0F, cy - 9.5F, lineWidth(pieces) + 2.0F, 19.0F, 2.0F, alpha(see(ICE_DEEP, 0x66), alpha));
                float end = drawLine(pieces, inputX + 6.0F, cy, 0xFFEDF6FF, alpha);
                if (focused && now % 1000L < 520L) layout.rect(end + 1.0F, cy - 8.0F, 1.0F, 16.0F, 0.0F, alpha(0xFFEDF6FF, alpha));
            }
            drawing.add(new Hit(inputX, y, inputW, 48.0F, () -> {
                focus = CHAT;
                if (picker == GIFS) picker = NO_PICKER;
            }));
        }
        // Microphone, emoji, GIF: plain until hovered; send: the accent.
        toolButton(micX, cy - 18.0F, 36.0F, IcecoreSocial.recording, alpha, Glyph.MIC, null, () -> {
            if (IcecoreSocial.recording) IcecoreSocial.stopVoice(false);
            else IcecoreSocial.startVoice(friend.uuid);
        });
        toolButton(emojiX, cy - 18.0F, 36.0F, picker == EMOJI, alpha, Glyph.SMILE, null, () -> {
            picker = picker == EMOJI ? NO_PICKER : EMOJI;
            pickerAt = System.currentTimeMillis();
            pickerScroll = 0.0F;
            if (focus == GIF_SEARCH) focus = CHAT;
            IcecoreSocial.loadEmojiList();
        });
        toolButton(gifX, cy - 18.0F, gifW, picker == GIFS, alpha, null, "GIF", () -> {
            if (picker == GIFS) {
                closePicker();
                return;
            }
            picker = GIFS;
            pickerAt = System.currentTimeMillis();
            pickerScroll = 0.0F;
            focus = GIF_SEARCH;
            IcecoreSocial.searchGifs(gifQuery);
        });
        boolean overSend = over(sendX, cy - 18.0F, sendW, 36.0F);
        IcecoreMenuTheme.gradientRect(layout.x(sendX), layout.y(cy - 18.0F - (overSend ? 1.0F : 0.0F)), layout.x(sendX + sendW), layout.y(cy + 18.0F - (overSend ? 1.0F : 0.0F)), layout.s(10.0F),
            alpha(mix(ICE_LIGHT, 0xFFFFFFFF, overSend ? 0.08F : 0.0F), alpha), alpha(mix(ICE_DEEP, 0xFFFFFFFF, overSend ? 0.08F : 0.0F), alpha), false);
        glyph(Glyph.SEND_RIGHT, sendX + sendW / 2.0F, cy - (overSend ? 1.0F : 0.0F), 17.0F, alpha(INK, alpha));
        drawing.add(new Hit(sendX, cy - 18.0F, sendW, 36.0F, this::sendTyped));
    }

    private void toolButton(float x, float y, float w, boolean on, int alpha, Glyph glyph, String label, Runnable action) {
        boolean hover = over(x, y, w, 36.0F);
        if (hover || on) layout.rect(x, y, w, 36.0F, 10.0F, alpha(on && glyph == Glyph.MIC ? 0xFFE5484D : 0x12FFFFFF, alpha));
        int ink = alpha(hover || on ? 0xFFFFFFFF : 0xFFA9B6C4, alpha);
        if (glyph == Glyph.MIC && on) layout.rect(x + w / 2.0F - 5.0F, y + 13.0F, 10.0F, 10.0F, 2.0F, ink);
        else if (glyph != null) glyph(glyph, x + w / 2.0F, y + 18.0F, 18.0F, ink);
        else layout.centeredText(label, x + w / 2.0F, y + 18.0F, 11.0F, IcecoreMenuTheme.FONT_SEMIBOLD, ink);
        drawing.add(new Hit(x, y, w, 36.0F, action));
    }

    private void sendTyped() {
        if (chat == null) return;
        String text = draft.trim();
        if (text.isEmpty()) return;
        IcecoreSocial.send(chat.uuid, text, null);
        draft = "";
        chatScroll = 0.0F;
    }

    // ---- Pickers ----------------------------------------------------------------------------------------------------

    private float pickerX, pickerY;

    private boolean overPicker(float x, float y) {
        return x >= pickerX && x <= pickerX + DM_W && y >= pickerY && y <= pickerY + 430.0F;
    }

    private void pickerFrame(float x, float y, int alpha) {
        pickerX = x;
        pickerY = y;
        for (int ring = 1; ring <= 4; ring++) layout.rect(x - ring * 3.0F, y + 6.0F - ring, DM_W + ring * 6.0F, 430.0F + ring * 4.0F, 16.0F + ring * 3.0F, alpha(0x12000000, alpha));
        IcecoreMenuTheme.gradientRect(layout.x(x), layout.y(y), layout.x(x + DM_W), layout.y(y + 430.0F), layout.s(16.0F), alpha(tone(0.07F, 0.09F, 0xFF), alpha), alpha(tone(0.02F, 0.06F, 0xFF), alpha), true);
        IcecoreMenuTheme.outline(layout.x(x), layout.y(y), layout.x(x + DM_W), layout.y(y + 430.0F), layout.s(16.0F), layout.s(1.0F), alpha(0x1CFFFFFF, alpha), alpha(0x1CFFFFFF, alpha));
        drawing.add(new Hit(x, y, DM_W, 430.0F, BLOCK));
        drawing.add(new Hit(x, y, DM_W, 430.0F, () -> { }));
    }

    private void drawEmojiPicker(float x, float y, int alpha) {
        pickerFrame(x, y, alpha);
        List<IcecoreSocial.Category> categories = IcecoreSocial.categories;
        if (categories.isEmpty()) {
            layout.centeredText("Loading emoji…", x + DM_W / 2.0F, y + 215.0F, 12.0F, IcecoreMenuTheme.FONT_MEDIUM, alpha(MUTED_TEXT, alpha));
            return;
        }
        emojiCategory = Math.max(0, Math.min(categories.size() - 1, emojiCategory));
        // A tab for each category, shown by its first emoji.
        float tabsX = x + 10.0F, tabsW = DM_W - 20.0F, tabY = y + 10.0F;
        float tab = (tabsW - 2.0F * (categories.size() - 1)) / categories.size();
        for (int index = 0; index < categories.size(); index++) {
            final int chosen = index;
            float tx = tabsX + index * (tab + 2.0F);
            boolean on = index == emojiCategory, hover = over(tx, tabY, tab, 30.0F);
            if (on) layout.rect(tx, tabY, tab, 30.0F, 8.0F, alpha(see(ICE_DEEP, 0x29), alpha));
            else if (hover) layout.rect(tx, tabY, tab, 30.0F, 8.0F, alpha(0x10FFFFFF, alpha));
            List<String> list = categories.get(index).emoji;
            if (!list.isEmpty()) emojiImage(list.get(0), tx + tab / 2.0F - 9.0F, tabY + 6.0F, 18.0F, on || hover ? alpha : alpha * 7 / 10);
            drawing.add(new Hit(tx, tabY, tab, 30.0F, () -> {
                emojiCategory = chosen;
                pickerScroll = 0.0F;
            }));
        }
        layout.rect(x + 10.0F, tabY + 36.0F, DM_W - 20.0F, 1.0F, 0.0F, alpha(0x10FFFFFF, alpha));
        IcecoreSocial.Category category = categories.get(emojiCategory);
        float gridTop = tabY + 37.0F + 6.0F;
        layout.text(category.label.toUpperCase(), x + 14.0F, gridTop + 6.0F, 9.5F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(MUTED_TEXT, alpha));
        gridTop += 16.0F;
        float cell = (DM_W - 20.0F - 2.0F * 7) / 8.0F;
        int rows = (category.emoji.size() + 7) / 8;
        float viewBottom = y + 430.0F - 10.0F;
        pickerMax = Math.max(0.0F, rows * (cell + 2.0F) - (viewBottom - gridTop));
        pickerScroll = clamp(pickerScroll, 0.0F, pickerMax);
        clipPush(x + 1.0F, gridTop, DM_W - 2.0F, viewBottom - gridTop);
        for (int index = 0; index < category.emoji.size(); index++) {
            final String emoji = category.emoji.get(index);
            float ex = x + 10.0F + index % 8 * (cell + 2.0F), ey = gridTop + index / 8 * (cell + 2.0F) - pickerScroll;
            if (ey + cell < gridTop || ey > viewBottom) continue;
            boolean hover = over(ex, ey, cell, cell) && mouseY >= gridTop && mouseY <= viewBottom;
            if (hover) layout.rect(ex, ey, cell, cell, 9.0F, alpha(0x14FFFFFF, alpha));
            float size = hover ? 29.0F : 26.0F;
            emojiImage(emoji, ex + (cell - size) / 2.0F, ey + (cell - size) / 2.0F, size, alpha);
            if (ey >= gridTop - cell / 2.0F && ey + cell <= viewBottom + cell / 2.0F) drawing.add(new Hit(ex, Math.max(ey, gridTop), cell, Math.min(ey + cell, viewBottom) - Math.max(ey, gridTop), () -> {
                if (draft.length() + emoji.length() <= 500) draft += emoji;
                focus = CHAT;
            }));
        }
        clipPop();
    }

    private void drawGifPicker(final IcecoreSocial.Friend friend, float x, float y, int alpha, long now) {
        pickerFrame(x, y, alpha);
        boolean active = focus == GIF_SEARCH;
        float sx = x + 10.0F, sy = y + 10.0F, sw = DM_W - 20.0F;
        layout.rect(sx, sy, sw, 38.0F, 11.0F, alpha(0x40000000, alpha));
        border(sx, sy, sw, 38.0F, 11.0F, active ? see(ICE_DEEP, 0x8C) : 0x1AFFFFFF, alpha);
        glyph(Glyph.SEARCH, sx + 11.0F + 8.0F, sy + 19.0F, 16.0F, alpha(0xFF8C9AAA, alpha));
        fieldText(gifQuery, "Search GIFs", sx + 35.0F, sy + 19.0F, sw - 47.0F, 13.0F, active, alpha, now);
        drawing.add(new Hit(sx, sy, sw, 38.0F, () -> focus = GIF_SEARCH));
        float gridTop = sy + 38.0F + 10.0F, viewBottom = y + 430.0F - 10.0F;
        List<IcecoreSocial.Gif> gifs = IcecoreSocial.gifs;
        if (gifs.isEmpty()) {
            layout.centeredText(IcecoreSocial.gifsLoading ? "Loading GIFs…" : "No GIFs found.", x + DM_W / 2.0F, (gridTop + viewBottom) / 2.0F, 12.0F, IcecoreMenuTheme.FONT_MEDIUM, alpha(MUTED_TEXT, alpha));
            return;
        }
        // Two columns, each GIF as tall as its picture: always into the shorter column.
        float gap = 6.0F, column = (DM_W - 20.0F - gap) / 2.0F;
        float[] heights = {0.0F, 0.0F};
        clipPush(x + 1.0F, gridTop, DM_W - 2.0F, viewBottom - gridTop);
        for (final IcecoreSocial.Gif gif : gifs) {
            IcecoreSocial.Animation picture = IcecoreSocial.picture(gif.url);
            float tall = picture == null ? column * 0.75F : Math.max(40.0F, Math.min(column * 1.6F, column * picture.height / Math.max(1, picture.width)));
            int side = heights[0] <= heights[1] ? 0 : 1;
            float gx = x + 10.0F + side * (column + gap), gy = gridTop + heights[side] - pickerScroll;
            heights[side] += tall + gap;
            if (gy + tall < gridTop || gy > viewBottom) continue;
            boolean hover = over(gx, gy, column, tall) && mouseY >= gridTop && mouseY <= viewBottom;
            picture(gif.url, gx, gy, column, tall, 10.0F, alpha, now);
            if (hover) border(gx - 2.0F, gy - 2.0F, column + 4.0F, tall + 4.0F, 12.0F, ICE_DEEP, alpha);
            if (gy < viewBottom && gy + tall > gridTop) drawing.add(new Hit(gx, Math.max(gy, gridTop), column, Math.min(gy + tall, viewBottom) - Math.max(gy, gridTop), () -> {
                IcecoreSocial.send(friend.uuid, draft.trim(), gif.id);
                draft = "";
                closePicker();
                focus = CHAT;
                chatScroll = 0.0F;
            }));
        }
        clipPop();
        pickerMax = Math.max(0.0F, Math.max(heights[0], heights[1]) - (viewBottom - gridTop));
        pickerScroll = clamp(pickerScroll, 0.0F, pickerMax);
    }

    // ---- Pictures, text, icons --------------------------------------------------------------------------------------

    private void face(String uuid, String name, float x, float y, float size, float radius, int alpha) {
        int texture = IcecoreSocial.face(uuid);
        if (texture != 0) image(texture, x, y, size, size, radius, alpha);
        else {
            layout.rect(x, y, size, size, radius, alpha(see(ICE_DEEP, 0x40), alpha));
            layout.centeredText(name.isEmpty() ? "?" : name.substring(0, 1).toUpperCase(), x + size / 2.0F, y + size / 2.0F, size * 0.42F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(ICE, alpha));
        }
    }

    private void picture(String url, float x, float y, float w, float h, float radius, int alpha, long now) {
        IcecoreSocial.Animation picture = IcecoreSocial.picture(url);
        if (picture == null) {
            float shine = (now % 1200L) / 1200.0F;
            layout.rect(x, y, w, h, radius, alpha(mix(0x08FFFFFF, 0x14FFFFFF, (float) Math.abs(Math.sin(shine * Math.PI))), alpha));
            return;
        }
        image(picture.frame(now), x, y, w, h, radius, alpha);
    }

    /** A picture with rounded corners. */
    private void image(int texture, float x, float y, float w, float h, float radius, int alpha) {
        Graphics2D graphics = IcecoreMenuTheme.graphics();
        if (graphics == null) return;
        Shape before = graphics.getClip();
        graphics.clip(new RoundRectangle2D.Float(layout.x(x), layout.y(y), layout.s(w), layout.s(h), layout.s(radius * 2.0F), layout.s(radius * 2.0F)));
        IcecoreMenuTheme.drawImage(texture, layout.x(x), layout.y(y), layout.x(x + w), layout.y(y + h), alpha);
        graphics.setClip(before);
    }

    private Shape corners(float x, float y, float w, float h, float topLeft, float topRight) {
        java.awt.geom.Path2D.Float path = new java.awt.geom.Path2D.Float();
        float l = layout.x(x), t = layout.y(y), r = layout.x(x + w), b = layout.y(y + h);
        float tl = layout.s(topLeft), tr = layout.s(topRight), br = layout.s(18.0F), bl = layout.s(18.0F);
        float half = (b - t) / 2.0F;
        tl = Math.min(tl, half);
        tr = Math.min(tr, half);
        br = Math.min(br, half);
        bl = Math.min(bl, half);
        float k = 1.0F - 0.5523F;
        path.moveTo(l + tl, t);
        path.lineTo(r - tr, t);
        path.curveTo(r - tr * k, t, r, t + tr * k, r, t + tr);
        path.lineTo(r, b - br);
        path.curveTo(r, b - br * k, r - br * k, b, r - br, b);
        path.lineTo(l + bl, b);
        path.curveTo(l + bl * k, b, l, b - bl * k, l, b - bl);
        path.lineTo(l, t + tl);
        path.curveTo(l, t + tl * k, l + tl * k, t, l + tl, t);
        path.closePath();
        return path;
    }

    private final List<Shape> clips = new ArrayList<>();

    private void clipPush(float x, float y, float w, float h) {
        Graphics2D graphics = IcecoreMenuTheme.graphics();
        if (graphics == null) return;
        clips.add(graphics.getClip());
        graphics.clip(new java.awt.geom.Rectangle2D.Float(layout.x(x), layout.y(y), layout.s(w), layout.s(h)));
    }

    private void clipPop() {
        Graphics2D graphics = IcecoreMenuTheme.graphics();
        if (graphics == null || clips.isEmpty()) return;
        graphics.setClip(clips.remove(clips.size() - 1));
    }

    private void border(float x, float y, float w, float h, float radius, int colour, int alpha) {
        IcecoreMenuTheme.outline(layout.x(x), layout.y(y), layout.x(x + w), layout.y(y + h), layout.s(radius), layout.s(1.0F), alpha(colour, alpha), alpha(colour, alpha));
    }

    /** A text field's words (or its placeholder), with the caret while it has the keyboard. */
    private void fieldText(String value, String placeholder, float x, float centerY, float width, float size, boolean active, int alpha, long now) {
        if (value.isEmpty()) {
            layout.text(placeholder, x, centerY, size, IcecoreMenuTheme.FONT_MEDIUM, alpha(0xFF6E7F8F, alpha));
            if (active && now % 1000L < 520L) layout.rect(x, centerY - size * 0.62F, 1.0F, size * 1.24F, 0.0F, alpha(INK_TEXT, alpha));
            return;
        }
        String shown = value;
        while (shown.length() > 1 && layout.textWidth(shown, size, IcecoreMenuTheme.FONT_MEDIUM) > width) shown = shown.substring(1);
        if (active && selected && selectedField == focus) layout.rect(x - 1.0F, centerY - size * 0.7F, layout.textWidth(shown, size, IcecoreMenuTheme.FONT_MEDIUM) + 2.0F, size * 1.4F, 2.0F, alpha(see(ICE_DEEP, 0x66), alpha));
        layout.text(shown, x, centerY, size, IcecoreMenuTheme.FONT_MEDIUM, alpha(INK_TEXT, alpha));
        if (active && now % 1000L < 520L) layout.rect(x + layout.textWidth(shown, size, IcecoreMenuTheme.FONT_MEDIUM) + 1.0F, centerY - size * 0.62F, 1.0F, size * 1.24F, 0.0F, alpha(INK_TEXT, alpha));
    }

    private void emojiImage(String emoji, float x, float y, float size, int alpha) {
        int texture = IcecoreSocial.emoji(emoji);
        if (texture != 0) IcecoreMenuTheme.drawImage(texture, layout.x(x), layout.y(y), layout.x(x + size), layout.y(y + size), alpha);
        else layout.rect(x + size * 0.2F, y + size * 0.2F, size * 0.6F, size * 0.6F, size * 0.3F, alpha(0x1AFFFFFF, alpha));
    }

    private float pieceWidth(String piece) {
        return piece.startsWith("\u0000") ? BUBBLE_TEXT * 1.3F + 1.0F : layout.textWidth(piece, BUBBLE_TEXT, IcecoreMenuTheme.FONT_REGULAR);
    }

    private float lineWidth(List<String> pieces) {
        float width = 0.0F;
        for (String piece : pieces) width += pieceWidth(piece);
        return width;
    }

    private float drawLine(List<String> pieces, float x, float center, int colour, int alpha) {
        for (String piece : pieces) {
            if (piece.startsWith("\u0000")) emojiImage(piece.substring(1), x + 0.5F, center - BUBBLE_TEXT * 0.65F - 0.5F, BUBBLE_TEXT * 1.3F, alpha);
            else layout.text(piece, x, center, BUBBLE_TEXT, IcecoreMenuTheme.FONT_REGULAR, alpha(colour, alpha));
            x += pieceWidth(piece);
        }
        return x;
    }

    /** Text broken into lines no wider than {@code width}, each line as plain pieces and emoji. */
    private List<List<String>> lines(String text, float width) {
        List<List<String>> lines = new ArrayList<>();
        List<String> line = new ArrayList<>();
        float used = 0.0F;
        for (String paragraph : text.split("\n", -1)) {
            for (String piece : IcecoreSocial.pieces(paragraph)) {
                List<String> words = new ArrayList<>();
                if (piece.startsWith("\u0000")) words.add(piece);
                else {
                    int start = 0;
                    for (int index = 0; index < piece.length(); index++) {
                        if (piece.charAt(index) == ' ') {
                            words.add(piece.substring(start, index + 1));
                            start = index + 1;
                        }
                    }
                    if (start < piece.length()) words.add(piece.substring(start));
                }
                for (String word : words) {
                    float size = pieceWidth(word);
                    if (used + size > width && !line.isEmpty()) {
                        lines.add(line);
                        line = new ArrayList<>();
                        used = 0.0F;
                    }
                    while (!word.startsWith("\u0000") && size > width && word.length() > 1) {
                        int cut = word.length();
                        while (cut > 1 && layout.textWidth(word.substring(0, cut), BUBBLE_TEXT, IcecoreMenuTheme.FONT_REGULAR) > width) cut--;
                        line.add(word.substring(0, cut));
                        lines.add(line);
                        line = new ArrayList<>();
                        word = word.substring(cut);
                        size = pieceWidth(word);
                    }
                    line.add(word);
                    used += size;
                }
            }
            lines.add(line);
            line = new ArrayList<>();
            used = 0.0F;
        }
        while (lines.size() > 1 && lines.get(lines.size() - 1).isEmpty()) lines.remove(lines.size() - 1);
        return lines;
    }

    private List<String> wrap(String text, float width, float size) {
        List<String> rows = new ArrayList<>();
        StringBuilder line = new StringBuilder();
        for (String word : text.split(" ")) {
            String next = line.length() == 0 ? word : line + " " + word;
            if (layout.textWidth(next, size, IcecoreMenuTheme.FONT_MEDIUM) > width && line.length() > 0) {
                rows.add(line.toString());
                line = new StringBuilder(word);
            } else line = new StringBuilder(next);
        }
        if (line.length() > 0) rows.add(line.toString());
        return rows;
    }

    private static long dayOf(long time) {
        Calendar calendar = Calendar.getInstance();
        calendar.setTimeInMillis(time);
        return calendar.get(Calendar.YEAR) * 1000L + calendar.get(Calendar.DAY_OF_YEAR);
    }

    private static final String[] MONTHS = {"January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"};

    private static String dayLabel(long time) {
        long today = dayOf(System.currentTimeMillis()), day = dayOf(time);
        if (day == today) return "Today";
        if (day == dayOf(System.currentTimeMillis() - 86400000L)) return "Yesterday";
        Calendar calendar = Calendar.getInstance();
        calendar.setTimeInMillis(time);
        return calendar.get(Calendar.DAY_OF_MONTH) + " " + MONTHS[calendar.get(Calendar.MONTH)];
    }

    private boolean over(float x, float y, float w, float h) {
        return mouseX >= x && mouseX <= x + w && mouseY >= y && mouseY <= y + h;
    }

    private static float clamp(float value, float low, float high) {
        return Math.max(low, Math.min(high, value));
    }

    /** A colour of the game's theme (see IcecoreLook): its window colour, lifted towards white and tinted with the accent. */
    private static int tone(float light, float tint, int alpha) {
        return see(mix(mix(WINDOW_LOW | 0xFF000000, 0xFFFFFFFF, light), ICE_DEEP, tint), alpha);
    }

    /** CSS cubic-bezier(x1, y1, x2, y2) at time t from 0 to 1. */
    static float bezier(float x1, float y1, float x2, float y2, float t) {
        if (t <= 0.0F) return 0.0F;
        if (t >= 1.0F) return 1.0F;
        float low = 0.0F, high = 1.0F, u = t;
        for (int step = 0; step < 24; step++) {
            u = (low + high) / 2.0F;
            if (cubic(x1, x2, u) < t) low = u;
            else high = u;
        }
        return cubic(y1, y2, u);
    }

    private static float cubic(float a, float b, float u) {
        float v = 1.0F - u;
        return 3.0F * a * u * v * v + 3.0F * b * u * u * v + u * u * u;
    }

    /** One CSS transition: from where it was to a target, over a time, along a cubic-bezier. */
    private static final class Move {
        private float from, to;
        private long at;
        private int ms;
        private float x1, y1, x2 = 1.0F, y2 = 1.0F;

        float value(long now) {
            if (ms <= 0 || now - at >= ms) return to;
            return from + (to - from) * bezier(x1, y1, x2, y2, Math.max(0.0F, (now - at) / (float) ms));
        }

        boolean moving(long now) {
            return ms > 0 && now - at < ms;
        }

        float target() {
            return to;
        }

        void go(float target, long now, int duration, float a, float b, float c, float d) {
            from = value(now);
            to = target;
            at = now;
            ms = duration;
            x1 = a;
            y1 = b;
            x2 = c;
            y2 = d;
        }

        void jump(float value) {
            from = to = value;
            ms = 0;
        }
    }

    private static float smooth(float t) {
        // The launcher's cubic-bezier(.2,.8,.2,1), near enough.
        float inverse = 1.0F - t;
        return 1.0F - inverse * inverse * inverse;
    }

    private enum Glyph { CLOSE, SEARCH, USER_PLUS, USER_MINUS, USERS, MESSAGE, SEND, SEND_RIGHT, CHECK, TRASH, MIC, SMILE, PLAY }

    private void line(float x1, float y1, float x2, float y2, float thickness, int colour) {
        IcecoreMenuTheme.segment(layout.x(x1), layout.y(y1), layout.x(x2), layout.y(y2), layout.s(thickness), colour);
    }

    /** Lucide-like icons, drawn on a 24-unit grid scaled to {@code size}. */
    private void glyph(Glyph glyph, float cx, float cy, float size, int ink) {
        final float k = size / 24.0F, t = Math.max(1.2F, 2.0F * k);
        float ox = cx - 12.0F * k, oy = cy - 12.0F * k;
        switch (glyph) {
            case CLOSE:
                line(ox + 18 * k, oy + 6 * k, ox + 6 * k, oy + 18 * k, t, ink);
                line(ox + 6 * k, oy + 6 * k, ox + 18 * k, oy + 18 * k, t, ink);
                break;
            case SEARCH:
                IcecoreMenuTheme.ring(layout.x(ox + 11 * k), layout.y(oy + 11 * k), layout.s(8 * k), layout.s(t), ink);
                line(ox + 21 * k, oy + 21 * k, ox + 16.65F * k, oy + 16.65F * k, t, ink);
                break;
            case USER_PLUS:
            case USER_MINUS:
                IcecoreMenuTheme.ring(layout.x(ox + 9 * k), layout.y(oy + 7 * k), layout.s(4 * k), layout.s(t), ink);
                arc(ox + 9 * k, oy + 21 * k, 7 * k, t, ink);
                line(ox + 16 * k, oy + 11 * k, ox + 22 * k, oy + 11 * k, t, ink);
                if (glyph == Glyph.USER_PLUS) line(ox + 19 * k, oy + 8 * k, ox + 19 * k, oy + 14 * k, t, ink);
                break;
            case USERS:
                IcecoreMenuTheme.ring(layout.x(ox + 9 * k), layout.y(oy + 7 * k), layout.s(4 * k), layout.s(t), ink);
                arc(ox + 9 * k, oy + 21 * k, 7 * k, t, ink);
                IcecoreMenuTheme.ring(layout.x(ox + 17 * k), layout.y(oy + 7.5F * k), layout.s(3 * k), layout.s(t), ink);
                arc(ox + 18 * k, oy + 21 * k, 5 * k, t, ink);
                break;
            case MESSAGE: {
                IcecoreMenuTheme.ring(layout.x(cx), layout.y(cy - 0.5F * k), layout.s(9 * k), layout.s(t), ink);
                line(ox + 7.9F * k, oy + 20 * k, ox + 3 * k, oy + 21 * k, t, ink);
                line(ox + 3 * k, oy + 21 * k, ox + 4.3F * k, oy + 16.5F * k, t, ink);
                break;
            }
            case SEND:
            case SEND_RIGHT:
                if (glyph == Glyph.SEND) {
                    line(ox + 22 * k, oy + 2 * k, ox + 2 * k, oy + 9 * k, t, ink);
                    line(ox + 2 * k, oy + 9 * k, ox + 11 * k, oy + 13 * k, t, ink);
                    line(ox + 11 * k, oy + 13 * k, ox + 15 * k, oy + 22 * k, t, ink);
                    line(ox + 15 * k, oy + 22 * k, ox + 22 * k, oy + 2 * k, t, ink);
                    line(ox + 22 * k, oy + 2 * k, ox + 11 * k, oy + 13 * k, t, ink);
                } else {
                    line(ox + 3 * k, oy + 3 * k, ox + 21 * k, oy + 12 * k, t, ink);
                    line(ox + 21 * k, oy + 12 * k, ox + 3 * k, oy + 21 * k, t, ink);
                    line(ox + 3 * k, oy + 21 * k, ox + 6 * k, oy + 12 * k, t, ink);
                    line(ox + 6 * k, oy + 12 * k, ox + 3 * k, oy + 3 * k, t, ink);
                    line(ox + 6 * k, oy + 12 * k, ox + 12 * k, oy + 12 * k, t, ink);
                }
                break;
            case CHECK:
                line(ox + 4 * k, oy + 12.5F * k, ox + 9 * k, oy + 17.5F * k, t, ink);
                line(ox + 9 * k, oy + 17.5F * k, ox + 20 * k, oy + 6.5F * k, t, ink);
                break;
            case TRASH:
                line(ox + 3 * k, oy + 6 * k, ox + 21 * k, oy + 6 * k, t, ink);
                line(ox + 5 * k, oy + 6 * k, ox + 6 * k, oy + 20 * k, t, ink);
                line(ox + 19 * k, oy + 6 * k, ox + 18 * k, oy + 20 * k, t, ink);
                line(ox + 6 * k, oy + 20 * k, ox + 18 * k, oy + 20 * k, t, ink);
                line(ox + 9 * k, oy + 6 * k, ox + 9.5F * k, oy + 3 * k, t, ink);
                line(ox + 9.5F * k, oy + 3 * k, ox + 14.5F * k, oy + 3 * k, t, ink);
                line(ox + 14.5F * k, oy + 3 * k, ox + 15 * k, oy + 6 * k, t, ink);
                break;
            case MIC:
                layout.rect(ox + 9 * k, oy + 2 * k, 6 * k, 12 * k, 3 * k, ink);
                arc(cx, oy + 12 * k, 7 * k, t, ink, false);
                line(cx, oy + 19 * k, cx, oy + 22 * k, t, ink);
                break;
            case SMILE:
                IcecoreMenuTheme.ring(layout.x(cx), layout.y(cy), layout.s(10 * k), layout.s(t), ink);
                IcecoreMenuTheme.circle(layout.x(ox + 9 * k), layout.y(oy + 9.5F * k), layout.s(1.3F * k), ink);
                IcecoreMenuTheme.circle(layout.x(ox + 15 * k), layout.y(oy + 9.5F * k), layout.s(1.3F * k), ink);
                line(ox + 8 * k, oy + 14 * k, ox + 12 * k, oy + 16.5F * k, t, ink);
                line(ox + 12 * k, oy + 16.5F * k, ox + 16 * k, oy + 14 * k, t, ink);
                break;
            case PLAY:
                line(ox + 7 * k, oy + 4 * k, ox + 7 * k, oy + 20 * k, t, ink);
                line(ox + 7 * k, oy + 4 * k, ox + 19 * k, oy + 12 * k, t, ink);
                line(ox + 7 * k, oy + 20 * k, ox + 19 * k, oy + 12 * k, t, ink);
                break;
            default:
                break;
        }
    }

    /** The lower half of a ring: shoulders under a head, the mic's holder. */
    private void arc(float cx, float cy, float radius, float thickness, int ink) {
        arc(cx, cy, radius, thickness, ink, true);
    }

    private void arc(float cx, float cy, float radius, float thickness, int ink, boolean upper) {
        Graphics2D graphics = IcecoreMenuTheme.graphics();
        if (graphics == null) return;
        java.awt.Stroke stroke = graphics.getStroke();
        java.awt.Paint paint = graphics.getPaint();
        graphics.setStroke(new java.awt.BasicStroke(layout.s(thickness), java.awt.BasicStroke.CAP_ROUND, java.awt.BasicStroke.JOIN_ROUND));
        graphics.setPaint(new java.awt.Color(ink, true));
        float r = layout.s(radius);
        graphics.draw(new java.awt.geom.Arc2D.Float(layout.x(cx) - r, layout.y(cy) - r, r * 2.0F, r * 2.0F, upper ? 0.0F : 180.0F, 180.0F, java.awt.geom.Arc2D.OPEN));
        graphics.setStroke(stroke);
        graphics.setPaint(paint);
    }
}
