package dev.icecore.client.mods;

import java.awt.Color;

/** The colours of the block the player looks at. */
public final class IcecoreOutline {
    public static boolean on() {
        return IcecoreMods.OUTLINE.enabled;
    }

    private static int tinted(String color, String rainbow) {
        IcecoreMods.Mod mod = IcecoreMods.OUTLINE;
        if (!mod.on(rainbow)) return mod.get(color).color() & 0xFFFFFF;
        // A full round takes four seconds at 100%.
        double round = System.currentTimeMillis() % 4000000L / 4000.0 * mod.get("speed").decimal() / 100.0;
        return Color.HSBtoRGB((float) (round - Math.floor(round)), 0.85F, 1.0F) & 0xFFFFFF;
    }

    /** The lines with their opacity in the highest byte. */
    public static int lines() {
        IcecoreMods.Mod mod = IcecoreMods.OUTLINE;
        float alpha = mod.get("opacity").decimal() * 2.55F;
        if (mod.on("pulse")) alpha *= 0.65F + 0.35F * (float) Math.sin(System.currentTimeMillis() % 1200L / 1200.0 * Math.PI * 2.0);
        return Math.round(alpha) << 24 | tinted("color", "rainbow");
    }

    public static float width() {
        return IcecoreMods.OUTLINE.get("width").decimal();
    }

    /** 0 when the block is not filled. */
    public static int fill() {
        IcecoreMods.Mod mod = IcecoreMods.OUTLINE;
        return !mod.enabled || !mod.on("fill") ? 0 : Math.round(mod.get("fillopacity").decimal() * 2.55F) << 24 | tinted("fillcolor", "fillrainbow");
    }

    private IcecoreOutline() {
    }
}
