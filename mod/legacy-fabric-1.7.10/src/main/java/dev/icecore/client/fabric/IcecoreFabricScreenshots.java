package dev.icecore.client.fabric;

import dev.icecore.client.media.IcecoreScreenshots;
import net.minecraft.client.MinecraftClient;
import net.minecraft.text.ClickEvent;
import net.minecraft.text.LiteralText;
import net.minecraft.text.Style;
import net.minecraft.text.Text;
import net.minecraft.text.TranslatableText;
import net.minecraft.util.Formatting;

import java.io.File;

/** Shows "Copy Screenshot" and "Check in Gallery" in the chat instead of the vanilla screenshot message. */
public final class IcecoreFabricScreenshots {
    /** The message to show for a finished screenshot: our buttons, or the given message if saving failed. */
    public static Text buttons(Text message) {
        if (!IcecoreScreenshots.available() || !(message instanceof TranslatableText)) return message;
        TranslatableText saved = (TranslatableText) message;
        if (!"screenshot.success".equals(saved.getKey())) return message;
        for (Object argument : saved.getArgs()) {
            if (!(argument instanceof Text)) continue;
            ClickEvent event = ((Text) argument).getStyle().getClickEvent();
            if (event == null || event.getAction() != net.minecraft.text.ClickEventAction.OPEN_FILE) continue;
            int id = IcecoreScreenshots.register(new File(event.getValue()));
            Text buttons = new LiteralText("");
            buttons.append(button("[Copy Screenshot]", Formatting.GREEN, IcecoreScreenshots.copyCommand(id)));
            buttons.append(" ");
            buttons.append(button("[Check in Gallery]", Formatting.BLUE, IcecoreScreenshots.openCommand(id)));
            return buttons;
        }
        return message;
    }

    public static boolean click(Text text) {
        ClickEvent event = text == null ? null : text.getStyle().getClickEvent();
        if (event == null || event.getAction() != net.minecraft.text.ClickEventAction.RUN_COMMAND) return false;
        return IcecoreScreenshots.handle(event.getValue(), new IcecoreScreenshots.Feedback() {
            @Override
            public void show(final String message) {
                final MinecraftClient client = MinecraftClient.getInstance();
                client.method_6635(new Runnable() {
                    @Override
                    public void run() {
                        client.inGameHud.getChatHud().addMessage(new LiteralText(message));
                    }
                });
            }
        });
    }

    private static Text button(String label, Formatting color, String command) {
        Text text = new LiteralText(label);
        text.setStyle(new Style().setFormatting(color).setClickEvent(new ClickEvent(net.minecraft.text.ClickEventAction.RUN_COMMAND, command)));
        return text;
    }

    private IcecoreFabricScreenshots() {
    }
}
