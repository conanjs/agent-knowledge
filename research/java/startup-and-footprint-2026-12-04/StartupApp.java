import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;

/**
 * T-119 lab. Modes:
 *   serve-once        starts an HTTP server, sends it one request with HttpClient, prints the time
 *                     from process start to the first response, and exits
 *   footprint <n>     keeps n small records live, prints READY and waits to be measured with jcmd
 */
public class StartupApp {
    record Point(int x, int y) {}
    static Point[] keep;

    public static void main(String[] args) throws Exception {
        if (args[0].equals("serve-once")) {
            HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            server.createContext("/", ex -> {
                byte[] body = "ok".getBytes();
                ex.sendResponseHeaders(200, body.length);
                try (var os = ex.getResponseBody()) { os.write(body); }
            });
            server.start();
            int port = server.getAddress().getPort();
            try (HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build()) {
                HttpResponse<String> r = client.send(
                        HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/")).build(),
                        HttpResponse.BodyHandlers.ofString());
                Instant start = ProcessHandle.current().info().startInstant().orElseThrow();
                long ms = Duration.between(start, Instant.now()).toMillis();
                System.out.println("first-response status=" + r.statusCode() + " body=" + r.body() + " ms_since_process_start=" + ms);
            }
            server.stop(0);
        } else if (args[0].equals("footprint")) {
            int n = Integer.parseInt(args[1]);
            keep = new Point[n];
            for (int i = 0; i < n; i++) keep[i] = new Point(i, -i);
            System.gc();
            Runtime rt = Runtime.getRuntime();
            System.out.println("READY pid=" + ProcessHandle.current().pid() + " n=" + n + " used_after_gc=" + (rt.totalMemory() - rt.freeMemory()));
            Thread.sleep(120_000);
        }
    }
}
