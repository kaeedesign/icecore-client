import com.sun.net.httpserver.HttpServer;

import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Base64;

/** Answers like the launcher does while a game runs, from the preview's data folder. Nothing leaves this PC. */
final class PreviewBridge {
    static void start(Path data) throws Exception {
        String token = "preview";
        HttpServer server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        System.setProperty("icecore.bridge", "http://127.0.0.1:" + server.getAddress().getPort());
        System.setProperty("icecore.bridgeToken", token);
        server.createContext("/", exchange -> {
            String path = exchange.getRequestURI().getPath(), body = "{\"error\":\"Not in the preview.\"}";
            int status = 404;
            try {
                if (path.equals("/api/social")) {
                    body = social(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
                    status = 200;
                } else if (path.equals("/api/look")) {
                    body = look(data);
                    status = 200;
                } else if (path.equals("/api/capes")) {
                    body = capes(data);
                    status = 200;
                } else if (path.equals("/api/capes/wear")) {
                    Thread.sleep(700);
                    String cape = value(exchange.getRequestURI().getRawQuery(), "id");
                    System.setProperty("preview.cape." + selected(data), cape.equals("none") ? "" : cape);
                    body = "{\"ok\":true}";
                    status = 200;
                } else if (path.equals("/api/skins")) {
                    body = skins(data);
                    status = 200;
                } else if (path.equals("/api/skins/update")) {
                    Thread.sleep(400);
                    String query = exchange.getRequestURI().getRawQuery(), id = value(query, "id"), cape = value(query, "cape");
                    System.setProperty("preview.cape." + id, cape.equals("none") ? "" : cape);
                    System.setProperty("preview.variant." + id, value(query, "variant"));
                    body = "{\"ok\":true}";
                    status = 200;
                }
            } catch (Exception error) {
                error.printStackTrace();
                status = 500;
            }
            byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(status, bytes.length);
            exchange.getResponseBody().write(bytes);
            exchange.close();
        });
        server.setExecutor(java.util.concurrent.Executors.newCachedThreadPool(task -> {
            Thread thread = new Thread(task);
            thread.setDaemon(true);
            return thread;
        }));
        server.start();
    }

    /** Made-up friends and a chat, so the Friends page can be looked at. */
    private static String social(String request) {
        long now = System.currentTimeMillis();
        if (request.contains("\"op\":\"friends\"")) return "{\"value\":{\"me\":{\"uuid\":\"00000000000000000000000000000001\",\"name\":\"Kae\"},\"hosting\":true,\"incoming\":1,\"requests\":[{\"uuid\":\"0000000000000000000000000000000e\",\"name\":\"Creeperka\"}],\"sent\":[{\"uuid\":\"0000000000000000000000000000000f\",\"name\":\"Notch\"}],\"friends\":["
            + "{\"uuid\":\"0000000000000000000000000000000a\",\"name\":\"Jeyie_\",\"online\":true,\"status\":\"online\",\"lastSeen\":null,\"activity\":{\"version\":\"1.21.1\",\"server\":\"hypixel.net\"},\"hosting\":null},"
            + "{\"uuid\":\"0000000000000000000000000000000b\",\"name\":\"Szymon\",\"online\":true,\"status\":\"away\",\"lastSeen\":null,\"activity\":null,\"hosting\":null},"
            + "{\"uuid\":\"0000000000000000000000000000000c\",\"name\":\"BlockQueen\",\"online\":true,\"status\":\"online\",\"lastSeen\":null,\"activity\":null,\"hosting\":{\"world\":\"Wyspa\",\"version\":\"1.21.4\"}},"
            + "{\"uuid\":\"0000000000000000000000000000000d\",\"name\":\"Mati\",\"online\":false,\"status\":\"offline\",\"lastSeen\":" + (now - 7200000L) + ",\"activity\":null,\"hosting\":null}]}}";
        if (request.contains("\"op\":\"messages\"")) return "{\"value\":{\"messages\":["
            + "{\"id\":1,\"mine\":false,\"text\":\"siema, wbijasz dzisiaj na serwer?\",\"gif\":null,\"voice\":null,\"created\":" + (now - 600000L) + "},"
            + "{\"id\":2,\"mine\":true,\"text\":\"jasne, za 10 minut \\ud83d\\ude0e\",\"gif\":null,\"voice\":null,\"created\":" + (now - 500000L) + "},"
            + "{\"id\":3,\"mine\":false,\"text\":\"\",\"gif\":null,\"voice\":{\"url\":\"v1\",\"seconds\":7},\"created\":" + (now - 400000L) + "},"
            + "{\"id\":4,\"mine\":false,\"text\":\"zbudowalem baze przy spawnie, a obok farme zelaza. chodz zobaczyc jak bedziesz mial chwile, jest naprawde duza\",\"gif\":null,\"voice\":null,\"created\":" + (now - 390000L) + "},"
            + "{\"id\":5,\"mine\":true,\"text\":\"o kurde nice \\ud83d\\udd25\\ud83d\\udd25\",\"gif\":null,\"voice\":null,\"created\":" + (now - 60000L) + "}]}}";
        if (request.contains("\"op\":\"emojiList\"")) return "{\"value\":{\"categories\":[{\"id\":\"s\",\"label\":\"Smileys\",\"items\":[{\"emoji\":\"\\ud83d\\ude00\"},{\"emoji\":\"\\ud83d\\ude0e\"},{\"emoji\":\"\\ud83d\\udd25\"}]}]}}";
        if (request.contains("\"op\":\"emoji\"") || request.contains("\"op\":\"face\"")) return "{\"value\":{\"emoji\":{},\"png\":\"\"}}";
        return "{\"value\":{\"ok\":true,\"gifs\":[]}}";
    }

    private static String value(String query, String name) {
        for (String part : query.split("&")) if (part.startsWith(name + "=")) return URLDecoder.decode(part.substring(name.length() + 1), StandardCharsets.UTF_8);
        return "";
    }

    private static String selected(Path data) throws Exception {
        String chosen = "";
        for (String line : Files.readAllLines(data.resolve("library.tsv"))) {
            String[] part = line.split("\t", -1);
            if (part[0].equals("skin") && part[5].equals("true")) chosen = part[1];
        }
        return System.getProperty("preview.selected", chosen);
    }

    private static String skins(Path data) throws Exception {
        StringBuilder skins = new StringBuilder();
        String selected = selected(data);
        for (String line : Files.readAllLines(data.resolve("library.tsv"))) {
            String[] part = line.split("\t", -1);
            if (!part[0].equals("skin")) continue;
            if (skins.length() > 0) skins.append(',');
            skins.append("{\"id\":\"").append(part[1]).append("\",\"name\":\"").append(part[2]).append("\",\"variant\":\"").append(System.getProperty("preview.variant." + part[1], part[3]))
                .append("\",\"capeId\":\"").append(System.getProperty("preview.cape." + part[1], part[4])).append("\",\"selected\":").append(part[1].equals(selected))
                .append(",\"image\":\"").append(picture(data.resolve("skin-" + part[1] + ".png"))).append("\"}");
        }
        return "{\"skins\":[" + skins + "]}";
    }

    private static String look(Path data) throws Exception {
        for (String line : Files.readAllLines(data.resolve("library.tsv"))) {
            String[] part = line.split("\t", -1);
            if (part[0].equals("look")) return "{\"accent\":\"" + part[1] + "\",\"glowLeft\":\"" + part[2] + "\",\"glowRight\":\"" + part[3] + "\",\"background\":\"" + part[4] + "\"}";
        }
        return "{}";
    }

    private static String picture(Path file) throws Exception {
        return "data:image/png;base64," + Base64.getEncoder().encodeToString(Files.readAllBytes(file));
    }

    private static String capes(Path data) throws Exception {
        StringBuilder capes = new StringBuilder();
        String skin = "", active = "";
        boolean slim = false;
        String selected = selected(data);
        for (String line : Files.readAllLines(data.resolve("library.tsv"))) {
            String[] part = line.split("\t", -1);
            if (part[0].equals("skin") && part[1].equals(selected)) {
                skin = picture(data.resolve("skin-" + part[1] + ".png"));
                slim = System.getProperty("preview.variant." + part[1], part[3]).equals("slim");
                active = System.getProperty("preview.cape." + part[1], part[4]);
            } else if (part[0].equals("cape")) {
                if (capes.length() > 0) capes.append(',');
                capes.append("{\"id\":\"").append(part[3]).append("\",\"name\":\"").append(part[2]).append("\",\"image\":\"").append(picture(data.resolve("cape-" + part[1] + ".png"))).append("\"}");
            }
        }
        return "{\"skin\":\"" + skin + "\",\"slim\":" + slim + ",\"active\":\"" + active + "\",\"capes\":[" + capes + "]}";
    }
}
