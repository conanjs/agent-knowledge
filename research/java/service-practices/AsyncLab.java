import java.util.ArrayList;
import java.util.ConcurrentModificationException;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionException;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicBoolean;

public class AsyncLab {
    static void await(CountDownLatch latch, AtomicBoolean interrupted) {
        try {
            if (!latch.await(5, TimeUnit.SECONDS)) throw new IllegalStateException("latch timeout");
        } catch (InterruptedException e) {
            interrupted.set(true);
            Thread.currentThread().interrupt();
        }
    }

    static final class Tag {
        String name;
        Tag(String name) { this.name = name; }
        @Override public boolean equals(Object o) { return o instanceof Tag t && t.name.equals(name); }
        @Override public int hashCode() { return Objects.hash(name); }
    }

    public static void main(String[] args) throws Exception {
        var started = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var finished = new AtomicBoolean();
        var interrupted = new AtomicBoolean();
        try (var pool = Executors.newFixedThreadPool(1)) {
            var future = CompletableFuture.supplyAsync(() -> {
                started.countDown();
                await(release, interrupted);
                finished.set(true);
                return 1;
            }, pool).orTimeout(50, TimeUnit.MILLISECONDS);
            started.await();
            try {
                future.join();
                throw new AssertionError("no timeout");
            } catch (CompletionException e) {
                PracticesLab.check(e.getCause() instanceof TimeoutException && !finished.get(),
                        "orTimeout fails the caller while the task is still running");
            }
            release.countDown();
        }
        PracticesLab.check(finished.get() && !interrupted.get(), "task ran to the end; close() waited for it");

        var cfStarted = new CountDownLatch(1);
        var cfRelease = new CountDownLatch(1);
        var cfInterrupted = new AtomicBoolean();
        var ftStarted = new CountDownLatch(1);
        var ftInterrupted = new AtomicBoolean();
        try (var pool = Executors.newFixedThreadPool(2)) {
            var cf = CompletableFuture.runAsync(() -> {
                cfStarted.countDown();
                await(cfRelease, cfInterrupted);
            }, pool);
            var ft = pool.submit(() -> {
                ftStarted.countDown();
                await(new CountDownLatch(1), ftInterrupted);
            });
            cfStarted.await();
            ftStarted.await();
            cf.cancel(true);
            ft.cancel(true);
            cfRelease.countDown();
        }
        PracticesLab.check(!cfInterrupted.get() && ftInterrupted.get(),
                "cancel(true): CompletableFuture task not interrupted, executor Future task interrupted");

        Thread.currentThread().interrupt();
        try {
            Thread.sleep(1);
            throw new AssertionError("sleep ignored interrupt");
        } catch (InterruptedException e) {
            boolean clearedByThrow = !Thread.currentThread().isInterrupted();
            Thread.currentThread().interrupt();
            boolean restored = Thread.currentThread().isInterrupted();
            boolean clearedByQuery = Thread.interrupted() && !Thread.currentThread().isInterrupted();
            PracticesLab.check(clearedByThrow && restored && clearedByQuery,
                    "InterruptedException clears the flag; interrupt() restores it");
        }

        var first = new ArrayList<>(List.of("a", "b", "c"));
        try {
            for (String s : first) if (s.equals("a")) first.remove(s);
            throw new AssertionError("no CME");
        } catch (ConcurrentModificationException expected) {
            PracticesLab.check(true, "removing a during for-each throws CME");
        }
        var second = new ArrayList<>(List.of("a", "b", "c"));
        var seen = new ArrayList<String>();
        for (String s : second) {
            seen.add(s);
            if (s.equals("b")) second.remove(s);
        }
        PracticesLab.check(seen.equals(List.of("a", "b")) && second.equals(List.of("a", "c")),
                "removing b during for-each: no CME and c is silently skipped");
        var third = new ArrayList<>(List.of("a", "b", "c"));
        third.removeIf(s -> s.equals("b"));
        PracticesLab.check(third.equals(List.of("a", "c")), "removeIf removes b safely");

        Integer small1 = 127, small2 = 127, large1 = 128, large2 = 128;
        PracticesLab.check(small1 == small2 && large1.equals(large2), "boxed 127 identical; 128 equal by equals");
        System.out.println("OBSERVED boxed 128 identity with default flags: " + (large1 == large2));

        var tag = new Tag("blue");
        var tags = new HashSet<Tag>();
        tags.add(tag);
        tag.name = "green";
        PracticesLab.check(tags.size() == 1 && !tags.contains(tag) && !tags.contains(new Tag("blue")),
                "mutated key: set size 1 but neither old nor new value is found");
    }
}
