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
@Fork(value = 2, jvmArgsAppend = {"-Xms256m", "-Xmx256m"})
@Warmup(iterations = 2, time = 300, timeUnit = TimeUnit.MILLISECONDS)
@Measurement(iterations = 3, time = 300, timeUnit = TimeUnit.MILLISECONDS)
public class LookupBench {
    @Param({"32", "4096"}) public int size;
    private List<Integer> ids;
    private HashMap<Integer, Integer> index;
    private int pos;

    @Setup public void setup() {
        ids = new ArrayList<>(IntStream.range(0, size).boxed().toList());
        index = build();
        for (int i = 0; i < size; i++) {
            if (ids.indexOf(ids.get(i)) != index.get(ids.get(i)).intValue()) throw new AssertionError(i);
        }
    }

    private HashMap<Integer, Integer> build() {
        var result = HashMap.<Integer, Integer>newHashMap(size);
        for (int i = 0; i < size; i++) result.putIfAbsent(ids.get(i), i);
        return result;
    }

    private Integer key() {
        // Odd stride visits each position once per cycle for both power-of-two sizes.
        pos = (pos + 31) & (size - 1);
        return ids.get(pos);
    }

    @Benchmark public int scan() { return ids.indexOf(key()); }
    @Benchmark public int reuseIndex() { return index.get(key()); }
    @Benchmark public int buildAndGet() { return build().get(key()); }
}
