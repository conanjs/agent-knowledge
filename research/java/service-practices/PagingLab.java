import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.AbstractList;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Comparator;
import java.util.List;
import java.util.NavigableSet;
import java.util.Optional;
import java.util.TreeSet;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

public class PagingLab {
    record Item(long at, long id) {}
    record Page(List<Long> ids, Optional<String> next) {}

    static final Comparator<Item> NEWEST_FIRST =
            Comparator.comparingLong(Item::at).thenComparingLong(Item::id).reversed();

    static final class CountingList extends AbstractList<Integer> {
        final int size;
        long gets;
        CountingList(int size) { this.size = size; }
        @Override public Integer get(int index) { gets++; return index; }
        @Override public int size() { return size; }
    }

    static final byte[] KEY = "lab-only-key-not-a-secret".getBytes(StandardCharsets.UTF_8);

    static String sign(String payload) throws Exception {
        var mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(KEY, "HmacSHA256"));
        return Base64.getUrlEncoder().withoutPadding()
                .encodeToString(mac.doFinal(payload.getBytes(StandardCharsets.UTF_8)));
    }

    static String encode(Item last) throws Exception {
        String payload = "v1:" + last.at() + ":" + last.id();
        String body = Base64.getUrlEncoder().withoutPadding()
                .encodeToString(payload.getBytes(StandardCharsets.UTF_8));
        return body + "." + sign(payload);
    }

    static Item decode(String token) throws Exception {
        String[] parts = token.split("\\.", -1);
        if (parts.length != 2) throw new IllegalArgumentException("token shape");
        String payload = new String(Base64.getUrlDecoder().decode(parts[0]), StandardCharsets.UTF_8);
        byte[] expected = sign(payload).getBytes(StandardCharsets.US_ASCII);
        if (!MessageDigest.isEqual(expected, parts[1].getBytes(StandardCharsets.US_ASCII)))
            throw new IllegalArgumentException("token signature");
        String[] fields = payload.split(":", -1);
        if (fields.length != 3 || !fields[0].equals("v1")) throw new IllegalArgumentException("token version");
        return new Item(Long.parseLong(fields[1]), Long.parseLong(fields[2]));
    }

    static Page page(NavigableSet<Item> rows, int size, Optional<String> token) throws Exception {
        if (size < 1 || size > 100) throw new IllegalArgumentException("size must be 1..100");
        NavigableSet<Item> rest = token.isPresent() ? rows.tailSet(decode(token.get()), false) : rows;
        var taken = new ArrayList<Item>(size + 1);
        for (Item item : rest) {
            taken.add(item);
            if (taken.size() == size + 1) break;
        }
        boolean more = taken.size() > size;
        if (more) taken.removeLast();
        return new Page(taken.stream().map(Item::id).toList(),
                more ? Optional.of(encode(taken.getLast())) : Optional.empty());
    }

    public static void main(String[] args) throws Exception {
        int page = 50_000, size = 50_000;
        PracticesLab.check(page * size == -1_794_967_296, "int offset 50000*50000 wraps to -1794967296");
        try {
            Math.multiplyExact(page, size);
            throw new AssertionError("overflow accepted");
        } catch (ArithmeticException expected) {
            PracticesLab.check(true, "multiplyExact rejects the same offset");
        }

        var viaStream = new CountingList(1_000_000);
        var streamPage = viaStream.stream().skip(990_000).limit(10).toList();
        var viaView = new CountingList(1_000_000);
        var viewPage = List.copyOf(viaView.subList(990_000, 990_010));
        PracticesLab.check(streamPage.equals(viewPage) && viewPage.getFirst() == 990_000,
                "skip/limit and subList return the same 10 elements");
        System.out.printf("OBSERVED get() calls: stream skip/limit=%d, subList copy=%d%n",
                viaStream.gets, viaView.gets);
        PracticesLab.check(viaView.gets == 10, "subList copy reads only 10 elements");

        var rows = new TreeSet<>(NEWEST_FIRST);
        rows.addAll(List.of(new Item(100, 14), new Item(100, 13), new Item(100, 12),
                new Item(99, 11), new Item(90, 10)));
        var first = page(rows, 2, Optional.empty());
        PracticesLab.check(first.ids().equals(List.of(14L, 13L)) && first.next().isPresent(),
                "first page [14,13] with token");
        rows.add(new Item(101, 15));
        var byOffset = rows.stream().skip(2).limit(2).map(Item::id).toList();
        PracticesLab.check(byOffset.equals(List.of(13L, 12L)), "after newer insert, offset page repeats 13");
        var second = page(rows, 2, first.next());
        PracticesLab.check(second.ids().equals(List.of(12L, 11L)), "keyset page [12,11] keeps the timestamp tie");
        rows.remove(new Item(100, 13));
        PracticesLab.check(page(rows, 2, first.next()).ids().equals(List.of(12L, 11L)),
                "token still works after its anchor row is deleted");
        var last = page(rows, 2, second.next());
        PracticesLab.check(last.ids().equals(List.of(10L)) && last.next().isEmpty(), "last page [10], no token");

        String token = first.next().orElseThrow();
        String forged = Base64.getUrlEncoder().withoutPadding()
                .encodeToString("v1:999:999".getBytes(StandardCharsets.UTF_8))
                + token.substring(token.indexOf('.'));
        for (String bad : List.of(forged, "%%%.x", "no-dot")) {
            try {
                page(rows, 2, Optional.of(bad));
                throw new AssertionError("accepted " + bad);
            } catch (IllegalArgumentException expected) {
                // Base64 errors, bad signatures and bad shapes all map to one client error.
            }
        }
        PracticesLab.check(true, "forged, non-Base64 and malformed tokens rejected");
    }
}
