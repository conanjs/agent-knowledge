package lab.app;

import java.lang.invoke.MethodHandles;
import java.lang.invoke.VarHandle;
import java.lang.reflect.Field;

/** T-65 reflection lab, named-module side: module lab.app reflects on lab.lib and on java.base. */
public class Main {
    interface Step { Object run() throws Throwable; }

    static void step(String name, Step s) {
        try {
            System.out.println(name + ": OK " + s.run());
        } catch (Throwable t) {
            System.out.println(name + ": " + t.getClass().getName() + ": " + t.getMessage());
        }
    }

    public static void main(String[] args) throws Throwable {
        System.out.println("caller module: " + Main.class.getModule());
        Class<?> secret = Class.forName("lab.lib.internal.Secret");
        System.out.println("descriptor of lab.lib: " + secret.getModule().getDescriptor());
        step("public static Secret.hello() via reflection", () -> secret.getMethod("hello").invoke(null));
        step("private Secret.token setAccessible(true) + get", () -> {
            Field f = secret.getDeclaredField("token");
            f.setAccessible(true);
            return f.get(secret.getDeclaredConstructor().newInstance());
        });
        step("private Secret.token trySetAccessible", () -> secret.getDeclaredField("token").trySetAccessible());
        step("privateLookupIn(Secret) + findVarHandle(token)", () -> {
            MethodHandles.Lookup l = MethodHandles.privateLookupIn(secret, MethodHandles.lookup());
            VarHandle vh = l.findVarHandle(secret, "token", String.class);
            return vh.get(secret.getDeclaredConstructor().newInstance());
        });
        step("java.lang.String.value setAccessible(true)", () -> {
            Field f = String.class.getDeclaredField("value");
            f.setAccessible(true);
            return "value.length=" + ((byte[]) f.get("hello")).length;
        });
    }
}
