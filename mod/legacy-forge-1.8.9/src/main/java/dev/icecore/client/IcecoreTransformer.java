package dev.icecore.client;

import net.minecraft.launchwrapper.IClassTransformer;
import org.objectweb.asm.ClassReader;
import org.objectweb.asm.ClassVisitor;
import org.objectweb.asm.ClassWriter;
import org.objectweb.asm.MethodVisitor;
import org.objectweb.asm.Opcodes;

/** Lets Visual Ratio change the shape of the picture: the game's own camera asks IcecoreRatio instead of LWJGL. */
public final class IcecoreTransformer implements IClassTransformer {
    @Override
    public byte[] transform(String name, String transformedName, byte[] code) {
        if (code == null || !"net.minecraft.client.renderer.EntityRenderer".equals(transformedName)) return code;
        try {
            ClassReader reader = new ClassReader(code);
            ClassWriter writer = new ClassWriter(reader, 0);
            reader.accept(new ClassVisitor(Opcodes.ASM5, writer) {
                @Override
                public MethodVisitor visitMethod(int access, String method, String description, String signature, String[] exceptions) {
                    return new MethodVisitor(Opcodes.ASM5, super.visitMethod(access, method, description, signature, exceptions)) {
                        @Override
                        public void visitMethodInsn(int opcode, String owner, String called, String type, boolean isInterface) {
                            boolean perspective = opcode == Opcodes.INVOKESTATIC && "gluPerspective".equals(called) && "(FFFF)V".equals(type);
                            super.visitMethodInsn(opcode, perspective ? "dev/icecore/client/IcecoreRatio" : owner, called, type, isInterface);
                        }
                    };
                }
            }, 0);
            return writer.toByteArray();
        } catch (RuntimeException error) {
            System.out.println("[ICECORE] Visual Ratio is unavailable: " + error);
            return code;
        }
    }
}
