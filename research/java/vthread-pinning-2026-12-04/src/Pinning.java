import java.time.Duration;

/**
 * T-97: which blocking operations pin a virtual thread to its carrier, and what the JDK reports.
 * Each case starts one virtual thread that blocks for 200 ms in one place, then joins it.
 * Usage: java Pinning monitor|clinit|plain
 */
public class Pinning {
    static final Object LOCK = new Object();

    static final class SlowInit {
        static final int VALUE;
        static {
            sleep(200);   // a virtual thread blocks inside a class initializer
            VALUE = 42;
        }
    }

    static void sleep(long ms) {
        try { Thread.sleep(Duration.ofMillis(ms)); } catch (InterruptedException e) { throw new RuntimeException(e); }
    }

    public static void main(String[] args) throws Exception {
        String which = args.length > 0 ? args[0] : "monitor";
        System.out.println("java.version=" + System.getProperty("java.version")
            + " jdk.tracePinnedThreads=" + System.getProperty("jdk.tracePinnedThreads") + " case=" + which);
        Runnable task = switch (which) {
            case "monitor" -> () -> { synchronized (LOCK) { sleep(200); } };   // blocking inside synchronized
            case "clinit"  -> () -> System.out.println("SlowInit.VALUE=" + SlowInit.VALUE);
            case "plain"   -> () -> sleep(200);                                   // no monitor: never pins
            default -> throw new IllegalArgumentException(which);
        };
        Thread vt = Thread.ofVirtual().name("vt-" + which).start(task);
        vt.join();
        System.out.println("case " + which + " finished");
    }
}
