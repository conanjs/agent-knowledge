package lab;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.concurrent.TimeUnit;
import java.util.stream.IntStream;
import org.openjdk.jmh.annotations.Benchmark;
import org.openjdk.jmh.annotations.BenchmarkMode;
import org.openjdk.jmh.annotations.Fork;
import org.openjdk.jmh.annotations.Measurement;
import org.openjdk.jmh.annotations.Mode;
import org.openjdk.jmh.annotations.OutputTimeUnit;
import org.openjdk.jmh.annotations.Param;
import org.openjdk.jmh.annotations.Scope;
import org.openjdk.jmh.annotations.Setup;
import org.openjdk.jmh.annotations.State;
import org.openjdk.jmh.annotations.Warmup;

@State(Scope.Thread)
@BenchmarkMode(Mode.AverageTime)
@OutputTimeUnit(TimeUnit.NANOSECONDS)
@Fork(value = 3, jvmArgsAppend = {"-Xms256m", "-Xmx256m"})
@Warmup(iterations = 5, time = 1, timeUnit = TimeUnit.SECONDS)
@Measurement(iterations = 5, time = 1, timeUnit = TimeUnit.SECONDS)
public class LookupBench {
    @Param({"32", "4096"}) public int size;
    // Share of lookups whose id is not in the list (0..100), spread evenly over the positions.
    @Param({"0", "50"}) public int missPercent;
    private List<Integer> ids;
    private HashMap<Integer, Integer> index;
    private Integer[] probes;
    private int pos;

    @Setup public void setup() {
        if (missPercent < 0 || missPercent > 100) throw new IllegalArgumentException("missPercent must be 0..100");
        ids = new ArrayList<>(IntStream.range(0, size).boxed().toList());
        index = build();
        probes = new Integer[size];
        int misses = 0;
        for (int i = 0; i < size; i++) {
            // Position i misses when the running quota floor((i+1)*p/100) steps up, so misses are evenly spaced.
            boolean miss = (i + 1) * missPercent / 100 > i * missPercent / 100;
            // Miss keys are boxed once here, so the measured code allocates nothing for them.
            probes[i] = miss ? Integer.valueOf(size + i) : ids.get(i);
            int expected = miss ? -1 : i;
            if (ids.indexOf(probes[i]) != expected || lookup(index, probes[i]) != expected) throw new AssertionError(i);
            if (miss) misses++;
        }
        if (misses != size * missPercent / 100) throw new AssertionError("misses=" + misses);
    }

    private static int lookup(HashMap<Integer, Integer> map, Integer key) {
        Integer position = map.get(key);
        return position == null ? -1 : position;
    }

    private HashMap<Integer, Integer> build() {
        var result = HashMap.<Integer, Integer>newHashMap(size);
        for (int i = 0; i < size; i++) result.putIfAbsent(ids.get(i), i);
        return result;
    }

    private Integer key() {
        // Odd stride visits each position once per cycle for both power-of-two sizes.
        pos = (pos + 31) & (size - 1);
        return probes[pos];
    }

    @Benchmark public int scan() { return ids.indexOf(key()); }
    @Benchmark public int reuseIndex() { return lookup(index, key()); }
    @Benchmark public int buildAndGet() { return lookup(build(), key()); }
}
