import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

public class JdbcBoundaryLab {
    static Connection open() throws SQLException {
        return DriverManager.getConnection(
                "jdbc:postgresql://127.0.0.1:5432/practices?connectTimeout=4&socketTimeout=15", "lab_app", "");
    }
    static void check(boolean ok, String label) {
        if (!ok) throw new AssertionError(label);
        System.out.println("PASS " + label);
    }
    static int scalar(Connection c, String query) throws SQLException {
        try (var s = c.createStatement(); var r = s.executeQuery(query)) {
            if (!r.next()) throw new SQLException("expected one row");
            return r.getInt(1);
        }
    }
    record Key(OffsetDateTime at, long id) {}
    record Page(List<Long> ids, Optional<Key> next) {}
    static Page page(Connection c, int tenant, int n, Optional<Key> after) throws SQLException {
        if (n < 1 || n > 100) throw new IllegalArgumentException("page size must be 1..100");
        String sql = "SELECT at,id FROM feed WHERE tenant_id=?"
                + (after.isPresent() ? " AND (at,id)<(?,?)" : "")
                + " ORDER BY at DESC,id DESC LIMIT ?";
        try (var s = c.prepareStatement(sql)) {
            int i = 1;
            s.setInt(i++, tenant);
            if (after.isPresent()) {
                s.setObject(i++, after.get().at());
                s.setLong(i++, after.get().id());
            }
            s.setInt(i, n + 1);
            try (var r = s.executeQuery()) {
                var rows = new ArrayList<Key>();
                while (r.next()) rows.add(new Key(r.getObject(1, OffsetDateTime.class), r.getLong(2)));
                boolean more = rows.size() > n;
                if (more) rows.removeLast();
                return new Page(rows.stream().map(Key::id).toList(),
                        more ? Optional.of(rows.getLast()) : Optional.empty());
            }
        }
    }
    static void pagination(Connection a, Connection b) throws SQLException {
        try (var s = b.createStatement()) {
            s.executeUpdate("CREATE TABLE feed(tenant_id int NOT NULL, at timestamptz NOT NULL, id bigint PRIMARY KEY)");
            s.executeUpdate("""
                    INSERT INTO feed VALUES
                    (1,'2026-01-01 01:00:00.123456+00',14),(1,'2026-01-01 01:00:00.123456+00',13),
                    (1,'2026-01-01 01:00:00.123456+00',12),(1,'2026-01-01 01:00:00.123455+00',11),
                    (1,'2026-01-01 01:00:00.100000+00',10),(2,'2026-01-01 01:00:00.123456+00',91)
                    """);
            var first = page(a, 1, 2, Optional.empty());
            check(first.ids().equals(List.of(14L, 13L)) && first.next().orElseThrow().at().getNano() == 123456000,
                    "first page [14,13], microsecond anchor on last returned row");
            s.executeUpdate("INSERT INTO feed VALUES (1,'2026-01-01 01:00:00.123457+00',15)");
            check(scalar(a, "SELECT id FROM feed WHERE tenant_id=1 ORDER BY at DESC,id DESC OFFSET 2 LIMIT 1") == 13,
                    "newer insert makes offset repeat 13");
            var second = page(a, 1, 2, first.next());
            check(second.ids().equals(List.of(12L, 11L)), "keyset page [12,11] including timestamp tie");
            var end = page(a, 1, 2, second.next());
            check(end.ids().equals(List.of(10L)) && end.next().isEmpty(), "last page [10], no cursor");
            s.executeUpdate("UPDATE feed SET at='2026-01-01 01:00:00.123458+00' WHERE id=11");
            check(page(a, 1, 2, first.next()).ids().equals(List.of(12L, 10L)), "mutable sort key can hide 11");
        }
    }
    static void streaming(Connection c, boolean autoCommit) throws SQLException {
        c.setAutoCommit(autoCommit);
        try (var s = c.prepareStatement("SELECT /* chunk_check */ i FROM generate_series(1,25) AS g(i)",
                ResultSet.TYPE_FORWARD_ONLY, ResultSet.CONCUR_READ_ONLY)) {
            s.setFetchSize(7);
            try (var r = s.executeQuery()) {
                if (!r.next()) throw new SQLException("empty stream");
                int count;
                try (var probe = c.prepareStatement("SELECT count(*) FROM pg_cursors WHERE name<>'' AND statement LIKE ?")) {
                    probe.setString(1, "SELECT /* chunk_check */%");
                    try (var observed = probe.executeQuery()) { observed.next(); count = observed.getInt(1); }
                }
                int sum = r.getInt(1);
                while (r.next()) sum += r.getInt(1);
                check(sum == 325 && count == (autoCommit ? 0 : 1),
                        "fetchSize=7 autoCommit=" + autoCommit + " named portals=" + count + " sum=" + sum);
            }
        }
        if (!autoCommit) c.commit();
    }
    static void claims(Connection setup) throws Exception {
        try (var s = setup.createStatement()) {
            s.executeUpdate("CREATE TABLE claim(tenant int NOT NULL, ref text NOT NULL, PRIMARY KEY (tenant,ref))");
        }
        var bothChecked = new CyclicBarrier(2);
        Callable<Integer> contender = () -> {
            try (var c = open()) {
                c.setTransactionIsolation(Connection.TRANSACTION_READ_COMMITTED);
                c.setAutoCommit(false);
                try (var s = c.prepareStatement("INSERT INTO claim VALUES (?,?) ON CONFLICT (tenant,ref) DO NOTHING")) {
                    if (scalar(c, "SELECT count(*) FROM claim") != 0) throw new AssertionError("expected empty pre-check");
                    bothChecked.await(5, TimeUnit.SECONDS);
                    s.setInt(1, 1); s.setString(2, "K");
                    int changed = s.executeUpdate();
                    c.commit();
                    return changed;
                } catch (Exception | Error failure) {
                    try { c.rollback(); } catch (SQLException cleanup) { failure.addSuppressed(cleanup); }
                    throw failure;
                }
            }
        };
        try (var tasks = Executors.newVirtualThreadPerTaskExecutor()) {
            var left = tasks.submit(contender);
            var right = tasks.submit(contender);
            int total = left.get(12, TimeUnit.SECONDS) + right.get(12, TimeUnit.SECONDS);
            check(total == 1 && scalar(setup, "SELECT count(*) FROM claim") == 1,
                    "two empty pre-checks, one database claim");
        }
        try (var c = open()) {
            c.setAutoCommit(false);
            try (var s = c.createStatement()) {
                s.executeUpdate("INSERT INTO claim VALUES (1,'temp')");
                s.executeUpdate("INSERT INTO claim VALUES (1,'K')");
                throw new AssertionError("duplicate key accepted");
            } catch (SQLException expected) {
                c.rollback();
                check("23505".equals(expected.getSQLState())
                        && scalar(setup, "SELECT count(*) FROM claim WHERE (tenant,ref)=(1,'temp')") == 0
                        && scalar(setup, "SELECT count(*) FROM claim WHERE (tenant,ref)=(1,'K')") == 1,
                        "23505 then rollback undoes first insert as well");
            }
        }
    }
    public static void main(String[] args) throws Exception {
        try (var a = open(); var b = open()) {
            var meta = a.getMetaData();
            System.out.printf("pgJDBC %s; PostgreSQL %s%n", meta.getDriverVersion(), meta.getDatabaseProductVersion());
            pagination(a, b);
            streaming(a, false);
            streaming(a, true);
            claims(b);
        }
    }
}
