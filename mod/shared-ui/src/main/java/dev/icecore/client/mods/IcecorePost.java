package dev.icecore.client.mods;

/** Motion Blur and Vibrance: the numbers and the colour formula; how it is drawn depends on the Minecraft version. */
public final class IcecorePost {
    /** Expects "vec3 color", "vec4 first" and "vec4 second", changes the colour. */
    public static final String FORMULA = "    color = (color - 0.5) * first.w + 0.5 + second.x;\n"
        + "    float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));\n"
        + "    float spread = clamp(max(color.r, max(color.g, color.b)) - min(color.r, min(color.g, color.b)), 0.0, 1.0);\n"
        + "    color = clamp(mix(vec3(luma), color, max(0.0, 1.0 + first.z + first.y * (1.0 - spread))), 0.0, 1.0);\n";
    private static final int SAMPLES = 32;
    private static float yaw, pitch, fov = 70.0F, aspect = 1.0F, lastYaw, lastPitch, speedYaw, speedPitch;
    /** How far the camera turned while the picture was taken, around its own axes. */
    private static float turnX, turnY, turnZ;
    private static long last;
    private static boolean failed;

    /** Starts with "vec3 color": the picture, or the average along the way it moved. Expects "vec4 third" too. */
    public static String sample(String texture) {
        return "    vec3 color = " + texture + "(InSampler, texCoord).rgb;\n"
            + "    if (second.z > 0.5) {\n        vec2 view = vec2(second.y, third.w);\n"
            + "        vec3 ray = vec3((texCoord * 2.0 - 1.0) * view, -1.0);\n        vec3 turn = -cross(third.xyz, ray);\n"
            + "        float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));\n"
            + "        vec3 sum = vec3(0.0);\n        for (int i = 0; i < " + SAMPLES + "; i++) {\n"
            + "            vec3 at = ray + turn * ((float(i) + noise) / " + SAMPLES + ".0 - 0.5);\n"
            + "            sum += " + texture + "(InSampler, clamp(at.xy / (-at.z) / view * 0.5 + 0.5, 0.0, 1.0)).rgb;\n        }\n"
            + "        color = sum / " + SAMPLES + ".0;\n    }\n";
    }

    /** Where the camera looks in this frame, in degrees; called before blur. */
    public static void look(float newYaw, float newPitch, float newFov, float newAspect) {
        yaw = newYaw;
        pitch = newPitch;
        fov = Math.max(1.0F, Math.min(170.0F, newFov));
        aspect = newAspect;
    }

    /** The field of view of the options as it is seen now. */
    public static float zoomed(float optionFov) {
        return optionFov / Math.max(1.0F, IcecoreHud.zoomed());
    }

    private static void turn(boolean reset, float seconds, float strength) {
        float moveYaw = (float) Math.IEEEremainder(yaw - lastYaw, 360.0);
        float movePitch = pitch - lastPitch;
        lastYaw = yaw;
        lastPitch = pitch;
        turnX = turnY = turnZ = 0.0F;
        // Teleports and changed cameras are no movement.
        if (reset || seconds <= 0.0F || Math.abs(moveYaw) > 60.0F || Math.abs(movePitch) > 60.0F) {
            speedYaw = speedPitch = 0.0F;
            return;
        }
        if (IcecoreMods.MOTION_BLUR.get("type").index() == 0) return;
        // Mouse movement comes in jumps; its average over a few frames does not flicker.
        float share = 1.0F - (float) Math.exp(-seconds * 60.0F);
        speedYaw += (moveYaw / seconds - speedYaw) * share;
        speedPitch += (movePitch / seconds - speedPitch) * share;
        float open = strength * (IcecoreMods.MOTION_BLUR.on("even") ? 1.0F / 30.0F : seconds * 2.0F);
        float turnYaw = (float) Math.toRadians(speedYaw * open);
        float turnPitch = (float) Math.toRadians(speedPitch * open);
        float length = (float) Math.sqrt(turnYaw * turnYaw + turnPitch * turnPitch);
        if (length < 0.0002F) return;
        float limit = Math.min(1.0F, 0.35F / length);
        double down = Math.toRadians(pitch);
        turnX = -turnPitch * limit;
        turnY = -turnYaw * limit * (float) Math.cos(down);
        turnZ = -turnYaw * limit * (float) Math.sin(down);
    }

    /** True when this frame is drawn smeared along the camera's movement; asked after blur. */
    public static boolean smooth() {
        return turnX != 0.0F || turnY != 0.0F || turnZ != 0.0F;
    }

    /** How much of the picture before stays in this one (0 to 1). Below zero: no blur; zero: only remember this picture. */
    public static float blur(boolean fresh, boolean inScreen) {
        IcecoreMods.Mod mod = IcecoreMods.MOTION_BLUR;
        if (failed || !mod.active() || inScreen && !mod.on("screens")) {
            last = 0L;
            turn(true, 0.0F, 0.0F);
            return -1.0F;
        }
        long now = System.nanoTime();
        float seconds = last == 0L ? 1.0F : (now - last) / 1.0E9F;
        last = now;
        // After a pause the old picture has nothing to do with this one.
        boolean reset = fresh || seconds > 0.25F;
        float strength = mod.get("strength").decimal() / 100.0F;
        turn(reset, seconds, strength);
        if (reset || mod.get("type").index() == 1) return 0.0F;
        return Math.min(0.97F, mod.on("even") ? (float) Math.pow(strength, seconds * 60.0F) : strength);
    }

    public static boolean blurWanted(boolean inScreen) {
        return !failed && IcecoreMods.MOTION_BLUR.active() && (!inScreen || IcecoreMods.MOTION_BLUR.on("screens"));
    }

    public static boolean vibrance() {
        return !failed && IcecoreMods.VIBRANCE.active();
    }

    /** Alpha, vibrance, saturation and contrast; brightness, view width and whether to smear; the turn and the view height. */
    public static float[] values(float alpha, boolean colors, boolean smear) {
        float tall = (float) Math.tan(Math.toRadians(fov) / 2.0);
        float on = smear ? 1.0F : 0.0F;
        if (!colors) return new float[] {alpha, 0.0F, 0.0F, 1.0F, 0.0F, tall * aspect, on, 0.0F, turnX, turnY, turnZ, tall};
        IcecoreMods.Mod mod = IcecoreMods.VIBRANCE;
        return new float[] {alpha, mod.get("vibrance").decimal() / 100.0F, mod.get("saturation").decimal() / 100.0F,
            1.0F + mod.get("contrast").decimal() / 100.0F, mod.get("brightness").decimal() / 200.0F, tall * aspect, on, 0.0F, turnX, turnY, turnZ, tall};
    }

    /** Something on this computer does not support it: never tried again until the next start. */
    public static void fail(Throwable problem) {
        failed = true;
        System.err.println("[ICECORE] Motion Blur and Vibrance are off: " + problem);
    }

    private IcecorePost() {
    }
}
