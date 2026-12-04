/** A static (compile-time) reference to a class in a package java.base does not export. */
public class DirectInternal {
    public static void main(String[] args) {
        System.out.println("jdk.internal.misc.VM.isBooted() = " + jdk.internal.misc.VM.isBooted());
    }
}
