import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Objects;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import jdk.jfr.Event;
import jdk.jfr.Name;
import jdk.jfr.Recording;
import jdk.jfr.consumer.RecordingFile;

public class PracticesLab {
    record Order(List<String> labels, BigDecimal amount) {
        Order {
            labels = List.copyOf(labels);
            amount = Objects.requireNonNull(amount).setScale(2, RoundingMode.UNNECESSARY);
            if (amount.signum() < 0) throw new IllegalArgumentException("negative amount");
        }
    }

    static void check(boolean ok, String label) {
        if (!ok) throw new AssertionError(label);
        System.out.println("PASS " + label);
    }

    static void values() throws IOException {
        var source = new ArrayList<>(List.of("new"));
        var order = new Order(source, new BigDecimal("2.0"));
        source.add("edited");
        check(order.labels().equals(List.of("new")), "copied list independent of caller");
        var nested = new StringBuilder("A");
        var shallow = List.copyOf(List.of(nested));
        nested.append("B");
        check(shallow.getFirst().toString().equals("AB"), "unmodifiable list still shares mutable element");
        var a = new BigDecimal("2.0");
        var b = new BigDecimal("2.00");
        check(a.compareTo(b) == 0 && !a.equals(b), "decimal order differs from equality");
        check(order.equals(new Order(List.of("new"), b)), "canonical scale equalizes order values");
        try {
            new Order(List.of(), new BigDecimal("2.005"));
            throw new AssertionError("excess fraction accepted");
        } catch (ArithmeticException expected) {
            check(true, "fraction requiring rounding is rejected");
        }
        var at = Instant.parse("2026-01-01T00:00:00Z");
        Clock clock = Clock.fixed(at, ZoneOffset.UTC);
        check(!Instant.now(clock).isBefore(at), "exclusive deadline expired at exact boundary");

        record Handle(String id) implements AutoCloseable {
            public void close() throws IOException { throw new IOException(id); }
        }
        try (var first = new Handle("first"); var last = new Handle("last")) {
            throw new IOException("work");
        } catch (IOException failure) {
            var suppressed = failure.getSuppressed();
            check(failure.getMessage().equals("work") && suppressed.length == 2
                    && suppressed[0].getMessage().equals("last")
                    && suppressed[1].getMessage().equals("first"), "body error, then suppressed last/first");
        }
    }

    static final class Counter { volatile int value; }
    static final class Seat {
        private boolean available = true;
        synchronized boolean reserve() {
            if (!available) return false;
            available = false;
            return true;
        }
    }

    static void concurrency() throws Exception {
        var counter = new Counter();
        var bothRead = new CyclicBarrier(2);
        var atomic = new AtomicInteger();
        Callable<Void> step = () -> {
            int seen = counter.value;
            bothRead.await(5, TimeUnit.SECONDS);
            counter.value = seen + 1;
            atomic.incrementAndGet();
            return null;
        };
        try (var tasks = Executors.newVirtualThreadPerTaskExecutor()) {
            var first = tasks.submit(step);
            var second = tasks.submit(step);
            first.get(8, TimeUnit.SECONDS);
            second.get(8, TimeUnit.SECONDS);
            check(counter.value == 1 && atomic.get() == 2, "forced interleaving: volatile=1 atomic=2");
            var seat = new Seat();
            var attempts = java.util.stream.IntStream.range(0, 24)
                    .mapToObj(i -> tasks.submit(seat::reserve)).toList();
            int winners = 0;
            for (var attempt : attempts) if (attempt.get(8, TimeUnit.SECONDS)) winners++;
            check(winners == 1, "same monitor: 1 reservation in 24 attempts");
        }
    }

    @Name("lab.LookupWork")
    static final class LookupWork extends Event {
        long linearComparisons;
        long mapGets;
    }

    static void lookup(Path recordingPath) throws IOException {
        int n = 5_000;
        var ids = java.util.stream.IntStream.range(0, n).boxed().toList();
        var firstIndex = new HashMap<Integer, Integer>();
        for (int i = 0; i < n; i++) firstIndex.putIfAbsent(ids.get(i), i);
        long linear = 0, gets = 0;
        try (var recording = new Recording()) {
            recording.enable(LookupWork.class);
            recording.start();
            var event = new LookupWork();
            for (int id = n - 1; id >= 0; id--) {
                int found = -1;
                for (int pos = 0; pos < n; pos++) {
                    linear++;
                    if (ids.get(pos) == id) { found = pos; break; }
                }
                gets++;
                Integer indexed = firstIndex.get(id);
                if (found != id || indexed == null || indexed.intValue() != found)
                    throw new AssertionError("incorrect position for " + id);
            }
            event.linearComparisons = linear;
            event.mapGets = gets;
            event.commit();
            recording.stop();
            recording.dump(recordingPath);
        }
        check(linear == 12_502_500 && gets == 5_000,
                "equal results: 12502500 comparisons vs 5000 map gets after 5000 inserts");
        var events = RecordingFile.readAllEvents(recordingPath).stream()
                .filter(e -> e.getEventType().getName().equals("lab.LookupWork")).toList();
        check(events.size() == 1 && events.getFirst().getLong("linearComparisons") == linear
                && events.getFirst().getLong("mapGets") == gets, "JFR file contains measured work counters");
    }

    public static void main(String[] args) throws Exception {
        values();
        concurrency();
        lookup(Path.of(args[0]));
    }
}
