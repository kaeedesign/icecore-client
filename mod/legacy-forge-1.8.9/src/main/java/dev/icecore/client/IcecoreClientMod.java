package dev.icecore.client;

import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.ScaledResolution;
import net.minecraft.client.renderer.entity.RenderManager;
import net.minecraft.client.settings.KeyBinding;
import net.minecraft.entity.Entity;
import net.minecraftforge.client.event.RenderGameOverlayEvent;
import net.minecraftforge.client.event.RenderWorldLastEvent;
import dev.icecore.client.media.IcecoreLyricsRenderer;
import dev.icecore.client.media.IcecoreLyricsStyle;
import dev.icecore.client.media.IcecoreMedia;
import dev.icecore.client.mods.IcecoreHud;
import dev.icecore.client.mods.IcecoreLegacyKeys;
import dev.icecore.client.mods.IcecoreLegacyPost;
import dev.icecore.client.mods.IcecoreLegacyWorld;
import dev.icecore.client.mods.IcecoreWaypoints;
import dev.icecore.client.mods.IcecoreModScreens;
import dev.icecore.client.mods.IcecoreYourMods;
import dev.icecore.client.ui.IcecoreHands;
import net.minecraftforge.common.MinecraftForge;
import net.minecraftforge.fml.client.registry.ClientRegistry;
import net.minecraftforge.fml.common.Mod;
import net.minecraftforge.fml.common.FMLCommonHandler;
import net.minecraftforge.fml.common.event.FMLInitializationEvent;
import net.minecraftforge.fml.common.eventhandler.SubscribeEvent;
import net.minecraftforge.fml.common.gameevent.TickEvent;
import net.minecraftforge.fml.client.FMLClientHandler;
import net.minecraftforge.fml.client.IModGuiFactory;
import net.minecraftforge.fml.common.Loader;
import net.minecraftforge.fml.common.ModContainer;
import net.minecraft.client.gui.GuiScreen;
import org.lwjgl.input.Keyboard;

@Mod(modid = IcecoreClientMod.MOD_ID, name = "ICECORE Client", version = IcecoreClientMod.VERSION, clientSideOnly = true)
public final class IcecoreClientMod {
    public static final String MOD_ID = "icecore_client";
    public static final String VERSION = "0.1.0";

    private static final KeyBinding OPEN_MENU = new KeyBinding(
        "key.icecore.open_menu",
        Keyboard.KEY_RSHIFT,
        "key.categories.icecore"
    );
    private boolean openKeyWasDown;

    @Mod.EventHandler
    public void initialize(FMLInitializationEvent event) {
        IcecoreSettings.load();
        IcecoreLyricsStyle.load(new java.io.File(Minecraft.getMinecraft().mcDataDir, "config"));
        IcecoreHands.offHand = false;
        IcecoreHands.load(new java.io.File(Minecraft.getMinecraft().mcDataDir, "config"));
        ClientRegistry.registerKeyBinding(OPEN_MENU);
        OPEN_MENU.setKeyCode(IcecoreLegacyKeys.binding(menuKeyCode()));
        KeyBinding.resetKeyBindingArrayAndHash();
        MinecraftForge.EVENT_BUS.register(this);
        FMLCommonHandler.instance().bus().register(this);
        MinecraftForge.EVENT_BUS.register(new IcecoreScreenshotButtons());
        dev.icecore.client.mods.IcecoreMods.load(new java.io.File(Minecraft.getMinecraft().mcDataDir, "config"));
        IcecoreHud.install(new IcecoreGame());
        IcecoreYourMods.install(IcecoreClientMod::listMods);
        MinecraftForge.EVENT_BUS.register(new IcecoreModEvents());
    }

    @SubscribeEvent
    public void onClientTick(TickEvent.ClientTickEvent event) {
        if (event.phase != TickEvent.Phase.END) return;
        IcecoreMedia.tick();
        IcecoreHandRenderer.install();
        boolean keyDown = IcecoreLegacyKeys.down(menuKeyCode());
        if (!keyDown) {
            openKeyWasDown = false;
            return;
        }
        if (openKeyWasDown) return;
        openKeyWasDown = true;
        if (IcecoreMenuScreen.capturingKey) return;
        if (Minecraft.getMinecraft().currentScreen instanceof IcecoreMenuScreen && ((IcecoreMenuScreen) Minecraft.getMinecraft().currentScreen).wantsText()) return;
        if (!IcecoreSettings.clientMenuEnabled
            && !Keyboard.isKeyDown(Keyboard.KEY_LCONTROL)
            && !Keyboard.isKeyDown(Keyboard.KEY_RCONTROL)) return;

        Minecraft minecraft = Minecraft.getMinecraft();
        if (minecraft.currentScreen instanceof IcecoreMenuScreen) {
            minecraft.displayGuiScreen(null);
        } else {
            minecraft.displayGuiScreen(new IcecoreMenuScreen());
            if (minecraft.thePlayer != null) minecraft.thePlayer.playSound("random.click", 0.65F, 1.15F);
        }
    }

    @SubscribeEvent
    public void onRenderWorld(RenderWorldLastEvent event) {
        Minecraft minecraft = Minecraft.getMinecraft();
        Entity viewer = minecraft.thePlayer;
        if (viewer == null) return;
        if (minecraft.gameSettings.hideGUI) {
            // Without a HUD there is no later moment to draw over the world.
            if (minecraft.currentScreen == null) IcecoreLegacyPost.render(minecraft.displayWidth, minecraft.displayHeight, false, minecraft.thePlayer.rotationYaw, minecraft.thePlayer.rotationPitch, minecraft.gameSettings.fovSetting);
            return;
        }
        float partial = event.partialTicks;
        RenderManager manager = minecraft.getRenderManager();
        IcecoreLegacyWorld.capture(manager.viewerPosX, manager.viewerPosY, manager.viewerPosZ);
        double x = viewer.lastTickPosX + (viewer.posX - viewer.lastTickPosX) * partial - manager.viewerPosX;
        double y = viewer.lastTickPosY + (viewer.posY - viewer.lastTickPosY) * partial + viewer.getEyeHeight() - manager.viewerPosY;
        double z = viewer.lastTickPosZ + (viewer.posZ - viewer.lastTickPosZ) * partial - manager.viewerPosZ;
        float yaw = viewer.prevRotationYaw + (viewer.rotationYaw - viewer.prevRotationYaw) * partial;
        IcecoreLyricsRenderer.renderWorld(x, y, z, yaw, manager.playerViewY, manager.playerViewX, minecraft.gameSettings.thirdPersonView == 2,
            manager.viewerPosX, manager.viewerPosY, manager.viewerPosZ);
    }

    @SubscribeEvent
    public void onChat(RenderGameOverlayEvent.Chat event) {
        event.posY += Math.round(dev.icecore.client.mods.IcecoreChat.offset());
    }

    @SubscribeEvent(priority = net.minecraftforge.fml.common.eventhandler.EventPriority.LOWEST)
    public void onChatMessage(net.minecraftforge.client.event.ClientChatReceivedEvent event) {
        if (event.type != 2) dev.icecore.client.mods.IcecoreChat.added();
    }

    @SubscribeEvent(priority = net.minecraftforge.fml.common.eventhandler.EventPriority.HIGHEST, receiveCanceled = true)
    public void onBeforeOverlay(RenderGameOverlayEvent.Pre event) {
        Minecraft minecraft = Minecraft.getMinecraft();
        if (event.type == RenderGameOverlayEvent.ElementType.ALL && minecraft.thePlayer != null) IcecoreLegacyPost.render(minecraft.displayWidth, minecraft.displayHeight, minecraft.currentScreen != null,
            minecraft.thePlayer.rotationYaw, minecraft.thePlayer.rotationPitch, minecraft.gameSettings.fovSetting);
    }

    @SubscribeEvent
    public void onRenderOverlay(RenderGameOverlayEvent.Post event) {
        Minecraft minecraft = Minecraft.getMinecraft();
        if (event.type != RenderGameOverlayEvent.ElementType.ALL || minecraft.gameSettings.hideGUI || minecraft.gameSettings.showDebugInfo
            || minecraft.currentScreen instanceof IcecoreMenuScreen) return;
        ScaledResolution resolution = event.resolution;
        if (minecraft.currentScreen instanceof IcecoreHudEditorScreen || minecraft.currentScreen instanceof IcecoreMapScreen) return;
        IcecoreWaypoints.renderCaptured(IcecoreCanvas.INSTANCE, resolution.getScaledWidth(), resolution.getScaledHeight());
        IcecoreHud.render(IcecoreCanvas.INSTANCE, resolution.getScaledWidth(), resolution.getScaledHeight());
        IcecoreLyricsRenderer.renderHud(resolution.getScaledWidth(), resolution.getScaledHeight());
    }

    private static void listMods(java.util.List<IcecoreYourMods.Entry> target) {
        for (ModContainer mod : Loader.instance().getActiveModList()) {
            String id = mod.getModId();
            if (id.equals("mcp") || id.equals("FML") || id.equals(MOD_ID)) continue;
            IModGuiFactory factory = FMLClientHandler.instance().getGuiFactoryFor(mod);
            Class<? extends GuiScreen> screen = factory == null ? null : factory.mainConfigGuiClass();
            String description = mod.getMetadata() == null ? "" : mod.getMetadata().description;
            target.add(new IcecoreYourMods.Entry(id, mod.getName(), mod.getDisplayVersion(), description, screen == null ? null : () -> {
                Minecraft minecraft = Minecraft.getMinecraft();
                try {
                    minecraft.displayGuiScreen(screen.getConstructor(GuiScreen.class).newInstance(minecraft.currentScreen));
                } catch (ReflectiveOperationException problem) {
                    throw new IllegalStateException(problem);
                }
            }).icon(() -> mod.getSource() == null || mod.getMetadata() == null ? null : IcecoreYourMods.fromJar(mod.getSource().toPath(), mod.getMetadata().logoFile)).search(() -> {
                Minecraft minecraft = Minecraft.getMinecraft();
                // Several mods may share one file without sharing settings, so only the file is asked.
                return mod.getSource() == null ? null : IcecoreModScreens.find(id, java.util.Collections.singletonList(mod.getSource().toPath()), GuiScreen.class, () -> minecraft.currentScreen, minecraft.gameSettings, opened -> minecraft.displayGuiScreen((GuiScreen) opened));
            }));
        }
    }

    public static String keyName(String key) {
        String mouse = IcecoreLegacyKeys.mouseLabel(key);
        if (mouse != null) return mouse;
        switch (key) {
            case "LCONTROL": return "Left Ctrl";
            case "RCONTROL": return "Right Ctrl";
            case "LSHIFT": return "Left Shift";
            case "RSHIFT": return "Right Shift";
            case "LMENU": return "Left Alt";
            case "RMENU": case "RALT": return "Right Alt";
            default: return key;
        }
    }

    public static void refreshMenuKey() {
        OPEN_MENU.setKeyCode(IcecoreLegacyKeys.binding(menuKeyCode()));
        KeyBinding.resetKeyBindingArrayAndHash();
    }

    public static int menuKeyCode() {
        int code = IcecoreLegacyKeys.code(IcecoreSettings.menuKey);
        return code == Keyboard.KEY_NONE ? Keyboard.KEY_RSHIFT : code;
    }
}