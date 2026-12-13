package dev.icecore.client;

import dev.icecore.client.media.IcecoreScreenshots;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.ChatLine;
import net.minecraft.client.gui.GuiChat;
import net.minecraft.client.gui.GuiNewChat;
import net.minecraft.event.ClickEvent;
import net.minecraft.util.ChatComponentText;
import net.minecraft.util.ChatComponentTranslation;
import net.minecraft.util.ChatStyle;
import net.minecraft.util.EnumChatFormatting;
import net.minecraft.util.IChatComponent;
import net.minecraftforge.client.event.GuiScreenEvent;
import net.minecraftforge.fml.common.eventhandler.SubscribeEvent;
import net.minecraftforge.fml.common.gameevent.TickEvent;
import net.minecraftforge.fml.relauncher.ReflectionHelper;
import org.lwjgl.input.Mouse;

import java.io.File;
import java.util.List;

/** Shows "Copy Screenshot" and "Check in Gallery" in the chat instead of the vanilla screenshot message. Forge 1.8.9 has no screenshot event. */
public final class IcecoreScreenshotButtons {
    private ChatLine newest;
    private boolean failed;

    @SubscribeEvent
    public void onClientTick(TickEvent.ClientTickEvent event) {
        Minecraft minecraft = Minecraft.getMinecraft();
        if (event.phase != TickEvent.Phase.END || failed || !IcecoreScreenshots.available() || minecraft.ingameGUI == null) return;
        try {
            GuiNewChat chat = minecraft.ingameGUI.getChatGUI();
            List<ChatLine> lines = ReflectionHelper.getPrivateValue(GuiNewChat.class, chat, "chatLines", "field_146252_h");
            ChatLine previous = newest;
            newest = lines.isEmpty() ? null : lines.get(0);
            // Lines are newest first, so everything above the last line seen is new.
            for (int index = 0; index < lines.size() && lines.get(index) != previous; index++) {
                IChatComponent buttons = buttons(lines.get(index).getChatComponent());
                if (buttons != null) {
                    lines.remove(index);
                    chat.refreshChat();
                    chat.printChatMessage(buttons);
                    newest = lines.isEmpty() ? null : lines.get(0);
                    return;
                }
            }
        } catch (RuntimeException exception) {
            failed = true;
            System.out.println("[ICECORE] screenshot buttons are off: " + exception);
        }
    }

    @SubscribeEvent
    public void onMouse(GuiScreenEvent.MouseInputEvent.Pre event) {
        if (!(event.gui instanceof GuiChat) || Mouse.getEventButton() != 0 || !Mouse.getEventButtonState()) return;
        final Minecraft minecraft = Minecraft.getMinecraft();
        IChatComponent component = minecraft.ingameGUI.getChatGUI().getChatComponent(Mouse.getX(), Mouse.getY());
        ClickEvent click = component == null ? null : component.getChatStyle().getChatClickEvent();
        if (click == null || click.getAction() != ClickEvent.Action.RUN_COMMAND) return;
        boolean ours = IcecoreScreenshots.handle(click.getValue(), new IcecoreScreenshots.Feedback() {
            @Override
            public void show(final String message) {
                minecraft.addScheduledTask(new Runnable() {
                    @Override
                    public void run() {
                        minecraft.ingameGUI.getChatGUI().printChatMessage(new ChatComponentText(message));
                    }
                });
            }
        });
        if (ours) event.setCanceled(true);
    }

    private static IChatComponent buttons(IChatComponent message) {
        if (!(message instanceof ChatComponentTranslation)) return null;
        ChatComponentTranslation saved = (ChatComponentTranslation) message;
        if (!"screenshot.success".equals(saved.getKey())) return null;
        for (Object argument : saved.getFormatArgs()) {
            if (!(argument instanceof IChatComponent)) continue;
            ClickEvent event = ((IChatComponent) argument).getChatStyle().getChatClickEvent();
            if (event == null || event.getAction() != ClickEvent.Action.OPEN_FILE) continue;
            int id = IcecoreScreenshots.register(new File(event.getValue()));
            IChatComponent buttons = new ChatComponentText("");
            buttons.appendSibling(button("[Copy Screenshot]", EnumChatFormatting.GREEN, IcecoreScreenshots.copyCommand(id)));
            buttons.appendText(" ");
            buttons.appendSibling(button("[Check in Gallery]", EnumChatFormatting.BLUE, IcecoreScreenshots.openCommand(id)));
            return buttons;
        }
        return null;
    }

    private static IChatComponent button(String label, EnumChatFormatting color, String command) {
        IChatComponent text = new ChatComponentText(label);
        text.setChatStyle(new ChatStyle().setColor(color).setChatClickEvent(new ClickEvent(ClickEvent.Action.RUN_COMMAND, command)));
        return text;
    }
}
