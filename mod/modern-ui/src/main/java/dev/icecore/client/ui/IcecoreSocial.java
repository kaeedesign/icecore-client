package dev.icecore.client.ui;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import dev.icecore.client.media.IcecoreGameLink;

import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.metadata.IIOMetadata;
import javax.imageio.stream.ImageInputStream;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Friends, chats, GIFs, emoji and voice messages for the Friends page. Everything goes through the launcher, which is
 * signed in and owns the microphone; the game only draws. Requests run on their own threads, never on the game's.
 */
final class IcecoreSocial {
    static final class Friend {
        final String uuid, name, status, playing, hosting;
        final boolean online;
        final long lastSeen;

        Friend(JsonObject json) {
            uuid = text(json, "uuid");
            name = text(json, "name");
            status = text(json, "status");
            online = json.has("online") && json.get("online").getAsBoolean();
            lastSeen = json.has("lastSeen") && json.get("lastSeen").isJsonPrimitive() ? json.get("lastSeen").getAsLong() : 0L;
            JsonElement activity = json.get("activity");
            String what = "";
            if (activity != null && activity.isJsonObject()) {
                String server = text(activity.getAsJsonObject(), "server");
                what = !server.isEmpty() ? server : "Minecraft " + text(activity.getAsJsonObject(), "version");
            }
            playing = what;
            JsonElement host = json.get("hosting");
            hosting = host != null && host.isJsonObject() ? text(host.getAsJsonObject(), "world") : "";
        }
    }

    static final class Message {
        final long id, created;
        final boolean mine;
        final String text, gif, voice;
        final int seconds;

        Message(JsonObject json) {
            id = json.get("id").getAsLong();
            created = json.has("created") ? json.get("created").getAsLong() : 0L;
            mine = json.has("mine") && json.get("mine").getAsBoolean();
            text = text(json, "text");
            gif = text(json, "gif");
            JsonElement note = json.get("voice");
            voice = note != null && note.isJsonObject() ? text(note.getAsJsonObject(), "url") : "";
            seconds = note != null && note.isJsonObject() && note.getAsJsonObject().has("seconds") ? note.getAsJsonObject().get("seconds").getAsInt() : 0;
        }
    }

    static final class Gif {
        final String id, url;

        Gif(String id, String url) {
            this.id = id;
            this.url = url;
        }
    }

    /** An animated picture: one texture per frame, and when each frame ends (milliseconds into the loop). */
    static final class Animation {
        final int[] textures;
        final int[] ends;
        final int width, height;

        Animation(int[] textures, int[] ends, int width, int height) {
            this.textures = textures;
            this.ends = ends;
            this.width = width;
            this.height = height;
        }

        int frame(long now) {
            int total = ends[ends.length - 1];
            if (total <= 0 || textures.length == 1) return textures[0];
            long at = now % total;
            for (int index = 0; index < ends.length; index++) if (at < ends[index]) return textures[index];
            return textures[textures.length - 1];
        }
    }

    /** A player in a friend request: someone who asked, or someone the player asked. */
    static final class Person {
        final String uuid, name;

        Person(JsonObject json) {
            uuid = text(json, "uuid");
            name = text(json, "name");
        }
    }

    static final class Category {
        final String label;
        final List<String> emoji;

        Category(String label, List<String> emoji) {
            this.label = label;
            this.emoji = emoji;
        }
    }

    static volatile List<Friend> friends = Collections.emptyList();
    static volatile boolean hosting;
    static volatile int incoming;
    static volatile List<Person> requests = Collections.emptyList();
    static volatile List<Person> sent = Collections.emptyList();
    /** What happened after "Add player": good or bad. */
    static volatile String addNote = "";
    static volatile boolean addGood;
    static volatile boolean adding;
    static volatile boolean loaded;
    static volatile String problem = "";
    static volatile List<Message> messages = Collections.emptyList();
    static volatile String chatWith = "";
    static volatile boolean chatLoaded;
    static volatile List<Gif> gifs = Collections.emptyList();
    static volatile boolean gifsLoading;
    static volatile List<Category> categories = Collections.emptyList();
    /** A short note under the composer: an error or what just happened. */
    static volatile String note = "";
    static volatile long noteAt;

    private static final Map<String, Integer> FACES = new ConcurrentHashMap<>();
    private static final Map<String, Integer> EMOJI = new ConcurrentHashMap<>();
    private static final Map<String, Animation> PICTURES = new ConcurrentHashMap<>();
    private static final Set<String> ASKED = ConcurrentHashMap.newKeySet();
    private static final Set<String> RUNNING = ConcurrentHashMap.newKeySet();
    private static final Pattern GIPHY = Pattern.compile("https://media\\d?\\.giphy\\.com/media/(?:v1\\.[^/]+/)?([A-Za-z0-9]+)/");

    private IcecoreSocial() {
    }

    static String text(JsonObject json, String key) {
        return json.has(key) && json.get(key).isJsonPrimitive() ? json.get(key).getAsString() : "";
    }

    static void say(String text) {
        note = text;
        noteAt = System.currentTimeMillis();
    }

    /** Runs a request on its own thread, once at a time for each name. */
    private static void background(String name, Runnable task) {
        if (!RUNNING.add(name)) return;
        Thread thread = new Thread(() -> {
            try {
                task.run();
            } finally {
                RUNNING.remove(name);
            }
        }, "ICECORE friends " + name);
        thread.setDaemon(true);
        thread.start();
    }

    /** Asks the launcher; the answer's "value", or an IOException with the launcher's words. */
    private static JsonElement ask(String op, JsonObject args) throws IOException {
        String[] link = IcecoreGameLink.endpoint();
        if (link[0].isEmpty()) throw new IOException("Start the game from ICECORE Client to use friends.");
        args.addProperty("op", op);
        HttpURLConnection connection;
        try {
            connection = (HttpURLConnection) new URL(link[0] + "/api/social").openConnection();
        } catch (IOException error) {
            IcecoreGameLink.failed();
            throw error;
        }
        try {
            connection.setRequestMethod("POST");
            connection.setConnectTimeout(2000);
            connection.setReadTimeout(op.startsWith("voice") ? 90000 : 30000);
            connection.setRequestProperty("Authorization", "Bearer " + link[1]);
            connection.setRequestProperty("Content-Type", "application/json");
            connection.setDoOutput(true);
            try (OutputStream output = connection.getOutputStream()) {
                output.write(args.toString().getBytes(StandardCharsets.UTF_8));
            }
            int status = connection.getResponseCode();
            byte[] body = read(status >= 400 ? connection.getErrorStream() : connection.getInputStream(), 8 * 1024 * 1024);
            JsonObject answer;
            try {
                answer = new JsonParser().parse(new String(body, StandardCharsets.UTF_8)).getAsJsonObject();
            } catch (RuntimeException notJson) {
                answer = new JsonObject();
            }
            if (status == 200) return answer.get("value");
            String error = text(answer, "error");
            throw new IOException(error.isEmpty() ? "The launcher did not answer." : error);
        } catch (IOException error) {
            if (error.getMessage() == null || error.getMessage().contains("Connection refused")) {
                IcecoreGameLink.failed();
                throw new IOException("Open ICECORE Client to use friends.");
            }
            throw error;
        } finally {
            connection.disconnect();
        }
    }

    private static byte[] read(InputStream stream, int limit) throws IOException {
        if (stream == null) return new byte[0];
        try (InputStream input = stream; ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192];
            int count;
            while ((count = input.read(buffer)) != -1) {
                if (output.size() + count > limit) throw new IOException("Too large.");
                output.write(buffer, 0, count);
            }
            return output.toByteArray();
        }
    }

    static void refreshFriends() {
        background("list", () -> {
            try {
                JsonObject value = ask("friends", new JsonObject()).getAsJsonObject();
                List<Friend> list = new ArrayList<>();
                for (JsonElement entry : value.getAsJsonArray("friends")) list.add(new Friend(entry.getAsJsonObject()));
                // Playing first, then online, then by name: like the launcher.
                list.sort((left, right) -> {
                    int rank = rank(right) - rank(left);
                    return rank != 0 ? rank : left.name.compareToIgnoreCase(right.name);
                });
                hosting = value.has("hosting") && value.get("hosting").getAsBoolean();
                incoming = value.has("incoming") ? value.get("incoming").getAsInt() : 0;
                requests = people(value, "requests");
                sent = people(value, "sent");
                friends = list;
                problem = "";
            } catch (Throwable error) {
                problem = error.getMessage() == null ? "Friends could not be loaded." : error.getMessage();
            } finally {
                loaded = true;
            }
        });
    }

    private static List<Person> people(JsonObject value, String key) {
        List<Person> list = new ArrayList<>();
        JsonElement array = value.get(key);
        if (array != null && array.isJsonArray()) for (JsonElement entry : array.getAsJsonArray()) list.add(new Person(entry.getAsJsonObject()));
        return list;
    }

    /** "Add player": sends a friend request by Minecraft name. */
    static void add(final String name) {
        if (name.trim().isEmpty() || adding) return;
        adding = true;
        background("add", () -> {
            try {
                JsonObject args = new JsonObject();
                args.addProperty("name", name.trim());
                JsonElement value = ask("friendAdd", args);
                JsonObject answer = value != null && value.isJsonObject() ? value.getAsJsonObject() : new JsonObject();
                String who = text(answer, "name").isEmpty() ? name.trim() : text(answer, "name");
                addNote = "accepted".equals(text(answer, "state")) ? "You and " + who + " are friends now." : "Request sent to " + who;
                addGood = true;
            } catch (Throwable error) {
                addNote = error.getMessage() == null ? "That did not work." : error.getMessage();
                addGood = false;
            } finally {
                adding = false;
            }
            RUNNING.remove("list");
            refreshFriends();
        });
    }

    /** Accept, decline, remove or take back a request: friendAccept, friendDecline, friendRemove. */
    static void act(final String op, final String uuid, final String done) {
        background(op + uuid, () -> {
            try {
                JsonObject args = new JsonObject();
                args.addProperty("uuid", uuid);
                ask(op, args);
                if (!done.isEmpty()) say(done);
            } catch (Throwable error) {
                say(error.getMessage());
            }
            RUNNING.remove("list");
            refreshFriends();
        });
    }

    static void unsend(final long id) {
        background("unsend" + id, () -> {
            try {
                JsonObject args = new JsonObject();
                args.addProperty("id", id);
                ask("unsend", args);
            } catch (Throwable error) {
                say(error.getMessage());
            }
            RUNNING.remove("chat");
            refreshChat();
        });
    }

    private static int rank(Friend friend) {
        return (!friend.hosting.isEmpty() ? 4 : 0) + (friend.online && !friend.playing.isEmpty() ? 2 : 0) + (friend.online ? 1 : 0);
    }

    static void openChat(String uuid) {
        if (!uuid.equals(chatWith)) {
            chatWith = uuid;
            messages = Collections.emptyList();
            chatLoaded = false;
        }
        refreshChat();
    }

    static void refreshChat() {
        final String uuid = chatWith;
        if (uuid.isEmpty()) return;
        background("chat", () -> {
            try {
                JsonObject args = new JsonObject();
                args.addProperty("uuid", uuid);
                JsonArray list = ask("messages", args).getAsJsonObject().getAsJsonArray("messages");
                List<Message> result = new ArrayList<>();
                for (JsonElement entry : list) result.add(new Message(entry.getAsJsonObject()));
                if (uuid.equals(chatWith)) {
                    messages = result;
                    chatLoaded = true;
                }
            } catch (Throwable error) {
                if (uuid.equals(chatWith)) {
                    chatLoaded = true;
                    say(error.getMessage());
                }
            }
        });
    }

    static void send(final String uuid, final String text, final String gif) {
        background("send", () -> {
            try {
                JsonObject args = new JsonObject();
                args.addProperty("uuid", uuid);
                args.addProperty("text", text);
                if (gif != null) args.addProperty("gif", gif);
                ask("send", args);
            } catch (Throwable error) {
                say(error.getMessage());
            }
            RUNNING.remove("chat");
            refreshChat();
        });
    }

    static void invite(final Friend friend) {
        background("invite", () -> {
            try {
                JsonObject args = new JsonObject();
                args.addProperty("uuid", friend.uuid);
                ask("invite", args);
                say(friend.name + " got your invite.");
            } catch (Throwable error) {
                say(error.getMessage());
            }
        });
    }

    static volatile boolean recording;
    static volatile long recordingSince;

    static void startVoice(final String uuid) {
        if (recording) return;
        recording = true;
        recordingSince = System.currentTimeMillis();
        background("voice", () -> {
            try {
                JsonObject args = new JsonObject();
                args.addProperty("uuid", uuid);
                ask("voiceStart", args);
            } catch (Throwable error) {
                recording = false;
                say(error.getMessage());
            }
        });
    }

    static void stopVoice(final boolean cancel) {
        if (!recording) return;
        recording = false;
        Thread thread = new Thread(() -> {
            try {
                JsonObject args = new JsonObject();
                args.addProperty("cancel", cancel);
                JsonElement value = ask("voiceStop", args);
                if (!cancel && value != null && value.isJsonObject() && value.getAsJsonObject().get("sent").getAsBoolean()) {
                    RUNNING.remove("chat");
                    refreshChat();
                }
                if (cancel) say("Voice message cancelled.");
            } catch (Throwable error) {
                say(error.getMessage());
            }
        }, "ICECORE friends voice stop");
        thread.setDaemon(true);
        thread.start();
    }

    static volatile String playingVoice = "";
    static volatile long playingSince;

    static void playVoice(final String url, final int seconds) {
        final boolean stop = url.equals(playingVoice) && System.currentTimeMillis() - playingSince < seconds * 1000L + 500L;
        playingVoice = stop ? "" : url;
        playingSince = System.currentTimeMillis();
        background("play", () -> {
            try {
                JsonObject args = new JsonObject();
                args.addProperty("url", url);
                if (stop) args.addProperty("stop", true);
                ask("voicePlay", args);
            } catch (Throwable error) {
                playingVoice = "";
                say(error.getMessage());
            }
        });
    }

    static void searchGifs(final String query) {
        gifsLoading = true;
        background("gifs", () -> {
            try {
                JsonObject args = new JsonObject();
                args.addProperty("q", query);
                args.addProperty("offset", 0);
                JsonArray list = ask("gifs", args).getAsJsonObject().getAsJsonArray("gifs");
                List<Gif> result = new ArrayList<>();
                for (JsonElement entry : list) {
                    JsonObject gif = entry.getAsJsonObject();
                    String id = text(gif, "id");
                    if (!id.isEmpty()) result.add(new Gif(id, small(id)));
                }
                gifs = result;
            } catch (Throwable error) {
                gifs = Collections.emptyList();
                say(error.getMessage());
            } finally {
                gifsLoading = false;
            }
        });
    }

    /** The small GIF Giphy keeps of every picture: Java reads GIF, not the WebP the launcher shows. */
    private static String small(String id) {
        return "https://media.giphy.com/media/" + id + "/200w.gif";
    }

    static String smallOf(String url) {
        Matcher matcher = GIPHY.matcher(url);
        return matcher.find() ? small(matcher.group(1)) : url;
    }

    static void loadEmojiList() {
        if (!categories.isEmpty()) return;
        background("emojiList", () -> {
            try {
                List<Category> result = new ArrayList<>();
                for (JsonElement entry : ask("emojiList", new JsonObject()).getAsJsonObject().getAsJsonArray("categories")) {
                    JsonObject category = entry.getAsJsonObject();
                    List<String> list = new ArrayList<>();
                    for (JsonElement item : category.getAsJsonArray("items")) list.add(text(item.getAsJsonObject(), "emoji"));
                    result.add(new Category(text(category, "label"), list));
                }
                categories = result;
            } catch (Throwable error) {
                say(error.getMessage());
            }
        });
    }

    /** When the last sound was asked for. */
    static volatile long soundAt;

    /** Plays one of the launcher's friends sounds (the launcher plays it, so it sounds the same). */
    static void sound(String name, boolean opening) {
        soundAt = System.nanoTime();
        background("sound", () -> {
            try {
                JsonObject args = new JsonObject();
                args.addProperty("name", name);
                args.addProperty("opening", opening);
                ask("sound", args);
            } catch (Throwable ignored) {
                // Silent then.
            }
        });
    }

    private static final Map<String, Long> FACE_FAILED = new ConcurrentHashMap<>();

    // ---- Pictures --------------------------------------------------------------------------------------------------

    /** A friend's face, or 0 while it loads. */
    static int face(final String uuid) {
        Integer texture = FACES.get(uuid);
        if (texture != null) return texture;
        // A face that did not come is asked for again after half a minute.
        Long failed = FACE_FAILED.get(uuid);
        if (failed != null && System.currentTimeMillis() - failed > 30000L) {
            FACE_FAILED.remove(uuid);
            ASKED.remove("face:" + uuid);
        }
        if (ASKED.add("face:" + uuid)) {
            background("face:" + uuid, () -> {
                try {
                    JsonObject args = new JsonObject();
                    args.addProperty("uuid", uuid);
                    String png = text(ask("face", args).getAsJsonObject(), "png");
                    if (!png.isEmpty()) FACES.put(uuid, IcecoreMenuTheme.uploadImage(ImageIO.read(new ByteArrayInputStream(Base64.getDecoder().decode(png)))));
                    else FACE_FAILED.put(uuid, System.currentTimeMillis());
                } catch (Throwable ignored) {
                    // The first letter stays for now.
                    FACE_FAILED.put(uuid, System.currentTimeMillis());
                }
            });
        }
        return 0;
    }

    private static final List<String> WANTED = Collections.synchronizedList(new ArrayList<>());

    /** An emoji as a colour picture, or 0 while it loads (asked together, many at once). */
    static int emoji(String emoji) {
        Integer texture = EMOJI.get(emoji);
        if (texture != null) return texture;
        if (ASKED.add("emoji:" + emoji)) {
            WANTED.add(emoji);
            background("emoji", IcecoreSocial::fetchEmoji);
        }
        return 0;
    }

    private static void fetchEmoji() {
        while (true) {
            List<String> batch;
            synchronized (WANTED) {
                if (WANTED.isEmpty()) return;
                batch = new ArrayList<>(WANTED.subList(0, Math.min(80, WANTED.size())));
                WANTED.subList(0, batch.size()).clear();
            }
            try {
                JsonObject args = new JsonObject();
                JsonArray list = new JsonArray();
                for (String item : batch) list.add(item);
                args.add("list", list);
                JsonObject result = ask("emoji", args).getAsJsonObject().getAsJsonObject("emoji");
                for (Map.Entry<String, JsonElement> entry : result.entrySet()) {
                    BufferedImage image = ImageIO.read(new ByteArrayInputStream(Base64.getDecoder().decode(entry.getValue().getAsString())));
                    if (image != null) EMOJI.put(entry.getKey(), IcecoreMenuTheme.uploadImage(image));
                }
            } catch (Throwable error) {
                // Asked again the next time it is drawn.
                for (String item : batch) ASKED.remove("emoji:" + item);
                return;
            }
        }
    }

    /** An animated GIF from Giphy, or null while it loads. */
    static Animation picture(final String url) {
        Animation animation = PICTURES.get(url);
        if (animation != null) return animation;
        if (PICTURES.size() > 120) return null;
        if (ASKED.add("gif:" + url)) {
            Thread thread = new Thread(() -> {
                try {
                    Animation loaded = decode(download(url));
                    if (loaded != null) PICTURES.put(url, loaded);
                } catch (Throwable ignored) {
                    // Shown as an empty frame.
                }
            }, "ICECORE friends gif");
            thread.setDaemon(true);
            thread.start();
        }
        return null;
    }

    private static byte[] download(String url) throws IOException {
        if (!url.startsWith("https://media")) throw new IOException("Not a GIF address.");
        HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
        try {
            connection.setConnectTimeout(4000);
            connection.setReadTimeout(15000);
            connection.setRequestProperty("User-Agent", "ICECORE Client");
            return read(connection.getInputStream(), 6 * 1024 * 1024);
        } finally {
            connection.disconnect();
        }
    }

    /** Every frame of a GIF, drawn over the ones before as GIFs are, made small enough for a chat. */
    private static Animation decode(byte[] bytes) throws IOException {
        try (ImageInputStream input = ImageIO.createImageInputStream(new ByteArrayInputStream(bytes))) {
            ImageReader reader = ImageIO.getImageReadersByFormatName("gif").next();
            reader.setInput(input, false);
            int count = Math.min(80, reader.getNumImages(true));
            int width = 0, height = 0;
            IIOMetadata stream = reader.getStreamMetadata();
            if (stream != null) {
                org.w3c.dom.Node screen = child(stream.getAsTree("javax_imageio_gif_stream_1.0"), "LogicalScreenDescriptor");
                if (screen != null) {
                    width = number(screen, "logicalScreenWidth");
                    height = number(screen, "logicalScreenHeight");
                }
            }
            BufferedImage first = reader.read(0);
            if (width <= 0 || height <= 0) {
                width = first.getWidth();
                height = first.getHeight();
            }
            float shrink = Math.min(1.0F, 160.0F / Math.max(width, height));
            int outWidth = Math.max(1, Math.round(width * shrink)), outHeight = Math.max(1, Math.round(height * shrink));
            BufferedImage canvas = new BufferedImage(width, height, BufferedImage.TYPE_INT_ARGB);
            int[] textures = new int[count];
            int[] ends = new int[count];
            int time = 0;
            for (int index = 0; index < count; index++) {
                BufferedImage frame = index == 0 ? first : reader.read(index);
                org.w3c.dom.Node tree = reader.getImageMetadata(index).getAsTree("javax_imageio_gif_image_1.0");
                org.w3c.dom.Node place = child(tree, "ImageDescriptor");
                org.w3c.dom.Node control = child(tree, "GraphicControlExtension");
                int x = place == null ? 0 : number(place, "imageLeftPosition"), y = place == null ? 0 : number(place, "imageTopPosition");
                String disposal = control == null ? "none" : attribute(control, "disposalMethod");
                int delay = control == null ? 10 : number(control, "delayTime");
                BufferedImage before = "restoreToPrevious".equals(disposal) ? copy(canvas) : null;
                Graphics2D graphics = canvas.createGraphics();
                graphics.drawImage(frame, x, y, null);
                graphics.dispose();
                BufferedImage shown = new BufferedImage(outWidth, outHeight, BufferedImage.TYPE_INT_ARGB);
                Graphics2D small = shown.createGraphics();
                small.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
                small.drawImage(canvas, 0, 0, outWidth, outHeight, null);
                small.dispose();
                textures[index] = IcecoreMenuTheme.uploadImage(shown);
                // Browsers treat a delay under 2 hundredths as 10.
                time += (delay < 2 ? 10 : delay) * 10;
                ends[index] = time;
                if ("restoreToBackgroundColor".equals(disposal)) {
                    Graphics2D clear = canvas.createGraphics();
                    clear.setComposite(java.awt.AlphaComposite.Clear);
                    clear.fillRect(x, y, frame.getWidth(), frame.getHeight());
                    clear.dispose();
                } else if (before != null) {
                    canvas = before;
                }
            }
            reader.dispose();
            return new Animation(textures, ends, outWidth, outHeight);
        }
    }

    private static BufferedImage copy(BufferedImage image) {
        BufferedImage result = new BufferedImage(image.getWidth(), image.getHeight(), BufferedImage.TYPE_INT_ARGB);
        Graphics2D graphics = result.createGraphics();
        graphics.drawImage(image, 0, 0, null);
        graphics.dispose();
        return result;
    }

    private static org.w3c.dom.Node child(org.w3c.dom.Node parent, String name) {
        for (org.w3c.dom.Node node = parent.getFirstChild(); node != null; node = node.getNextSibling()) if (name.equals(node.getNodeName())) return node;
        return null;
    }

    private static String attribute(org.w3c.dom.Node node, String name) {
        org.w3c.dom.Node value = node.getAttributes().getNamedItem(name);
        return value == null ? "" : value.getNodeValue();
    }

    private static int number(org.w3c.dom.Node node, String name) {
        try {
            return Integer.parseInt(attribute(node, name));
        } catch (NumberFormatException error) {
            return 0;
        }
    }

    // ---- Emoji in text -----------------------------------------------------------------------------------------------

    /** Text cut into plain words and emoji, so emoji can be drawn as pictures between the letters. */
    static List<String> pieces(String text) {
        List<String> result = new ArrayList<>();
        StringBuilder plain = new StringBuilder();
        int index = 0;
        while (index < text.length()) {
            int point = text.codePointAt(index);
            if (isEmoji(point)) {
                if (plain.length() > 0) {
                    result.add(plain.toString());
                    plain.setLength(0);
                }
                int end = index + Character.charCount(point);
                // Flags are two letters; skin tones, the colour sign, keycaps and joined emoji belong to the one before.
                if (point >= 0x1F1E6 && point <= 0x1F1FF && end < text.length() && text.codePointAt(end) >= 0x1F1E6 && text.codePointAt(end) <= 0x1F1FF) end += 2;
                while (end < text.length()) {
                    int next = text.codePointAt(end);
                    if (next == 0xFE0F || next == 0x20E3 || next >= 0x1F3FB && next <= 0x1F3FF) end += Character.charCount(next);
                    else if (next == 0x200D && end + 1 < text.length()) {
                        end += 1;
                        end += Character.charCount(text.codePointAt(end));
                    } else break;
                }
                result.add("\u0000" + text.substring(index, end));
                index = end;
            } else {
                plain.appendCodePoint(point);
                index += Character.charCount(point);
            }
        }
        if (plain.length() > 0) result.add(plain.toString());
        return result;
    }

    private static boolean isEmoji(int point) {
        return point >= 0x1F000 && point <= 0x1FAFF || point >= 0x2600 && point <= 0x27BF || point >= 0x2B00 && point <= 0x2BFF
            || point == 0x203C || point == 0x2049 || point >= 0x2190 && point <= 0x21FF || point >= 0x2300 && point <= 0x23FF
            || point == 0x00A9 || point == 0x00AE || point == 0x2122 || point >= 0x25A0 && point <= 0x25FF;
    }

}
