import java.lang.foreign.*;
import java.lang.invoke.MethodHandle;
import java.lang.invoke.MethodHandles;
import java.lang.invoke.MethodType;
import java.time.Duration;

/**
 * T-97, JDK 22+ only (the FFM API is final from 22): a virtual thread blocks while a native frame is on its stack.
 * C qsort calls back into Java (an upcall); the comparator sleeps 200 ms on its first call.
 */
public class NativePin {
    static volatile boolean slept;

    static int compare(MemorySegment a, MemorySegment b) {
        if (!slept) {
            slept = true;
            try { Thread.sleep(Duration.ofMillis(200)); } catch (InterruptedException e) { throw new RuntimeException(e); }
        }
        return Integer.compare(a.get(ValueLayout.JAVA_INT, 0), b.get(ValueLayout.JAVA_INT, 0));
    }

    public static void main(String[] args) throws Exception {
        System.out.println("java.version=" + System.getProperty("java.version")
            + " jdk.tracePinnedThreads=" + System.getProperty("jdk.tracePinnedThreads") + " case=native");
        Thread vt = Thread.ofVirtual().name("vt-native").start(() -> {
            try {
                Linker linker = Linker.nativeLinker();
                MethodHandle qsort = linker.downcallHandle(linker.defaultLookup().find("qsort").orElseThrow(),
                    FunctionDescriptor.ofVoid(ValueLayout.ADDRESS, ValueLayout.JAVA_LONG, ValueLayout.JAVA_LONG, ValueLayout.ADDRESS));
                MethodHandle cmp = MethodHandles.lookup().findStatic(NativePin.class, "compare",
                    MethodType.methodType(int.class, MemorySegment.class, MemorySegment.class));
                FunctionDescriptor cmpDesc = FunctionDescriptor.of(ValueLayout.JAVA_INT,
                    ValueLayout.ADDRESS.withTargetLayout(ValueLayout.JAVA_INT), ValueLayout.ADDRESS.withTargetLayout(ValueLayout.JAVA_INT));
                try (Arena arena = Arena.ofConfined()) {
                    MemorySegment upcall = linker.upcallStub(cmp, cmpDesc, arena);
                    MemorySegment arr = arena.allocateFrom(ValueLayout.JAVA_INT, 3, 1, 2);
                    qsort.invokeExact(arr, 3L, 4L, upcall);
                    System.out.println("sorted: " + arr.getAtIndex(ValueLayout.JAVA_INT, 0) + ","
                        + arr.getAtIndex(ValueLayout.JAVA_INT, 1) + "," + arr.getAtIndex(ValueLayout.JAVA_INT, 2));
                }
            } catch (Throwable t) { throw new RuntimeException(t); }
        });
        vt.join();
        System.out.println("case native finished");
    }
}
