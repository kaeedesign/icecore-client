package dev.icecore.client.ui;

import java.util.ArrayList;
import java.util.List;

import static dev.icecore.client.ui.IcecoreMenuLayout.*;

/**
 * Friends in the game, like the launcher's friends panel: who is online and what they play, and a chat with each of
 * them with emoji, GIFs and voice messages. Invites go out while the player hosts a world.
 */
public final class IcecoreFriendsPage extends IcecorePage {
    private static final float TOP = 46.0F;
    private static final float BOTTOM = 352.0F;
    private static final float LIST_W = 170.0F;
    private static final float LIST_TOP = TOP + 16.0F;
    private static final float FRIEND_H = 30.0F;
    private static final float CHAT_X = CONTENT_X + LIST_W + 10.0F;
    private static final float CHAT_W = CONTENT_RIGHT - CHAT_X;
    private static final float HEAD_H = 32.0F;
    private static final float COMPOSER_H = 22.0F;
    private static final float COMPOSER_Y = BOTTOM - COMPOSER_H - 7.0F;
    private static final float LIST_Y = TOP + HEAD_H + 2.0F;
    private static final float LIST_H = COMPOSER_Y - 6.0F - LIST_Y;
    private static final float BUBBLE_MAX = 230.0F;
    private static final float TEXT = 7.0F;
    private static final float LINE = 9.6F;
    private static final float PICKER_H = 156.0F;
    private static final int GREEN = 0xFF5EE6A8, YELLOW = 0xFFF5C451;
    private static final int NONE = 0, EMOJI = 1, GIFS = 2;

    /** Something that can be clicked, as it was drawn in the last frame (design units). */
    private static final class Hit {
        final float x, y, width, height;
        final Runnable action;

        Hit(float x, float y, float width, float height, Runnable action) {
            this.x = x;
            this.y = y;
            this.width = width;
            this.height = height;
            this.action = action;
        }
    }

    private final List<Hit> hits = new ArrayList<>();
    private final float[] friendHover = new float[64];
    private IcecoreSocial.Friend chosen;
    private long friendsAt, chatAt, openedAt;
    private int friendScroll;
    /** From the newest message up, in design units. */
    private float chatScroll, chatSmooth;
    private float chatHeight;
    private int picker = NONE;
    private int emojiCategory;
    private int pickerScroll;
    private String gifQuery = "";
    /** Which field the keyboard writes into. */
    private boolean searching;
    private float lastMouseX;
    private String draft = "";

    @Override
    public String title() {
        return "Friends";
    }

    @Override
    public void opened() {
        super.opened();
        openedAt = System.currentTimeMillis();
        friendsAt = 0L;
        picker = NONE;
        searching = false;
        if (chosen != null) typing = draft;
    }

    @Override
    public boolean canGoBack() {
        return picker != NONE;
    }

    @Override
    public boolean back() {
        if (picker == NONE) return false;
        closePicker();
        return true;
    }

    private void closePicker() {
        picker = NONE;
        if (searching) {
            searching = false;
            typing = draft;
        }
    }

    // ---- Drawing ---------------------------------------------------------------------------------------------------

    @Override
    public void draw(IcecoreMenuLayout layout, int mouseX, int mouseY, float step, int alpha) {
        long now = System.currentTimeMillis();
        if (now - friendsAt > 5000L) {
            friendsAt = now;
            IcecoreSocial.refreshFriends();
        }
        if (chosen != null && now - chatAt > 2500L) {
            chatAt = now;
            IcecoreSocial.refreshChat();
        }
        lastMouseX = (mouseX - layout.left) / layout.scale;
        hits.clear();
        drawFriends(layout, mouseX, mouseY, step, alpha);
        drawChat(layout, mouseX, mouseY, step, alpha, now);
    }

    private void drawFriends(IcecoreMenuLayout layout, int mouseX, int mouseY, float step, int alpha) {
        List<IcecoreSocial.Friend> friends = IcecoreSocial.friends;
        int online = 0;
        for (IcecoreSocial.Friend friend : friends) if (friend.online) online++;
        String head = !IcecoreSocial.loaded ? "Loading friends..." : friends.size() + (friends.size() == 1 ? " friend" : " friends") + " · " + online + " online";
        layout.text(head, CONTENT_X + 2.0F, TOP + 5.0F, 6.0F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(MUTED, alpha));
        if (IcecoreSocial.incoming > 0) {
            String requests = IcecoreSocial.incoming + " new";
            float width = layout.textWidth(requests, 5.5F, IcecoreMenuTheme.FONT_SEMIBOLD) + 9.0F;
            layout.rect(CONTENT_X + LIST_W - width, TOP, width, 10.0F, 5.0F, alpha(see(ICE_DEEP, 0x50), alpha));
            layout.centeredText(requests, CONTENT_X + LIST_W - width / 2.0F, TOP + 5.0F, 5.5F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(ICE, alpha));
        }
        float bottom = BOTTOM;
        if (!IcecoreSocial.problem.isEmpty() && friends.isEmpty()) {
            wrapped(layout, IcecoreSocial.problem, CONTENT_X + 4.0F, LIST_TOP + 12.0F, LIST_W - 8.0F, 6.5F, MUTED, alpha);
            return;
        }
        if (IcecoreSocial.loaded && friends.isEmpty()) {
            wrapped(layout, "No friends yet. Add players by their Minecraft name in the launcher's Friends panel.", CONTENT_X + 4.0F, LIST_TOP + 12.0F, LIST_W - 8.0F, 6.5F, MUTED, alpha);
            return;
        }
        int visible = (int) ((bottom - LIST_TOP) / FRIEND_H);
        friendScroll = Math.max(0, Math.min(Math.max(0, friends.size() - visible), friendScroll));
        layout.clip(CONTENT_X - 2.0F, LIST_TOP - 1.0F, LIST_W + 4.0F, bottom - LIST_TOP + 2.0F);
        for (int index = friendScroll; index < friends.size() && index < friendScroll + visible + 1; index++) {
            final IcecoreSocial.Friend friend = friends.get(index);
            float y = LIST_TOP + (index - friendScroll) * FRIEND_H;
            boolean picked = chosen != null && chosen.uuid.equals(friend.uuid);
            int slot = index % friendHover.length;
            float over = friendHover[slot] = approach(friendHover[slot], layout.hit(mouseX, mouseY, CONTENT_X, y, LIST_W, FRIEND_H - 3.0F), step);
            if (picked) layout.glass(CONTENT_X, y, LIST_W, FRIEND_H - 3.0F, 8.0F, 0.0F, ICE_DEEP, alpha);
            else if (over > 0.01F) layout.rect(CONTENT_X, y, LIST_W, FRIEND_H - 3.0F, 8.0F, alpha(HOVER, (int) (alpha * over)));
            face(layout, friend.uuid, friend.name, CONTENT_X + 6.0F, y + 4.5F, 18.0F, alpha);
            IcecoreMenuTheme.circle(layout.x(CONTENT_X + 22.5F), layout.y(y + 21.0F), layout.s(3.4F), alpha(WINDOW_DOT, alpha));
            IcecoreMenuTheme.circle(layout.x(CONTENT_X + 22.5F), layout.y(y + 21.0F), layout.s(2.4F), alpha(statusColour(friend), alpha));
            layout.text(layout.trim(friend.name, LIST_W - 36.0F, 7.0F, IcecoreMenuTheme.FONT_SEMIBOLD), CONTENT_X + 29.0F, y + 9.0F, 7.0F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(TEXT_COLOUR, alpha));
            boolean active = !friend.hosting.isEmpty() || friend.online && !friend.playing.isEmpty();
            layout.text(layout.trim(describe(friend), LIST_W - 36.0F, 5.6F, IcecoreMenuTheme.FONT_MEDIUM), CONTENT_X + 29.0F, y + 18.5F, 5.6F, IcecoreMenuTheme.FONT_MEDIUM, alpha(active ? ICE : MUTED, alpha));
            hits.add(new Hit(CONTENT_X, y, LIST_W, FRIEND_H - 3.0F, () -> choose(friend)));
        }
        IcecoreMenuTheme.unclip();
    }

    private static final int WINDOW_DOT = 0xFF14161C;
    private static final int TEXT_COLOUR = 0xFFF2F4F8;

    private static int statusColour(IcecoreSocial.Friend friend) {
        if (!friend.online) return 0xFF5C616B;
        return "dnd".equals(friend.status) ? DANGER : "away".equals(friend.status) ? YELLOW : GREEN;
    }

    private static String describe(IcecoreSocial.Friend friend) {
        if (!friend.hosting.isEmpty()) return "Hosting \"" + friend.hosting + "\"";
        if (friend.online && !friend.playing.isEmpty()) return "Playing " + friend.playing;
        if (friend.online) return "dnd".equals(friend.status) ? "Do not disturb" : "away".equals(friend.status) ? "Away" : "Online";
        if (friend.lastSeen <= 0L) return "Offline";
        long minutes = (System.currentTimeMillis() - friend.lastSeen) / 60000L;
        return minutes < 60 ? "Seen " + Math.max(1, minutes) + " min ago" : minutes < 1440 ? "Seen " + minutes / 60 + " h ago" : "Seen " + minutes / 1440 + " d ago";
    }

    private void choose(IcecoreSocial.Friend friend) {
        if (chosen != null && chosen.uuid.equals(friend.uuid)) return;
        if (IcecoreSocial.recording) IcecoreSocial.stopVoice(true);
        chosen = friend;
        chatScroll = chatSmooth = 0.0F;
        chatAt = System.currentTimeMillis();
        draft = "";
        typing = "";
        searching = false;
        picker = NONE;
        IcecoreSocial.openChat(friend.uuid);
    }

    /** The friend as the list has them now (status changes while the chat is open). */
    private IcecoreSocial.Friend current() {
        if (chosen == null) return null;
        for (IcecoreSocial.Friend friend : IcecoreSocial.friends) if (friend.uuid.equals(chosen.uuid)) return chosen = friend;
        return chosen;
    }

    private void drawChat(IcecoreMenuLayout layout, int mouseX, int mouseY, float step, int alpha, long now) {
        layout.glass(CHAT_X, TOP, CHAT_W, BOTTOM - TOP, 12.0F, 0.0F, 0, alpha);
        final IcecoreSocial.Friend friend = current();
        if (friend == null) {
            layout.centeredText("Pick a friend to chat with", CHAT_X + CHAT_W / 2.0F, (TOP + BOTTOM) / 2.0F - 5.0F, 8.5F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(TEXT_COLOUR, alpha));
            layout.centeredText("Messages, emoji, GIFs and voice messages, like in the launcher.", CHAT_X + CHAT_W / 2.0F, (TOP + BOTTOM) / 2.0F + 8.0F, 6.0F, IcecoreMenuTheme.FONT_MEDIUM, alpha(MUTED, alpha));
            return;
        }
        // Who it is, and the invite.
        face(layout, friend.uuid, friend.name, CHAT_X + 10.0F, TOP + 7.0F, 18.0F, alpha);
        layout.text(layout.trim(friend.name, CHAT_W - 140.0F, 8.0F, IcecoreMenuTheme.FONT_SEMIBOLD), CHAT_X + 34.0F, TOP + 12.0F, 8.0F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(TEXT_COLOUR, alpha));
        IcecoreMenuTheme.circle(layout.x(CHAT_X + 36.5F), layout.y(TOP + 21.5F), layout.s(1.8F), alpha(statusColour(friend), alpha));
        layout.text(layout.trim(describe(friend), CHAT_W - 150.0F, 5.6F, IcecoreMenuTheme.FONT_MEDIUM), CHAT_X + 41.0F, TOP + 21.5F, 5.6F, IcecoreMenuTheme.FONT_MEDIUM, alpha(MUTED, alpha));
        if (IcecoreSocial.hosting && friend.online && friend.hosting.isEmpty()) {
            float width = 62.0F, x = CHAT_X + CHAT_W - width - 10.0F, y = TOP + 8.0F;
            boolean over = layout.hit(mouseX, mouseY, x, y, width, 16.0F);
            layout.accent(x, y, width, 16.0F, 8.0F, over ? 1.0F : 0.0F, alpha);
            layout.centeredText("Invite", x + width / 2.0F, y + 8.0F, 6.5F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(INK, alpha));
            hits.add(new Hit(x, y, width, 16.0F, () -> IcecoreSocial.invite(friend)));
        }
        layout.rect(CHAT_X + 1.0F, TOP + HEAD_H, CHAT_W - 2.0F, 0.6F, 0.0F, alpha(DIVIDER, alpha));

        drawMessages(layout, mouseX, mouseY, alpha, now, friend);
        drawComposer(layout, mouseX, mouseY, alpha, now, friend);
        if (picker == EMOJI) drawEmojiPicker(layout, mouseX, mouseY, alpha);
        else if (picker == GIFS) drawGifPicker(layout, mouseX, mouseY, alpha, now, friend);
    }

    /** One drawn message: its height, and how to paint it at a given top. */
    private void drawMessages(IcecoreMenuLayout layout, int mouseX, int mouseY, int alpha, long now, IcecoreSocial.Friend friend) {
        List<IcecoreSocial.Message> messages = IcecoreSocial.messages;
        if (messages.isEmpty()) {
            String text = !IcecoreSocial.chatLoaded ? "Loading..." : "Say hi to " + friend.name + "! Only the two of you see these messages.";
            layout.centeredText(layout.trim(text, CHAT_W - 20.0F, 6.5F, IcecoreMenuTheme.FONT_MEDIUM), CHAT_X + CHAT_W / 2.0F, LIST_Y + LIST_H / 2.0F, 6.5F, IcecoreMenuTheme.FONT_MEDIUM, alpha(MUTED, alpha));
            return;
        }
        float[] heights = new float[messages.size()];
        float total = 0.0F;
        for (int index = 0; index < messages.size(); index++) {
            heights[index] = height(layout, messages.get(index)) + (grouped(messages, index) ? 2.5F : 7.0F);
            total += heights[index];
        }
        chatHeight = total;
        chatScroll = Math.max(0.0F, Math.min(Math.max(0.0F, total - LIST_H + 8.0F), chatScroll));
        chatSmooth += (chatScroll - chatSmooth) * 0.35F;
        if (Math.abs(chatSmooth - chatScroll) < 0.3F) chatSmooth = chatScroll;
        layout.clip(CHAT_X + 1.0F, LIST_Y, CHAT_W - 2.0F, LIST_H);
        float bottom = LIST_Y + LIST_H - 4.0F + chatSmooth;
        for (int index = messages.size() - 1; index >= 0; index--) {
            float top = bottom - heights[index];
            if (bottom < LIST_Y - 40.0F) break;
            if (top < LIST_Y + LIST_H + 4.0F) paint(layout, messages.get(index), top + (grouped(messages, index) ? 2.5F : 7.0F), mouseX, mouseY, alpha, now, friend, index == 0 || !grouped(messages, index));
            bottom = top;
        }
        IcecoreMenuTheme.unclip();
    }

    private static boolean grouped(List<IcecoreSocial.Message> messages, int index) {
        if (index == 0) return false;
        IcecoreSocial.Message before = messages.get(index - 1), message = messages.get(index);
        return before.mine == message.mine && message.created - before.created < 5 * 60000L;
    }

    private float height(IcecoreMenuLayout layout, IcecoreSocial.Message message) {
        float height = 0.0F;
        if (!message.text.isEmpty()) height += lines(layout, message.text, BUBBLE_MAX - 16.0F).size() * LINE + 8.0F;
        if (!message.gif.isEmpty()) height += (height > 0 ? 3.0F : 0.0F) + gifHeight(message.gif, 120.0F);
        if (!message.voice.isEmpty()) height += (height > 0 ? 3.0F : 0.0F) + 22.0F;
        return Math.max(height, 18.0F);
    }

    private static float gifHeight(String url, float width) {
        IcecoreSocial.Animation picture = IcecoreSocial.picture(IcecoreSocial.smallOf(url));
        return picture == null ? width * 0.66F : Math.min(160.0F, width * picture.height / Math.max(1, picture.width));
    }

    private void paint(IcecoreMenuLayout layout, IcecoreSocial.Message message, float top, int mouseX, int mouseY, int alpha, long now, IcecoreSocial.Friend friend, boolean first) {
        float side = message.mine ? CHAT_X + CHAT_W - 10.0F : CHAT_X + 30.0F;
        if (!message.mine && first) face(layout, friend.uuid, friend.name, CHAT_X + 9.0F, top, 15.0F, alpha);
        float y = top;
        if (!message.text.isEmpty()) {
            List<List<String>> lines = lines(layout, message.text, BUBBLE_MAX - 16.0F);
            float width = 0.0F;
            for (List<String> line : lines) width = Math.max(width, lineWidth(layout, line));
            float bubbleW = width + 16.0F, bubbleH = lines.size() * LINE + 8.0F;
            float x = message.mine ? side - bubbleW : side;
            if (message.mine) layout.accent(x, y, bubbleW, bubbleH, 8.0F, 0.0F, alpha);
            else layout.rect(x, y, bubbleW, bubbleH, 8.0F, alpha(0x24FFFFFF, alpha));
            for (int row = 0; row < lines.size(); row++) drawLine(layout, lines.get(row), x + 8.0F, y + 4.0F + LINE * row + LINE / 2.0F, message.mine ? INK : TEXT_COLOUR, alpha);
            y += bubbleH + 3.0F;
        }
        if (!message.gif.isEmpty()) {
            float width = 120.0F, height = gifHeight(message.gif, width);
            float x = message.mine ? side - width : side;
            gif(layout, IcecoreSocial.smallOf(message.gif), x, y, width, height, alpha, now);
            y += height + 3.0F;
        }
        if (!message.voice.isEmpty()) {
            final String url = message.voice;
            final int seconds = message.seconds;
            float width = 112.0F, x = message.mine ? side - width : side;
            boolean playing = url.equals(IcecoreSocial.playingVoice) && now - IcecoreSocial.playingSince < seconds * 1000L + 400L;
            boolean over = layout.hit(mouseX, mouseY, x, y, width, 20.0F);
            if (message.mine) layout.accent(x, y, width, 20.0F, 10.0F, over ? 0.6F : 0.0F, alpha);
            else layout.rect(x, y, width, 20.0F, 10.0F, alpha(over ? 0x34FFFFFF : 0x24FFFFFF, alpha));
            int ink = message.mine ? INK : TEXT_COLOUR;
            IcecoreMenuTheme.circle(layout.x(x + 10.0F), layout.y(y + 10.0F), layout.s(6.5F), alpha(message.mine ? 0x30000000 : 0x26FFFFFF, alpha));
            if (playing) {
                layout.rect(x + 7.6F, y + 7.0F, 1.8F, 6.0F, 0.5F, alpha(ink, alpha));
                layout.rect(x + 10.6F, y + 7.0F, 1.8F, 6.0F, 0.5F, alpha(ink, alpha));
            } else {
                IcecoreMenuTheme.segment(layout.x(x + 8.5F), layout.y(y + 7.0F), layout.x(x + 8.5F), layout.y(y + 13.0F), layout.s(1.4F), alpha(ink, alpha));
                IcecoreMenuTheme.segment(layout.x(x + 8.5F), layout.y(y + 7.0F), layout.x(x + 12.5F), layout.y(y + 10.0F), layout.s(1.4F), alpha(ink, alpha));
                IcecoreMenuTheme.segment(layout.x(x + 8.5F), layout.y(y + 13.0F), layout.x(x + 12.5F), layout.y(y + 10.0F), layout.s(1.4F), alpha(ink, alpha));
            }
            float progress = playing ? Math.min(1.0F, (now - IcecoreSocial.playingSince) / (seconds * 1000.0F)) : 0.0F;
            for (int bar = 0; bar < 14; bar++) {
                float tall = 2.0F + (float) Math.abs(Math.sin(bar * 1.7 + url.hashCode() % 7)) * 6.0F;
                boolean done = bar / 14.0F < progress;
                layout.rect(x + 21.0F + bar * 4.2F, y + 10.0F - tall / 2.0F, 2.0F, tall, 1.0F, alpha(done ? ink : (ink & 0x00FFFFFF) | 0x80000000, alpha));
            }
            layout.text(seconds / 60 + ":" + (seconds % 60 < 10 ? "0" : "") + seconds % 60, x + width - 21.0F, y + 10.0F, 5.6F, IcecoreMenuTheme.FONT_MEDIUM, alpha(ink, alpha));
            if (y > LIST_Y && y + 20.0F < LIST_Y + LIST_H) hits.add(new Hit(x, y, width, 20.0F, () -> IcecoreSocial.playVoice(url, seconds)));
        }
    }

    private void drawComposer(IcecoreMenuLayout layout, int mouseX, int mouseY, int alpha, long now, final IcecoreSocial.Friend friend) {
        float x = CHAT_X + 8.0F, y = COMPOSER_Y, buttons = 4 * 22.0F;
        float fieldW = CHAT_W - 16.0F - buttons - 4.0F;
        boolean recording = IcecoreSocial.recording;
        boolean active = typing != null && !searching;
        layout.rect(x, y, fieldW, COMPOSER_H, 11.0F, alpha(active ? ICE_DEEP : OUTLINE, alpha));
        layout.rect(x + 0.6F, y + 0.6F, fieldW - 1.2F, COMPOSER_H - 1.2F, 10.4F, alpha(FIELD, alpha));
        float center = y + COMPOSER_H / 2.0F;
        if (recording) {
            long seconds = (now - IcecoreSocial.recordingSince) / 1000L;
            float pulse = 0.5F + 0.5F * (float) Math.sin(now / 160.0);
            IcecoreMenuTheme.circle(layout.x(x + 11.0F), layout.y(center), layout.s(3.0F), alpha(DANGER, (int) (alpha * (0.5F + pulse * 0.5F))));
            layout.text("Recording " + seconds / 60 + ":" + (seconds % 60 < 10 ? "0" : "") + seconds % 60 + "  ·  click the mic to send", x + 18.0F, center, 6.5F, IcecoreMenuTheme.FONT_MEDIUM, alpha(TEXT_COLOUR, alpha));
            float cancelX = x + fieldW - 18.0F;
            IcecoreMenuTheme.segment(layout.x(cancelX + 4.0F), layout.y(center - 3.5F), layout.x(cancelX + 11.0F), layout.y(center + 3.5F), layout.s(1.2F), alpha(MUTED, alpha));
            IcecoreMenuTheme.segment(layout.x(cancelX + 11.0F), layout.y(center - 3.5F), layout.x(cancelX + 4.0F), layout.y(center + 3.5F), layout.s(1.2F), alpha(MUTED, alpha));
            hits.add(new Hit(cancelX, y, 16.0F, COMPOSER_H, () -> IcecoreSocial.stopVoice(true)));
        } else {
            String value = active ? typing : draft;
            if (value.isEmpty() && !active) layout.text("Message " + friend.name, x + 9.0F, center, 6.5F, IcecoreMenuTheme.FONT_REGULAR, alpha(0xFF7D828C, alpha));
            else {
                List<String> pieces = IcecoreSocial.pieces(value);
                // The end of a long message stays in view while typing.
                while (pieces.size() > 0 && lineWidth(layout, pieces) > fieldW - 22.0F) {
                    String head = pieces.get(0);
                    if (head.startsWith("\u0000") || head.length() <= 1) pieces.remove(0);
                    else pieces.set(0, head.substring(1));
                }
                float end = drawLine(layout, pieces, x + 9.0F, center, TEXT_COLOUR, alpha);
                if (active && now % 1000L < 520L) layout.rect(end + 0.8F, center - 4.5F, 0.7F, 9.0F, 0.0F, alpha(TEXT_COLOUR, alpha));
            }
            hits.add(new Hit(x, y, fieldW, COMPOSER_H, () -> {
                searching = false;
                if (typing == null || picker == GIFS) typing = draft;
                if (picker == GIFS) picker = NONE;
            }));
        }
        float bx = x + fieldW + 4.0F;
        button(layout, mouseX, mouseY, bx, y, picker == EMOJI, alpha, 0, () -> {
            picker = picker == EMOJI ? NONE : EMOJI;
            pickerScroll = 0;
            if (searching) {
                searching = false;
                typing = draft;
            }
            IcecoreSocial.loadEmojiList();
        });
        button(layout, mouseX, mouseY, bx + 22.0F, y, picker == GIFS, alpha, 1, () -> {
            if (picker == GIFS) {
                closePicker();
                return;
            }
            picker = GIFS;
            pickerScroll = 0;
            draft = typing == null ? draft : typing;
            searching = true;
            typing = gifQuery;
            IcecoreSocial.searchGifs(gifQuery);
        });
        button(layout, mouseX, mouseY, bx + 44.0F, y, recording, alpha, 2, () -> {
            if (IcecoreSocial.recording) IcecoreSocial.stopVoice(false);
            else IcecoreSocial.startVoice(friend.uuid);
        });
        button(layout, mouseX, mouseY, bx + 66.0F, y, false, alpha, 3, () -> sendTyped(friend));
        String note = IcecoreSocial.note;
        if (!note.isEmpty() && now - IcecoreSocial.noteAt < 5000L) {
            float fade = Math.min(1.0F, (5000L - (now - IcecoreSocial.noteAt)) / 400.0F);
            layout.text(layout.trim(note, CHAT_W - 20.0F, 5.6F, IcecoreMenuTheme.FONT_MEDIUM), x + 2.0F, y + COMPOSER_H + 4.5F, 5.6F, IcecoreMenuTheme.FONT_MEDIUM, alpha(MUTED, (int) (alpha * fade)));
        }
    }

    /** The four round buttons: emoji, GIF, microphone, send. */
    private void button(IcecoreMenuLayout layout, int mouseX, int mouseY, float x, float y, boolean on, int alpha, int kind, Runnable action) {
        boolean over = layout.hit(mouseX, mouseY, x, y, 20.0F, COMPOSER_H);
        float cx = x + 10.0F, cy = y + COMPOSER_H / 2.0F;
        if (kind == 3 || on) layout.accent(x, y + 1.0F, 20.0F, 20.0F, 10.0F, over ? 1.0F : 0.0F, alpha);
        else layout.rect(x, y + 1.0F, 20.0F, 20.0F, 10.0F, alpha(over ? 0x34FFFFFF : 0x1EFFFFFF, alpha));
        int ink = alpha(kind == 3 || on ? INK : TEXT_COLOUR, alpha);
        float t = layout.s(1.1F);
        switch (kind) {
            case 0:
                IcecoreMenuTheme.ring(layout.x(cx), layout.y(cy), layout.s(4.6F), t, ink);
                IcecoreMenuTheme.circle(layout.x(cx - 1.7F), layout.y(cy - 1.2F), layout.s(0.7F), ink);
                IcecoreMenuTheme.circle(layout.x(cx + 1.7F), layout.y(cy - 1.2F), layout.s(0.7F), ink);
                IcecoreMenuTheme.segment(layout.x(cx - 2.0F), layout.y(cy + 1.6F), layout.x(cx), layout.y(cy + 2.6F), t, ink);
                IcecoreMenuTheme.segment(layout.x(cx), layout.y(cy + 2.6F), layout.x(cx + 2.0F), layout.y(cy + 1.6F), t, ink);
                break;
            case 1:
                layout.centeredText("GIF", cx, cy, 5.6F, IcecoreMenuTheme.FONT_SEMIBOLD, ink);
                break;
            case 2:
                if (on) layout.rect(cx - 2.6F, cy - 2.6F, 5.2F, 5.2F, 1.0F, ink);
                else {
                    layout.rect(cx - 1.8F, cy - 4.8F, 3.6F, 6.4F, 1.8F, ink);
                    IcecoreMenuTheme.segment(layout.x(cx - 3.4F), layout.y(cy - 0.4F), layout.x(cx - 3.0F), layout.y(cy + 1.8F), t, ink);
                    IcecoreMenuTheme.segment(layout.x(cx + 3.4F), layout.y(cy - 0.4F), layout.x(cx + 3.0F), layout.y(cy + 1.8F), t, ink);
                    IcecoreMenuTheme.segment(layout.x(cx - 3.0F), layout.y(cy + 1.8F), layout.x(cx + 3.0F), layout.y(cy + 1.8F), t, ink);
                    IcecoreMenuTheme.segment(layout.x(cx), layout.y(cy + 2.6F), layout.x(cx), layout.y(cy + 4.4F), t, ink);
                }
                break;
            default:
                IcecoreMenuTheme.segment(layout.x(cx - 3.6F), layout.y(cy + 3.6F), layout.x(cx + 3.8F), layout.y(cy), t, ink);
                IcecoreMenuTheme.segment(layout.x(cx + 3.8F), layout.y(cy), layout.x(cx - 3.6F), layout.y(cy - 3.6F), t, ink);
                IcecoreMenuTheme.segment(layout.x(cx - 3.6F), layout.y(cy - 3.6F), layout.x(cx - 1.8F), layout.y(cy), t, ink);
                IcecoreMenuTheme.segment(layout.x(cx - 1.8F), layout.y(cy), layout.x(cx - 3.6F), layout.y(cy + 3.6F), t, ink);
                break;
        }
        hits.add(new Hit(x, y, 20.0F, COMPOSER_H, action));
    }

    private float pickerTop() {
        return COMPOSER_Y - 5.0F - PICKER_H;
    }

    private void drawEmojiPicker(IcecoreMenuLayout layout, int mouseX, int mouseY, int alpha) {
        float x = CHAT_X + 8.0F, w = CHAT_W - 16.0F, y = pickerTop();
        pickerPanel(layout, x, y, w, alpha);
        List<IcecoreSocial.Category> categories = IcecoreSocial.categories;
        if (categories.isEmpty()) {
            layout.centeredText("Loading emoji...", x + w / 2.0F, y + PICKER_H / 2.0F, 6.5F, IcecoreMenuTheme.FONT_MEDIUM, alpha(MUTED, alpha));
            return;
        }
        emojiCategory = Math.max(0, Math.min(categories.size() - 1, emojiCategory));
        // A tab for each category, shown by its first emoji.
        float tab = Math.min(22.0F, (w - 8.0F) / categories.size());
        for (int index = 0; index < categories.size(); index++) {
            final int chosenTab = index;
            float tx = x + 4.0F + index * tab;
            if (index == emojiCategory) layout.rect(tx, y + 4.0F, tab - 2.0F, 16.0F, 6.0F, alpha(see(ICE_DEEP, 0x50), alpha));
            List<String> list = categories.get(index).emoji;
            if (!list.isEmpty()) emojiImage(layout, list.get(0), tx + (tab - 2.0F) / 2.0F - 5.5F, y + 6.5F, 11.0F, alpha);
            hits.add(new Hit(tx, y + 4.0F, tab - 2.0F, 16.0F, () -> {
                emojiCategory = chosenTab;
                pickerScroll = 0;
            }));
        }
        IcecoreSocial.Category category = categories.get(emojiCategory);
        layout.text(category.label, x + 7.0F, y + 28.0F, 5.8F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(MUTED, alpha));
        float cell = 19.0F;
        int columns = (int) ((w - 8.0F) / cell);
        int rows = (int) ((PICKER_H - 40.0F) / cell);
        int total = (category.emoji.size() + columns - 1) / columns;
        pickerScroll = Math.max(0, Math.min(Math.max(0, total - rows), pickerScroll));
        for (int index = pickerScroll * columns; index < category.emoji.size() && index < (pickerScroll + rows) * columns; index++) {
            final String emoji = category.emoji.get(index);
            int place = index - pickerScroll * columns;
            float ex = x + 4.0F + place % columns * cell, ey = y + 35.0F + place / columns * cell;
            boolean over = layout.hit(mouseX, mouseY, ex, ey, cell, cell);
            if (over) layout.rect(ex, ey, cell, cell, 5.0F, alpha(0x22FFFFFF, alpha));
            emojiImage(layout, emoji, ex + 2.5F, ey + 2.5F, cell - 5.0F, alpha);
            hits.add(new Hit(ex, ey, cell, cell, () -> insert(emoji)));
        }
    }

    private void drawGifPicker(IcecoreMenuLayout layout, int mouseX, int mouseY, int alpha, long now, final IcecoreSocial.Friend friend) {
        float x = CHAT_X + 8.0F, w = CHAT_W - 16.0F, y = pickerTop();
        pickerPanel(layout, x, y, w, alpha);
        // The search field.
        boolean active = searching && typing != null;
        layout.rect(x + 5.0F, y + 5.0F, w - 10.0F, 16.0F, 8.0F, alpha(active ? ICE_DEEP : OUTLINE, alpha));
        layout.rect(x + 5.6F, y + 5.6F, w - 11.2F, 14.8F, 7.4F, alpha(FIELD, alpha));
        layout.icon(I_SEARCH, x + 14.0F, y + 13.0F, 0.75F, alpha(active ? ICE : MUTED, alpha));
        String query = active ? typing : gifQuery;
        if (query.isEmpty() && !active) layout.text("Search GIFs (Enter)", x + 22.0F, y + 13.0F, 6.3F, IcecoreMenuTheme.FONT_REGULAR, alpha(0xFF7D828C, alpha));
        else {
            layout.text(layout.trim(query, w - 40.0F, 6.3F, IcecoreMenuTheme.FONT_REGULAR), x + 22.0F, y + 13.0F, 6.3F, IcecoreMenuTheme.FONT_REGULAR, alpha(TEXT_COLOUR, alpha));
            if (active && now % 1000L < 520L) layout.rect(x + 22.6F + layout.textWidth(layout.trim(query, w - 40.0F, 6.3F, IcecoreMenuTheme.FONT_REGULAR), 6.3F, IcecoreMenuTheme.FONT_REGULAR), y + 9.0F, 0.7F, 8.0F, 0.0F, alpha(TEXT_COLOUR, alpha));
        }
        hits.add(new Hit(x + 5.0F, y + 5.0F, w - 10.0F, 16.0F, () -> {
            if (!searching) draft = typing == null ? draft : typing;
            searching = true;
            typing = gifQuery;
        }));
        List<IcecoreSocial.Gif> gifs = IcecoreSocial.gifs;
        if (gifs.isEmpty()) {
            layout.centeredText(IcecoreSocial.gifsLoading ? "Loading GIFs..." : "No GIFs found.", x + w / 2.0F, y + PICKER_H / 2.0F + 8.0F, 6.5F, IcecoreMenuTheme.FONT_MEDIUM, alpha(MUTED, alpha));
            return;
        }
        int columns = 4;
        float gap = 4.0F, tile = (w - 10.0F - gap * (columns - 1)) / columns, tileH = tile * 0.72F;
        int rows = (int) Math.ceil((PICKER_H - 30.0F) / (tileH + gap));
        int total = (gifs.size() + columns - 1) / columns;
        pickerScroll = Math.max(0, Math.min(Math.max(0, total - rows + 1), pickerScroll));
        layout.clip(x + 1.0F, y + 25.0F, w - 2.0F, PICKER_H - 27.0F);
        for (int index = pickerScroll * columns; index < gifs.size() && index < (pickerScroll + rows) * columns; index++) {
            final IcecoreSocial.Gif gif = gifs.get(index);
            int place = index - pickerScroll * columns;
            float gx = x + 5.0F + place % columns * (tile + gap), gy = y + 26.0F + place / columns * (tileH + gap);
            gif(layout, gif.url, gx, gy, tile, tileH, alpha, now);
            if (layout.hit(mouseX, mouseY, gx, gy, tile, tileH)) layout.rect(gx, gy, tile, tileH, 5.0F, alpha(0x30FFFFFF, alpha));
            if (gy + tileH < y + PICKER_H) hits.add(new Hit(gx, gy, tile, tileH, () -> {
                IcecoreSocial.send(friend.uuid, draft.trim(), gif.id);
                draft = "";
                closePicker();
                typing = "";
                chatScroll = 0.0F;
            }));
        }
        IcecoreMenuTheme.unclip();
    }

    private void pickerPanel(IcecoreMenuLayout layout, float x, float y, float w, int alpha) {
        layout.rect(x - 1.0F, y + 2.0F, w + 2.0F, PICKER_H, 10.0F, alpha(0x50000000, alpha));
        layout.rect(x, y, w, PICKER_H, 10.0F, alpha(0xFA161922, alpha));
        layout.glass(x, y, w, PICKER_H, 10.0F, 0.0F, 0, alpha);
        // A click on the panel's empty parts stays in the panel.
        hits.add(new Hit(x, y, w, PICKER_H, () -> { }));
    }

    private void insert(String emoji) {
        if (searching) {
            searching = false;
            typing = draft;
        }
        if (typing == null) typing = draft;
        if (typing.length() + emoji.length() <= 500) typing += emoji;
        draft = typing;
    }

    private void sendTyped(IcecoreSocial.Friend friend) {
        String text = (searching ? draft : typing == null ? draft : typing).trim();
        if (text.isEmpty()) return;
        IcecoreSocial.send(friend.uuid, text, null);
        draft = "";
        if (!searching) typing = "";
        chatScroll = 0.0F;
    }

    // ---- Pictures and text with emoji -------------------------------------------------------------------------------

    private void face(IcecoreMenuLayout layout, String uuid, String name, float x, float y, float size, int alpha) {
        int texture = IcecoreSocial.face(uuid);
        if (texture != 0) {
            layout.rect(x - 0.6F, y - 0.6F, size + 1.2F, size + 1.2F, size * 0.28F, alpha(0x40000000, alpha));
            IcecoreMenuTheme.drawImage(texture, layout.x(x), layout.y(y), layout.x(x + size), layout.y(y + size), alpha);
        } else {
            layout.rect(x, y, size, size, size * 0.28F, alpha(see(ICE_DEEP, 0x40), alpha));
            layout.centeredText(name.isEmpty() ? "?" : name.substring(0, 1).toUpperCase(), x + size / 2.0F, y + size / 2.0F, size * 0.45F, IcecoreMenuTheme.FONT_SEMIBOLD, alpha(ICE, alpha));
        }
    }

    private static void emojiImage(IcecoreMenuLayout layout, String emoji, float x, float y, float size, int alpha) {
        int texture = IcecoreSocial.emoji(emoji);
        if (texture != 0) IcecoreMenuTheme.drawImage(texture, layout.x(x), layout.y(y), layout.x(x + size), layout.y(y + size), alpha);
        else layout.rect(x + size * 0.2F, y + size * 0.2F, size * 0.6F, size * 0.6F, size * 0.3F, alpha(0x1AFFFFFF, alpha));
    }

    private static void gif(IcecoreMenuLayout layout, String url, float x, float y, float width, float height, int alpha, long now) {
        IcecoreSocial.Animation picture = IcecoreSocial.picture(url);
        layout.rect(x, y, width, height, 6.0F, alpha(0x18FFFFFF, alpha));
        if (picture == null) return;
        // Covers the tile, cut at its edges.
        float scale = Math.max(width / picture.width, height / picture.height);
        float drawW = picture.width * scale, drawH = picture.height * scale;
        layout.clip(x, y, width, height);
        IcecoreMenuTheme.drawImage(picture.frame(now), layout.x(x + (width - drawW) / 2.0F), layout.y(y + (height - drawH) / 2.0F), layout.x(x + (width + drawW) / 2.0F), layout.y(y + (height + drawH) / 2.0F), alpha);
        IcecoreMenuTheme.unclip();
    }

    private static float emojiSize() {
        return TEXT * 1.3F;
    }

    private static float pieceWidth(IcecoreMenuLayout layout, String piece) {
        return piece.startsWith("\u0000") ? emojiSize() + 0.8F : layout.textWidth(piece, TEXT, IcecoreMenuTheme.FONT_REGULAR);
    }

    private static float lineWidth(IcecoreMenuLayout layout, List<String> pieces) {
        float width = 0.0F;
        for (String piece : pieces) width += pieceWidth(layout, piece);
        return width;
    }

    /** Draws plain text and emoji pictures in one line; where it ends. */
    private static float drawLine(IcecoreMenuLayout layout, List<String> pieces, float x, float center, int colour, int alpha) {
        for (String piece : pieces) {
            if (piece.startsWith("\u0000")) {
                emojiImage(layout, piece.substring(1), x + 0.4F, center - emojiSize() / 2.0F - 0.3F, emojiSize(), alpha);
            } else {
                layout.text(piece, x, center, TEXT, IcecoreMenuTheme.FONT_REGULAR, alpha(colour, alpha));
            }
            x += pieceWidth(layout, piece);
        }
        return x;
    }

    /** Text broken into lines no wider than {@code width}, each line as plain pieces and emoji. */
    private static List<List<String>> lines(IcecoreMenuLayout layout, String text, float width) {
        List<List<String>> lines = new ArrayList<>();
        List<String> line = new ArrayList<>();
        float used = 0.0F;
        for (String paragraph : text.split("\n", -1)) {
            for (String piece : IcecoreSocial.pieces(paragraph)) {
                List<String> words = new ArrayList<>();
                if (piece.startsWith("\u0000")) words.add(piece);
                else {
                    // Words with the space after them, so lines break between words.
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
                    float size = pieceWidth(layout, word);
                    if (used + size > width && !line.isEmpty()) {
                        lines.add(line);
                        line = new ArrayList<>();
                        used = 0.0F;
                    }
                    // A word longer than the bubble is cut.
                    while (!word.startsWith("\u0000") && size > width && word.length() > 1) {
                        int cut = word.length();
                        while (cut > 1 && layout.textWidth(word.substring(0, cut), TEXT, IcecoreMenuTheme.FONT_REGULAR) > width) cut--;
                        line.add(word.substring(0, cut));
                        lines.add(line);
                        line = new ArrayList<>();
                        word = word.substring(cut);
                        size = pieceWidth(layout, word);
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

    private void wrapped(IcecoreMenuLayout layout, String text, float x, float y, float width, float size, int colour, int alpha) {
        StringBuilder line = new StringBuilder();
        float row = y;
        for (String word : text.split(" ")) {
            String next = line.length() == 0 ? word : line + " " + word;
            if (layout.textWidth(next, size, IcecoreMenuTheme.FONT_MEDIUM) > width && line.length() > 0) {
                layout.text(line.toString(), x, row, size, IcecoreMenuTheme.FONT_MEDIUM, alpha(colour, alpha));
                row += size * 1.45F;
                line = new StringBuilder(word);
            } else line = new StringBuilder(next);
        }
        if (line.length() > 0) layout.text(line.toString(), x, row, size, IcecoreMenuTheme.FONT_MEDIUM, alpha(colour, alpha));
    }

    // ---- Input -------------------------------------------------------------------------------------------------------

    @Override
    public boolean click(IcecoreMenuLayout layout, int mouseX, int mouseY, boolean rightButton) {
        if (rightButton) return false;
        for (int index = hits.size() - 1; index >= 0; index--) {
            Hit hit = hits.get(index);
            if (!layout.hit(mouseX, mouseY, hit.x, hit.y, hit.width, hit.height)) continue;
            hit.action.run();
            return true;
        }
        if (picker != NONE) closePicker();
        return false;
    }

    @Override
    public boolean scroll(double amount) {
        if (amount == 0.0) return false;
        int direction = amount > 0 ? -1 : 1;
        if (lastMouseX < CHAT_X) friendScroll = Math.max(0, friendScroll + direction);
        else if (picker != NONE) pickerScroll = Math.max(0, pickerScroll + direction);
        else chatScroll = Math.max(0.0F, chatScroll - direction * 24.0F);
        return true;
    }

    @Override
    public void finish() {
        // Leaving the page keeps the half-written message.
        if (typing != null && !searching) draft = typing;
        super.finish();
    }

    @Override
    public boolean key(boolean escape, boolean enter, boolean backspace) {
        if (typing == null) return false;
        if (escape) {
            if (picker != NONE) {
                closePicker();
                return true;
            }
            draft = typing;
            typing = null;
            return true;
        }
        if (enter) {
            if (searching) {
                gifQuery = typing.trim();
                pickerScroll = 0;
                IcecoreSocial.searchGifs(gifQuery);
                return true;
            }
            IcecoreSocial.Friend friend = current();
            if (friend != null) sendTyped(friend);
            return true;
        }
        if (backspace && !typing.isEmpty()) {
            // An emoji goes as a whole.
            List<String> pieces = IcecoreSocial.pieces(typing);
            String last = pieces.get(pieces.size() - 1);
            typing = last.startsWith("\u0000") ? typing.substring(0, typing.length() - (last.length() - 1)) : typing.substring(0, typing.length() - 1);
            if (!searching) draft = typing;
        }
        return true;
    }

    @Override
    public boolean typed(char character) {
        if (typing == null || character < 32 || character == 127) return false;
        if (typing.length() < (searching ? 100 : 500)) typing += character;
        if (!searching) draft = typing;
        return true;
    }

    @Override
    protected int rows() {
        return 0;
    }

    @Override
    protected void commit(String text) {
    }

    @Override
    protected boolean allowed(char character) {
        return true;
    }
}
