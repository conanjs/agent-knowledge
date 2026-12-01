import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;

public class LanguageLab {
    sealed interface Decision permits Accept, Reject {}
    record Accept(long id) implements Decision {}
    record Reject(String reason) implements Decision {}

    static String label(Decision decision) {
        return switch (decision) {
            case Accept(long id) -> "id:" + id;
            case Reject(String reason) -> "reason:" + reason;
        };
    }

    static <T> void append(List<? extends T> from, List<? super T> to) {
        for (T value : from) to.add(value);
    }

    public static void main(String[] args) throws Exception {
        PracticesLab.check(label(new Reject("closed")).equals("reason:closed")
                && label(new Accept(7)).equals("id:7"), "sealed alternatives mapped without default");
        var target = new ArrayList<Number>(List.of(0.5));
        append(List.of(1, 2), target);
        PracticesLab.check(target.equals(List.of(0.5, 1, 2)), "append integers to number destination");
        var fallbacks = new AtomicInteger(0);
        Optional.of(7).orElse(fallbacks.incrementAndGet());
        Optional.of(7).orElseGet(fallbacks::incrementAndGet);
        PracticesLab.check(fallbacks.get() == 1, "eager fallback invoked, lazy fallback not invoked");
        String text = "A\uD83D\uDE80";
        PracticesLab.check(text.length() == 3 && text.codePointCount(0, text.length()) == 2,
                "A plus rocket: 3 UTF-16 units, 2 code points");
        try {
            Math.addExact(Integer.MAX_VALUE, 1);
            throw new AssertionError("overflow accepted");
        } catch (ArithmeticException expected) {
            PracticesLab.check(true, "checked integer addition detects overflow");
        }
        var path = Files.createTempFile("labels-", ".txt");
        try {
            Files.write(path, List.of("ready", "", "ready", "done"), StandardCharsets.UTF_8);
            try (var lines = Files.lines(path, StandardCharsets.UTF_8)) {
                var result = lines.filter(s -> !s.isBlank()).distinct().toList();
                PracticesLab.check(result.equals(List.of("ready", "done")), "file stream returns ordered unique labels");
            }
        } finally {
            Files.delete(path);
        }
    }
}
