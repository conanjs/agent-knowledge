package lab.lib.internal;

/** A class in package lab.lib.internal of module lab.lib; the module-info variant decides who may reflect on it. */
public class Secret {
    private String token = "lib-private";

    public static String hello() {
        return "public hello";
    }
}
