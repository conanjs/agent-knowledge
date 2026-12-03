import java.nio.ByteBuffer;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

/**
 * Memory outside the Java heap: direct byte buffers.
 * Usage: java NativeLab <marker-dir> <MiB> <pause:true|false>
 * Allocates <MiB> direct buffers of 1 MiB each and keeps them reachable. With pause=true it prints
 * "BEFORE" and waits for <marker-dir>/go1, allocates, prints "ALLOCATED", and waits for
 * <marker-dir>/go2 before exiting 0, so a runner can take NMT snapshots around the allocation.
 */
public class NativeLab {
    static final List<ByteBuffer> HELD = new ArrayList<>();

    public static void main(String[] args) throws Exception {
        Path markers = Path.of(args[0]);
        int mib = Integer.parseInt(args[1]);
        boolean pause = Boolean.parseBoolean(args[2]);
        System.out.println("pid=" + ProcessHandle.current().pid()
                + " maxHeap=" + Runtime.getRuntime().maxMemory());
        if (pause) {
            System.out.println("BEFORE direct=0");
            waitFor(markers.resolve("go1"));
        }
        for (int i = 1; i <= mib; i++) {
            HELD.add(ByteBuffer.allocateDirect(1024 * 1024)); // zero-filled, so every page is touched
            if (i % 64 == 0) System.out.println("direct MiB=" + i);
        }
        System.out.println("ALLOCATED direct MiB=" + HELD.size());
        if (pause) waitFor(markers.resolve("go2"));
    }

    static void waitFor(Path file) throws InterruptedException {
        while (!Files.exists(file)) Thread.sleep(50);
    }
}
