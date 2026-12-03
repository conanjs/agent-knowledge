import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.Map;

/**
 * A cache that never evicts: the heap leak the runbook hunts.
 * Usage: java LeakLab <marker-dir> <pauses> [sessions-per-round]
 * Each round adds sessions-per-round Session objects (1 KiB payload each) to a static HashMap.
 * After each of the first <pauses> rounds it prints "PAUSED round=N sessions=M" and waits until
 * the file <marker-dir>/goN exists, so a runner can take a histogram at a known count.
 * After the pauses it keeps adding sessions until the heap is full.
 */
public class LeakLab {
    record Session(long id, byte[] payload) {}

    // The leak: sessions are put here and never removed.
    static final Map<Long, Session> SESSIONS = new HashMap<>();

    public static void main(String[] args) throws Exception {
        Path markers = Path.of(args[0]);
        int pauses = Integer.parseInt(args[1]);
        int perRound = args.length > 2 ? Integer.parseInt(args[2]) : 10_000;
        System.out.println("pid=" + ProcessHandle.current().pid()
                + " maxHeap=" + Runtime.getRuntime().maxMemory());
        long id = 0;
        for (int round = 1; ; round++) {
            for (int i = 0; i < perRound; i++, id++) {
                SESSIONS.put(id, new Session(id, new byte[1024]));
            }
            if (round <= pauses) {
                System.out.println("PAUSED round=" + round + " sessions=" + SESSIONS.size());
                Path go = markers.resolve("go" + round);
                while (!Files.exists(go)) Thread.sleep(50);
            }
        }
    }
}
