import java.lang.management.ManagementFactory;

// Heap taken by many small objects, to compare object-header layouts (JEP 519, -XX:+UseCompactObjectHeaders).
// A memory figure: run it only through timing.sh on a quiet machine.
public class Footprint {
  record Point(int x, int y) {}

  public static void main(String[] args) {
    int n = args.length > 0 ? Integer.parseInt(args[0]) : 2_000_000;
    var mem = ManagementFactory.getMemoryMXBean();
    System.gc();
    long before = mem.getHeapMemoryUsage().getUsed();
    Object[] keep = new Object[n];
    for (int i = 0; i < n; i++) keep[i] = new Point(i, -i);
    System.gc();
    long after = mem.getHeapMemoryUsage().getUsed();
    // The delta includes the Object[] that keeps the records alive (one reference per record).
    System.out.printf("footprint objects=%d heapDeltaBytes=%d bytesPerObjectIncludingArraySlot=%.1f alive=%b%n",
        n, after - before, (after - before) / (double) n, keep[n - 1] != null);
  }
}
