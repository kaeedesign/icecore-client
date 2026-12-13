package dev.icecore.client.modern;

/** Stands in for the game's settings: the preview changes them, nothing is saved. */
public final class IcecoreModernClient {
    public static boolean clientMenuEnabled = true, menuAnimation = true, badgeEnabled = true, clipsEnabled = true, ownNametag = true;
    public static boolean freelookEnabled = true, freelookHold = true, freelookInvert;
    public static String menuKey = "RSHIFT", freelookKey = "LMENU";
    public static int accentColor = 0xFF38E7F2;
    public static float freelookSensitivity = 1.0F;
    public static void save() {}
}
