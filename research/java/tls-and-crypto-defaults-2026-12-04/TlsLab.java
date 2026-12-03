import com.sun.net.httpserver.HttpsConfigurator;
import com.sun.net.httpserver.HttpsServer;
import java.io.FileInputStream;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.security.KeyStore;
import java.security.Security;
import java.time.Duration;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.net.ssl.KeyManagerFactory;
import javax.net.ssl.SSLContext;

/**
 * T-118 lab. Modes:
 *   defaults                 prints the crypto and TLS defaults of this JDK
 *   server <p12> <port>      HTTPS server; the keystore password comes from env KS_PASS
 *   client <url>             one GET with java.net.http.HttpClient and the default SSLContext
 */
public class TlsLab {
    public static void main(String[] args) throws Exception {
        switch (args[0]) {
            case "defaults" -> defaults();
            case "server" -> server(args[1], Integer.parseInt(args[2]));
            case "client" -> client(args[1]);
            default -> throw new IllegalArgumentException(args[0]);
        }
    }

    static void defaults() throws Exception {
        System.out.println("KeyStore.getDefaultType() = " + KeyStore.getDefaultType());
        System.out.println("crypto.policy = " + Security.getProperty("crypto.policy"));
        System.out.println("Cipher.getMaxAllowedKeyLength(\"AES\") = " + Cipher.getMaxAllowedKeyLength("AES"));
        System.out.println("jdk.tls.disabledAlgorithms = " + Security.getProperty("jdk.tls.disabledAlgorithms"));
        System.out.println("jdk.certpath.disabledAlgorithms = " + Security.getProperty("jdk.certpath.disabledAlgorithms"));
        System.out.println("keystore.type = " + Security.getProperty("keystore.type"));
        SSLContext ctx = SSLContext.getDefault();
        System.out.println("SSLContext.getDefault().getProtocol() = " + ctx.getProtocol());
        System.out.println("supported protocols = " + Arrays.toString(ctx.getSupportedSSLParameters().getProtocols()));
        System.out.println("default (enabled) client protocols = " + Arrays.toString(ctx.getDefaultSSLParameters().getProtocols()));
        String[] suites = ctx.getDefaultSSLParameters().getCipherSuites();
        System.out.println("default cipher suites (" + suites.length + "), first 5 = " + Arrays.toString(Arrays.copyOf(suites, 5)));
        KeyStore cacerts = KeyStore.getInstance(new java.io.File(System.getProperty("java.home"), "lib/security/cacerts"), (char[]) null);
        System.out.println("cacerts type = " + cacerts.getType() + ", entries = " + cacerts.size());
    }

    static void server(String p12, int port) throws Exception {
        char[] pass = System.getenv("KS_PASS").toCharArray();
        KeyStore ks = KeyStore.getInstance("PKCS12");
        try (var in = new FileInputStream(p12)) { ks.load(in, pass); }
        KeyManagerFactory kmf = KeyManagerFactory.getInstance(KeyManagerFactory.getDefaultAlgorithm());
        kmf.init(ks, pass);
        SSLContext ctx = SSLContext.getInstance("TLS");
        ctx.init(kmf.getKeyManagers(), null, null);
        HttpsServer server = HttpsServer.create(new InetSocketAddress(port), 0);
        server.setHttpsConfigurator(new HttpsConfigurator(ctx));
        server.createContext("/", ex -> {
            byte[] body = "hello over TLS\n".getBytes();
            ex.sendResponseHeaders(200, body.length);
            try (var os = ex.getResponseBody()) { os.write(body); }
        });
        server.start();
        System.out.println("READY on " + port);
    }

    static void client(String url) {
        try (HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build()) {
            HttpResponse<String> r = client.send(HttpRequest.newBuilder(URI.create(url)).build(), HttpResponse.BodyHandlers.ofString());
            var s = r.sslSession().orElseThrow();
            System.out.println("RESULT OK status=" + r.statusCode() + " protocol=" + s.getProtocol() + " cipher=" + s.getCipherSuite() + " body=" + r.body().strip());
        } catch (Exception e) {
            System.out.println("RESULT " + e.getClass().getName() + ": " + e.getMessage());
            for (Throwable c = e.getCause(); c != null; c = c.getCause()) {
                System.out.println("  caused by " + c.getClass().getName() + ": " + c.getMessage());
            }
        }
    }
}
