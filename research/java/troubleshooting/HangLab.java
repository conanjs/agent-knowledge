import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.locks.ReentrantLock;

/**
 * Three ways a service stops making progress, for thread dumps.
 * Usage: java HangLab <marker-dir> deadlock|starvation|virtual
 *   deadlock   - two threads take two monitors in opposite order, and two more do the same with
 *                two ReentrantLocks: two lock-ordering deadlocks.
 *   starvation - a fixed pool of 2 threads; each task submits a subtask to the same pool and waits
 *                for it. No lock cycle, yet nothing ever completes.
 *   virtual    - 200 virtual threads parked on one latch.
 * Prints "READY ..." once every thread is stuck, then waits until <marker-dir>/stop exists and exits 0.
 */
public class HangLab {
    static final class OrdersLock {}
    static final class StockLock {}

    public static void main(String[] args) throws Exception {
        Path markers = Path.of(args[0]);
        String mode = args[1];
        String detail = switch (mode) {
            case "deadlock" -> deadlocks();
            case "starvation" -> starvation();
            case "virtual" -> virtualThreads();
            default -> throw new IllegalArgumentException("unknown mode " + mode);
        };
        System.out.println("READY pid=" + ProcessHandle.current().pid() + " " + detail);
        while (!Files.exists(markers.resolve("stop"))) Thread.sleep(50);
        System.exit(0);
    }

    static String deadlocks() throws InterruptedException {
        Object orders = new OrdersLock();
        Object stock = new StockLock();
        CyclicBarrier bothHoldMonitor = new CyclicBarrier(2);
        Thread a = new Thread(() -> {
            synchronized (orders) {
                await(bothHoldMonitor);
                synchronized (stock) { System.out.println("never"); }
            }
        }, "pay-orders-then-stock");
        Thread b = new Thread(() -> {
            synchronized (stock) {
                await(bothHoldMonitor);
                synchronized (orders) { System.out.println("never"); }
            }
        }, "pay-stock-then-orders");

        ReentrantLock invoices = new ReentrantLock();
        ReentrantLock ledger = new ReentrantLock();
        CyclicBarrier bothHoldLock = new CyclicBarrier(2);
        Thread c = new Thread(() -> lockBoth(invoices, ledger, bothHoldLock), "ship-invoices-then-ledger");
        Thread d = new Thread(() -> lockBoth(ledger, invoices, bothHoldLock), "ship-ledger-then-invoices");
        for (Thread t : List.of(a, b, c, d)) t.start();
        while (a.getState() != Thread.State.BLOCKED || b.getState() != Thread.State.BLOCKED
                || c.getState() != Thread.State.WAITING || d.getState() != Thread.State.WAITING) {
            Thread.sleep(10);
        }
        return "monitorThreads=BLOCKED lockThreads=WAITING";
    }

    static void lockBoth(ReentrantLock first, ReentrantLock second, CyclicBarrier barrier) {
        first.lock();
        try {
            await(barrier);
            second.lock();
            second.unlock();
        } finally {
            first.unlock();
        }
    }

    static String starvation() throws InterruptedException {
        ExecutorService pool = Executors.newFixedThreadPool(2,
                Thread.ofPlatform().name("orders-pool-", 1).factory());
        List<Future<String>> outer = new ArrayList<>();
        for (int i = 0; i < 2; i++) {
            int n = i;
            // Each outer task waits for an inner task queued on the same, already full, pool.
            outer.add(pool.submit(() -> pool.submit(() -> "inner-" + n).get()));
        }
        Thread.sleep(500);
        long done = outer.stream().filter(Future::isDone).count();
        return "outerTasks=2 done=" + done + " queued=" + ((java.util.concurrent.ThreadPoolExecutor) pool).getQueue().size();
    }

    static String virtualThreads() throws InterruptedException {
        CountDownLatch release = new CountDownLatch(1);
        CountDownLatch started = new CountDownLatch(200);
        for (int i = 0; i < 200; i++) {
            Thread.ofVirtual().name("vt-request-" + i).start(() -> {
                started.countDown();
                try { release.await(); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
            });
        }
        started.await();
        Thread.sleep(200);
        return "virtualThreads=200";
    }

    static void await(CyclicBarrier barrier) {
        try {
            barrier.await();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
