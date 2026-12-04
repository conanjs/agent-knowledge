import java.io.IOException;
import java.lang.management.GarbageCollectorMXBean;
import java.lang.management.ManagementFactory;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.List;
import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.locks.LockSupport;

/**
 * T-65 GC lab workload: a fixed allocation rate over a fixed live set, so G1 and ZGC get the same work.
 *
 * Args: seconds liveSetMB allocMBperSecond threads
 * - Live set: liveSetMB of 1 KiB byte[] in one array. One allocation in 10 replaces a random slot, so old
 *   objects keep dying (old-generation garbage); the other 9 are short-lived arrays of 64..2048 bytes.
 * - Rate: each thread allocates its share in 10 ms slices, then parks until the next slice. A slice that
 *   starts after its deadline counts as "late" (the thread could not keep up).
 * - Hiccup thread: parks 1 ms in a loop and records how much later it woke up (what an application thread
 *   would have seen, pauses included).
 * Prints key=value lines. At the end, with an output folder as the fifth argument, it writes the CPU time of
 * every JVM thread from /proc/self/task (threads-cpu.txt; ZGC does not fill the hsperf GC CPU counter on 25)
 * and the JVM's counters from jcmd PerfCounter.print (perfcounters.txt).
 */
public class GcLoad {
    static final int SLOT = 1024;
    static volatile boolean running = true;
    static Object[] live;
    static final AtomicLong allocatedBytes = new AtomicLong();
    static final AtomicLong lateSlices = new AtomicLong();
    static final AtomicLong slices = new AtomicLong();
    static final AtomicLong workloadCpuNanos = new AtomicLong();

    public static void main(String[] args) throws Exception {
        int seconds = Integer.parseInt(args[0]);
        int liveMB = Integer.parseInt(args[1]);
        int rateMB = Integer.parseInt(args[2]);
        int threads = Integer.parseInt(args[3]);
        String outDir = args.length > 4 ? args[4] : null;

        long t0 = System.nanoTime();
        live = new Object[liveMB * 1024];
        for (int i = 0; i < live.length; i++) live[i] = new byte[SLOT];
        System.out.println("liveSetFilledMs=" + (System.nanoTime() - t0) / 1_000_000);

        long bytesPerSlicePerThread = (long) rateMB * 1024 * 1024 / 100 / threads; // 100 slices of 10 ms per second
        long end = System.nanoTime() + seconds * 1_000_000_000L;
        Thread[] workers = new Thread[threads];
        for (int t = 0; t < threads; t++) {
            workers[t] = new Thread(() -> work(bytesPerSlicePerThread, end), "load-" + t);
            workers[t].start();
        }
        long[] hiccupsMicros = new long[seconds * 1000 + 1000];
        int n = 0;
        while (System.nanoTime() < end && n < hiccupsMicros.length) {
            long before = System.nanoTime();
            LockSupport.parkNanos(1_000_000);
            hiccupsMicros[n++] = Math.max(0, (System.nanoTime() - before - 1_000_000) / 1000);
        }
        for (Thread w : workers) w.join();

        long[] h = Arrays.copyOf(hiccupsMicros, n);
        Arrays.sort(h);
        System.out.println("seconds=" + seconds + " liveSetMB=" + liveMB + " targetAllocMBps=" + rateMB + " threads=" + threads);
        System.out.println("allocatedMB=" + allocatedBytes.get() / (1024 * 1024));
        System.out.println("slices=" + slices.get() + " lateSlices=" + lateSlices.get());
        System.out.println("hiccupSamples=" + n + " hiccupP50us=" + pct(h, 50) + " hiccupP99us=" + pct(h, 99)
                + " hiccupP999us=" + pct(h, 99.9) + " hiccupMaxUs=" + (n == 0 ? 0 : h[n - 1]));
        var os = (com.sun.management.OperatingSystemMXBean) ManagementFactory.getOperatingSystemMXBean();
        System.out.println("processCpuMs=" + os.getProcessCpuTime() / 1_000_000);
        System.out.println("workloadThreadsCpuMs=" + workloadCpuNanos.get() / 1_000_000);
        System.out.println("availableProcessors=" + Runtime.getRuntime().availableProcessors());
        List<GarbageCollectorMXBean> gcs = ManagementFactory.getGarbageCollectorMXBeans();
        for (GarbageCollectorMXBean gc : gcs) {
            System.out.println("mxbean \"" + gc.getName() + "\" count=" + gc.getCollectionCount() + " timeMs=" + gc.getCollectionTime());
        }
        System.out.println("liveCheck=" + (live[ThreadLocalRandom.current().nextInt(live.length)] != null));
        if (outDir != null) {
            threadCpu(outDir + "/threads-cpu.txt");
            perfCounters(outDir + "/perfcounters.txt");
        }
    }

    static long pct(long[] sorted, double p) {
        if (sorted.length == 0) return 0;
        int i = (int) Math.ceil(p / 100.0 * sorted.length) - 1;
        return sorted[Math.max(0, Math.min(sorted.length - 1, i))];
    }

    static void work(long bytesPerSlice, long end) {
        ThreadLocalRandom r = ThreadLocalRandom.current();
        Object[] ring = new Object[64]; // keeps short-lived arrays reachable briefly, so they are really allocated
        int k = 0;
        long next = System.nanoTime();
        long local = 0;
        while (next < end) {
            if (System.nanoTime() > next + 10_000_000L) lateSlices.incrementAndGet();
            long budget = bytesPerSlice;
            while (budget > 0) {
                if (r.nextInt(10) == 0) {
                    live[r.nextInt(live.length)] = new byte[SLOT];
                    budget -= SLOT;
                } else {
                    int size = 64 + r.nextInt(1985);
                    ring[k++ & 63] = new byte[size];
                    budget -= size;
                }
            }
            local += bytesPerSlice - budget;
            slices.incrementAndGet();
            next += 10_000_000L;
            long wait = next - System.nanoTime();
            if (wait > 0) LockSupport.parkNanos(wait);
        }
        allocatedBytes.addAndGet(local);
        // the worker threads exit before /proc/self/task is read, so each one adds its own CPU time here
        workloadCpuNanos.addAndGet(ManagementFactory.getThreadMXBean().getCurrentThreadCpuTime());
    }

    /** Per-thread utime+stime in clock ticks from /proc/self/task/<tid>/stat, then totals by thread-name group. */
    static void threadCpu(String out) throws IOException {
        StringBuilder sb = new StringBuilder("# tid ticks(utime+stime) name\n");
        java.util.Map<String, Long> groups = new java.util.TreeMap<>();
        try (var tasks = Files.list(Path.of("/proc/self/task"))) {
            for (Path t : (Iterable<Path>) tasks::iterator) {
                String stat;
                try { stat = Files.readString(t.resolve("stat")); } catch (IOException e) { continue; }
                String name = stat.substring(stat.indexOf('(') + 1, stat.lastIndexOf(')'));
                String[] f = stat.substring(stat.lastIndexOf(')') + 2).trim().split(" ");
                long ticks = Long.parseLong(f[11]) + Long.parseLong(f[12]); // fields 14 and 15 of proc(5)
                sb.append(t.getFileName()).append(' ').append(ticks).append(' ').append(name).append('\n');
                groups.merge(group(name), ticks, Long::sum);
            }
        }
        groups.forEach((g, v) -> sb.append("group ").append(g).append(" ticks=").append(v).append('\n'));
        Files.writeString(Path.of(out), sb.toString());
        groups.forEach((g, v) -> System.out.println("threadCpuTicks " + g + "=" + v));
    }

    static String group(String name) {
        if (name.startsWith("load-")) return "workload";
        if (name.startsWith("GC Thread") || name.startsWith("G1 ") || name.startsWith("Z")) return "gc";
        if (name.startsWith("VM Thread")) return "vm-thread";
        if (name.contains("CompilerThre")) return "jit";
        return "other";
    }

    static void perfCounters(String out) throws IOException, InterruptedException {
        long pid = ProcessHandle.current().pid();
        Process p = new ProcessBuilder("jcmd", Long.toString(pid), "PerfCounter.print")
                .redirectErrorStream(true).redirectOutput(Path.of(out).toFile()).start();
        System.out.println("jcmdExit=" + p.waitFor());
        if (!Files.exists(Path.of(out))) System.out.println("perf counters missing");
    }
}
