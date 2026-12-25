import java.io.*; import java.util.*; import java.util.zip.*; import jdk.internal.org.objectweb.asm.*;
/** Turns the "Stub!" library into one whose methods simply do nothing, so that real ones can be put in front of it. */
public class Mockable {
    public static void main(String[] a) throws Exception {
        ZipFile in = new ZipFile(a[0]); ZipOutputStream out = new ZipOutputStream(new FileOutputStream(a[1]));
        for (Enumeration<? extends ZipEntry> e = in.entries(); e.hasMoreElements(); ) {
            ZipEntry z = e.nextElement(); if (!z.getName().endsWith(".class") || !z.getName().startsWith("android")) continue;
            ClassReader r = new ClassReader(in.getInputStream(z)); ClassWriter w = new ClassWriter(ClassWriter.COMPUTE_MAXS);
            r.accept(new ClassVisitor(Opcodes.ASM8, w) {
                public void visit(int v, int acc, String n, String s, String sup, String[] i) { super.visit(Opcodes.V1_6, acc & ~Opcodes.ACC_FINAL, n, s, sup, i); }
                public MethodVisitor visitMethod(int acc, String n, String d, String s, String[] x) {
                    MethodVisitor m = super.visitMethod(acc & ~Opcodes.ACC_FINAL & ~Opcodes.ACC_NATIVE, n, d, s, x); final Type t = Type.getReturnType(d);
                    if ((acc & Opcodes.ACC_NATIVE) != 0) { m.visitCode(); ret(m, t); m.visitMaxs(2, 10); m.visitEnd(); return null; }
                    return new MethodVisitor(Opcodes.ASM8, m) {
                        boolean skip;
                        public void visitTypeInsn(int o, String c) { if (o == Opcodes.NEW && c.equals("java/lang/RuntimeException")) skip = true; else if (!skip) super.visitTypeInsn(o, c); }
                        public void visitInsn(int o) { if (skip) { if (o == Opcodes.ATHROW) { skip = false; ret(mv, t); } return; } super.visitInsn(o); }
                        public void visitLdcInsn(Object c) { if (!skip) super.visitLdcInsn(c); }
                        public void visitMethodInsn(int o, String c, String n, String d, boolean i) { if (!skip) super.visitMethodInsn(o, c, n, d, i); }
                    };
                }
            }, ClassReader.SKIP_FRAMES);
            out.putNextEntry(new ZipEntry(z.getName())); out.write(w.toByteArray()); out.closeEntry();
        }
        out.close();
    }
    static void ret(MethodVisitor m, Type t) { switch (t.getSort()) { case Type.VOID: break; case Type.LONG: m.visitInsn(Opcodes.LCONST_0); break; case Type.DOUBLE: m.visitInsn(Opcodes.DCONST_0); break; case Type.FLOAT: m.visitInsn(Opcodes.FCONST_0); break; case Type.OBJECT: case Type.ARRAY: m.visitInsn(Opcodes.ACONST_NULL); break; default: m.visitInsn(Opcodes.ICONST_0); } m.visitInsn(t.getOpcode(Opcodes.IRETURN)); }
}
