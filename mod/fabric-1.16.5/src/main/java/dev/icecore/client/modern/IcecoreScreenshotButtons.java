package dev.icecore.client.modern;

import dev.icecore.client.media.IcecoreScreenshots;
import net.minecraft.ChatFormatting;
import net.minecraft.client.Minecraft;
import net.minecraft.network.chat.ClickEvent;
import net.minecraft.network.chat.Component;
import net.minecraft.network.chat.TranslatableComponent;

import java.io.File;
import java.util.function.Consumer;

/** Shows "Copy Screenshot" and "Check in Gallery" in the chat instead of the vanilla screenshot message. */
public final class IcecoreScreenshotButtons {
    private static volatile Consumer<Component> chat;

    public static Consumer<Component> wrap(Consumer<Component> original) {
        if (!IcecoreScreenshots.available()) return original;
        return message -> {
            File file = file(message);
            if (file == null) {
                original.accept(message);
                return;
            }
            chat = original;
            int id = IcecoreScreenshots.register(file);
            original.accept(new net.minecraft.network.chat.TextComponent("")
                .append(button("[Copy Screenshot]", ChatFormatting.GREEN, IcecoreScreenshots.copyCommand(id)))
                .append(" ")
                .append(button("[Check in Gallery]", ChatFormatting.BLUE, IcecoreScreenshots.openCommand(id))));
        };
    }

    public static boolean handle(String command) {
        return IcecoreScreenshots.handle(command, text -> {
            Consumer<Component> target = chat;
            if (target != null) Minecraft.getInstance().execute(() -> target.accept(new net.minecraft.network.chat.TextComponent(text).withStyle(ChatFormatting.GRAY)));
        });
    }

    private static Component button(String label, ChatFormatting color, String command) {
        return new net.minecraft.network.chat.TextComponent(label).withStyle(style -> style
            .withColor(color)
            .withClickEvent(new ClickEvent(ClickEvent.Action.RUN_COMMAND, command)));
    }

    /** The vanilla message links to the saved file; other messages (such as a failure) have no such link. */
    private static File file(Component message) {
        if (!(message instanceof TranslatableComponent)) return null;
        TranslatableComponent contents = (TranslatableComponent) message;
        if (!"screenshot.success".equals(contents.getKey())) return null;
        for (Object argument : contents.getArgs()) {
            if (!(argument instanceof Component)) continue;
            Component component = (Component) argument;
            ClickEvent event = component.getStyle().getClickEvent();
            if (event != null && event.getAction() == ClickEvent.Action.OPEN_FILE) return new File(event.getValue());
        }
        return null;
    }

    private IcecoreScreenshotButtons() {
    }
}
