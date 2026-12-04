import java.lang.invoke.MethodHandles;
import java.lang.invoke.VarHandle;
import java.lang.reflect.Field;
import java.lang.reflect.Method;

/**
 * T-65 reflection lab, class-path (unnamed module) side. One mode per run; every step prints
 * "<step>: OK <detail>" or "<step>: <exception class>: <message>", so the flags of the run decide the lines.
 */
public class ReflectLab {
    private String secret = "own-private";
    private final int finalInstance = 1;
    private static final int STATIC_FINAL = 2;
    record Point(int x) {}

    interface Step { Object run() throws Throwable; }

    static void step(String name, Step s) {
        try {
            System.out.println(name + ": OK " + s.run());
        } catch (Throwable t) {
            System.out.println(name + ": " + t.getClass().getName() + ": " + t.getMessage());
        }
    }

    public static void main(String[] args) throws Throwable {
        System.out.println("caller module: " + ReflectLab.class.getModule());
        switch (args[0]) {
            case "string" -> string();
            case "uncaught" -> {
                Field f = String.class.getDeclaredField("value");
                f.setAccessible(true); // no catch: shows what an application sees
                System.out.println("not reached without --add-opens: value.length=" + ((byte[]) f.get("hello")).length);
            }
            case "internal" -> internal();
            case "own" -> own();
            case "lookup" -> lookup();
            case "unsafe-ref" -> unsafeRef();
            case "unsafe-alloc" -> unsafeAlloc();
            case "unsafe-offset" -> unsafeOffset();
            default -> throw new IllegalArgumentException(args[0]);
        }
    }

    // Deep reflection into a private field of a java.* class (java.base, package java.lang).
    static void string() throws Throwable {
        Field f = String.class.getDeclaredField("value");
        System.out.println("getDeclaredField: OK " + f);
        step("canAccess before", () -> f.canAccess("hello"));
        step("trySetAccessible", f::trySetAccessible);
        step("setAccessible(true)", () -> { f.setAccessible(true); return "accessible=" + f.canAccess("hello"); });
        step("get", () -> "value.length=" + ((byte[]) f.get("hello")).length);
        // A public method of a public class in an exported package needs no flag.
        step("public String.length via reflection", () -> String.class.getMethod("length").invoke("hello"));
    }

    // A public method of a public class in a package java.base does not export.
    static void internal() {
        step("Class.forName jdk.internal.misc.VM", () -> Class.forName("jdk.internal.misc.VM"));
        step("VM.isBooted() via reflection", () -> {
            Method m = Class.forName("jdk.internal.misc.VM").getMethod("isBooted");
            return m.invoke(null);
        });
        step("VM.isBooted() after setAccessible(true)", () -> {
            Method m = Class.forName("jdk.internal.misc.VM").getMethod("isBooted");
            m.setAccessible(true);
            return m.invoke(null);
        });
    }

    // The application's own classes: same (unnamed) module, so no module rule applies; final-field rules still do.
    static void own() throws Throwable {
        ReflectLab o = new ReflectLab();
        step("private field get", () -> {
            Field f = ReflectLab.class.getDeclaredField("secret");
            f.setAccessible(true);
            return f.get(o);
        });
        step("private field get without setAccessible", () -> ReflectLab.class.getDeclaredField("secret").get(o));
        step("final instance field set", () -> {
            Field f = ReflectLab.class.getDeclaredField("finalInstance");
            f.setAccessible(true);
            f.setInt(o, 42);
            // finalInstance is a constant variable (final, initialized with a constant), so javac inlines o.finalInstance.
            return "reflection reads " + f.getInt(o) + ", the field access o.finalInstance reads " + o.finalInstance;
        });
        step("static final field set", () -> {
            Field f = ReflectLab.class.getDeclaredField("STATIC_FINAL");
            f.setAccessible(true);
            f.setInt(null, 42);
            return "now " + f.getInt(null);
        });
        step("record field set", () -> {
            Point p = new Point(1);
            Field f = Point.class.getDeclaredField("x");
            f.setAccessible(true);
            f.setInt(p, 42);
            return "now " + p.x();
        });
        step("record field get", () -> {
            Point p = new Point(1);
            Field f = Point.class.getDeclaredField("x");
            f.setAccessible(true);
            return f.getInt(p);
        });
    }

    static void lookup() {
        step("privateLookupIn(ReflectLab)", () -> {
            MethodHandles.Lookup l = MethodHandles.privateLookupIn(ReflectLab.class, MethodHandles.lookup());
            VarHandle vh = l.findVarHandle(ReflectLab.class, "secret", String.class);
            return vh.get(new ReflectLab());
        });
        step("privateLookupIn(String)", () -> {
            MethodHandles.Lookup l = MethodHandles.privateLookupIn(String.class, MethodHandles.lookup());
            VarHandle vh = l.findVarHandle(String.class, "value", byte[].class);
            return "value.length=" + ((byte[]) vh.get("hello")).length;
        });
        step("plain lookup().findVarHandle(String.value)", () ->
                MethodHandles.lookup().findVarHandle(String.class, "value", byte[].class));
    }

    static sun.misc.Unsafe unsafe() throws Exception {
        Field f = sun.misc.Unsafe.class.getDeclaredField("theUnsafe");
        f.setAccessible(true); // sun.misc is open (jdk.unsupported), so no flag is needed
        return (sun.misc.Unsafe) f.get(null);
    }

    static void unsafeRef() {
        step("Unsafe.theUnsafe via setAccessible", () -> unsafe().getClass().getName());
        step("Unsafe.addressSize (not a memory-access method)", () -> unsafe().addressSize());
    }

    static void unsafeAlloc() {
        step("Unsafe.allocateMemory + freeMemory", () -> {
            sun.misc.Unsafe u = unsafe();
            long a = u.allocateMemory(16);
            u.freeMemory(a);
            return "allocated and freed 16 bytes";
        });
        step("Unsafe.allocateMemory again", () -> {
            sun.misc.Unsafe u = unsafe();
            u.freeMemory(u.allocateMemory(16));
            return "second call";
        });
    }

    static void unsafeOffset() {
        step("Unsafe.objectFieldOffset", () -> unsafe().objectFieldOffset(ReflectLab.class.getDeclaredField("secret")));
    }
}
