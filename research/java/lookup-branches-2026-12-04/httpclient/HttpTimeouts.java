import com.sun.net.httpserver.HttpServer;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;

/** T-65 lab, HttpClient timeouts. Modes: defaults | connect <host:port> <ms> | request <ms> | slowbody <ms> | notimeout */
public class HttpTimeouts {
    static final long T0 = System.nanoTime();
    static long ms() { return (System.nanoTime() - T0) / 1_000_000; }

    public static void main(String[] args) throws Exception {
        switch (args[0]) {
            case "defaults" -> {
                try (HttpClient c = HttpClient.newHttpClient()) {
                    System.out.println("HttpClient.newHttpClient().connectTimeout() = " + c.connectTimeout());
                }
                System.out.println("HttpRequest.newBuilder(uri).build().timeout() = " + HttpRequest.newBuilder(URI.create("http://x/")).build().timeout());
            }
            case "connect" -> {
                try (HttpClient c = HttpClient.newBuilder().connectTimeout(Duration.ofMillis(Long.parseLong(args[2]))).build()) {
                    send(c, HttpRequest.newBuilder(URI.create("http://" + args[1] + "/")).build());
                }
            }
            case "request", "slowbody", "notimeout" -> {
                HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
                server.createContext("/", ex -> {
                    try {
                        if (args[0].equals("slowbody")) {
                            ex.sendResponseHeaders(200, 0);                    // headers now, chunked body
                            try (OutputStream os = ex.getResponseBody()) {
                                for (int i = 0; i < 10; i++) { os.write('x'); os.flush(); Thread.sleep(300); }
                            }
                            System.out.println("t=" + ms() + "ms server: slow body finished");
                        } else {
                            Thread.sleep(3000);                                 // work before the headers
                            System.out.println("t=" + ms() + "ms server: handler finished its 3 s of work");
                            byte[] b = "done".getBytes();
                            ex.sendResponseHeaders(200, b.length);
                            try (OutputStream os = ex.getResponseBody()) { os.write(b); }
                            System.out.println("t=" + ms() + "ms server: response written");
                        }
                    } catch (Exception e) {
                        System.out.println("t=" + ms() + "ms server: " + e);
                    }
                });
                server.start();
                var b = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + server.getAddress().getPort() + "/"));
                if (!args[0].equals("notimeout")) b.timeout(Duration.ofMillis(Long.parseLong(args[1])));
                try (HttpClient c = HttpClient.newHttpClient()) {
                    send(c, b.build());
                }
                Thread.sleep(3500);                                             // let the server side finish
                server.stop(0);
            }
            default -> throw new IllegalArgumentException(args[0]);
        }
    }

    static void send(HttpClient c, HttpRequest r) {
        long start = ms();
        try {
            HttpResponse<String> resp = c.send(r, HttpResponse.BodyHandlers.ofString());
            System.out.println("t=" + ms() + "ms client: RESULT status=" + resp.statusCode() + " body=" + resp.body() + " after " + (ms() - start) + " ms");
        } catch (Exception e) {
            System.out.println("t=" + ms() + "ms client: RESULT " + e.getClass().getName() + ": " + e.getMessage() + " after " + (ms() - start) + " ms");
        }
    }
}
