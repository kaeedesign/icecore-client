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
                if (path.equals("/api/look")) {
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
