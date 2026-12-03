import java.io.File;
import java.io.IOException;
import java.lang.management.GarbageCollectorMXBean;
import java.lang.management.ManagementFactory;
import java.lang.reflect.Field;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.UnknownHostException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.AccessController;
import java.security.Principal;
import java.security.PrivilegedAction;
import java.security.Security;
import java.text.DecimalFormat;
import java.text.NumberFormat;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.FormatStyle;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.TimeZone;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ForkJoinPool;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.locks.ReentrantLock;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLParameters;
import javax.security.auth.Subject;

/**
 * Behaviour checks for a service moving from JDK 21 to JDK 25. Compiled with {@code javac --release 21}
 * so the same class files run on both JDKs, as an unchanged service jar would. Every output line starts
 * with the check name; no line depends on timing except the 3-second liveness bound in "pinning".
 */
public class UpgradeLab {
  public static void main(String[] args) throws Exception {
    switch (args[0]) {
      case "noop" -> noop();
      case "env" -> env();
      case "sm" -> sm();
      case "subject" -> subject();
      case "unsafe" -> unsafe();
      case "jni" -> jni();
      case "pinning" -> pinning(false);
      case "pinning-lock" -> pinning(true);
      case "cf" -> cf();
      case "socket" -> socket();
      case "file" -> file(args[1]);
      case "tz" -> tz(args.length > 1);
      case "locale" -> locale();
      case "removed" -> removed();
      case "finalize" -> finalizeCheck();
      case "tls" -> tls();
      case "alloc" -> alloc(args[1]);
      case "exceptions" -> exceptions();
      case "work" -> work();
      case "spin" -> spin();
      default -> throw new IllegalArgumentException(args[0]);
    }
  }

  /** Escapes every non-ASCII character, so outputs compare byte for byte whatever the console encoding. */
  static String esc(String s) {
    StringBuilder b = new StringBuilder();
    for (char c : s.toCharArray()) {
      if (c >= 0x20 && c < 0x7f) b.append(c);
      else b.append(String.format("\\u%04x", (int) c));
    }
    return b.toString();
  }

  static String gcNames() {
    return ManagementFactory.getGarbageCollectorMXBeans().stream().map(GarbageCollectorMXBean::getName).toList().toString();
  }

  static String err(Throwable t) {
    return t.getClass().getName() + ": " + t.getMessage();
  }

  static void noop() {
    // Touches locale data and the collector so that start-up options that act lazily take effect.
    String date = DateTimeFormatter.ofLocalizedDate(FormatStyle.MEDIUM).withLocale(Locale.US)
        .format(ZonedDateTime.of(2026, 12, 3, 0, 0, 0, 0, ZoneId.of("UTC")));
    System.out.println("noop ok: " + date + " gc=" + gcNames());
  }

  static void env() {
    var os = (com.sun.management.OperatingSystemMXBean) ManagementFactory.getOperatingSystemMXBean();
    System.out.println("env java.runtime.version=" + System.getProperty("java.runtime.version"));
    System.out.println("env os=" + System.getProperty("os.name") + " " + System.getProperty("os.arch"));
    System.out.println("env availableProcessors=" + Runtime.getRuntime().availableProcessors()
        + " maxMemory=" + Runtime.getRuntime().maxMemory() + " totalMemorySize=" + os.getTotalMemorySize());
    System.out.println("env gc=" + gcNames());
    for (String p : List.of("file.encoding", "native.encoding", "stdout.encoding", "stdin.encoding", "sun.jnu.encoding")) {
      System.out.println("env " + p + "=" + System.getProperty(p));
    }
    double load = -2;
    for (int i = 0; i < 5; i++) {
      try { Thread.sleep(300); } catch (InterruptedException e) { return; }
      load = os.getCpuLoad();
      if (load >= 0) break;
    }
    System.out.println("env OperatingSystemMXBean.getCpuLoad() " + (load < 0 ? "returned " + load + " in all 5 calls" : "returned a value >= 0"));
  }

  static void sm() {
    try {
      System.out.println("sm java.security.manager=" + System.getProperty("java.security.manager"));
    } catch (Throwable t) { System.out.println("sm reading java.security.manager threw " + err(t)); }
    System.out.println("sm getSecurityManager()=" + (System.getSecurityManager() == null ? "null" : System.getSecurityManager().getClass().getName()));
    try {
      String r = AccessController.doPrivileged((PrivilegedAction<String>) () -> "action ran");
      System.out.println("sm doPrivileged: " + r);
    } catch (Throwable t) { System.out.println("sm doPrivileged threw " + err(t)); }
    try {
      System.setSecurityManager(new SecurityManager());
      System.out.println("sm setSecurityManager installed " + System.getSecurityManager().getClass().getName());
    } catch (Throwable t) { System.out.println("sm setSecurityManager threw " + err(t)); }
    try {
      System.out.println("sm user.home readable: " + (System.getProperty("user.home") != null));
    } catch (Throwable t) { System.out.println("sm reading user.home threw " + t.getClass().getName()); }
  }

  record LabPrincipal(String getName) implements Principal {}

  static String names(Subject s) {
    return s == null ? "null" : s.getPrincipals().stream().map(Principal::getName).toList().toString();
  }

  static void subject() {
    Subject s = new Subject();
    s.getPrincipals().add(new LabPrincipal("svc-user"));
    String viaCurrent = Subject.callAs(s, () -> "current=" + names(Subject.current()));
    System.out.println("subject callAs + Subject.current(): " + viaCurrent);
    try {
      String viaGet = Subject.doAs(s, (PrivilegedAction<String>) () -> {
        Subject g = Subject.getSubject(AccessController.getContext());
        return "getSubject=" + names(g);
      });
      System.out.println("subject doAs + Subject.getSubject(): " + viaGet);
    } catch (Throwable t) { System.out.println("subject doAs + Subject.getSubject() threw " + err(t)); }
  }

  static void unsafe() throws Exception {
    Field f = sun.misc.Unsafe.class.getDeclaredField("theUnsafe");
    f.setAccessible(true);
    sun.misc.Unsafe u = (sun.misc.Unsafe) f.get(null);
    try {
      long a = u.allocateMemory(8);
      u.putLong(a, 42L);
      System.out.println("unsafe allocateMemory/putLong/getLong read back " + u.getLong(a));
      u.freeMemory(a);
    } catch (Throwable t) { System.out.println("unsafe allocateMemory threw " + err(t)); }
  }

  static void jni() {
    String home = System.getProperty("java.home");
    boolean win = System.getProperty("os.name").startsWith("Windows");
    Path lib = win ? Path.of(home, "bin", "attach.dll") : Path.of(home, "lib", "libattach.so");
    try {
      System.load(lib.toString());
      System.out.println("jni System.load(" + lib.getFileName() + ") returned");
    } catch (Throwable t) { System.out.println("jni System.load(" + lib.getFileName() + ") threw " + err(t)); }
  }

  /**
   * Run with -Djdk.virtualThreadScheduler.parallelism=1 -Djdk.virtualThreadScheduler.maxPoolSize=1: one carrier.
   * Virtual thread A blocks on a latch while holding a monitor (or a ReentrantLock); B must run to release it.
   */
  static void pinning(boolean useLock) throws Exception {
    Object monitor = new Object();
    ReentrantLock lock = new ReentrantLock();
    CountDownLatch entered = new CountDownLatch(1);
    CountDownLatch go = new CountDownLatch(1);
    String what = useLock ? "holding a ReentrantLock" : "inside synchronized";
    Runnable body = () -> {
      entered.countDown();
      try {
        boolean released = go.await(3, TimeUnit.SECONDS);
        System.out.println("pinning vt-A " + what + ": " + (released ? "released by vt-B" : "timed out after 3 s, vt-B never ran"));
      } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    };
    Thread a = Thread.ofVirtual().name("vt-A").start(() -> {
      if (useLock) { lock.lock(); try { body.run(); } finally { lock.unlock(); } }
      else synchronized (monitor) { body.run(); }
    });
    entered.await();
    Thread b = Thread.ofVirtual().name("vt-B").start(go::countDown);
    a.join();
    b.join();
  }

  static void cf() {
    System.out.println("cf availableProcessors=" + Runtime.getRuntime().availableProcessors()
        + " commonPoolParallelism=" + ForkJoinPool.getCommonPoolParallelism());
    String t = CompletableFuture.supplyAsync(() -> Thread.currentThread().getName()).join();
    System.out.println("cf supplyAsync without an executor ran on thread: " + t);
    Object pool = ForkJoinPool.commonPool();
    System.out.println("cf ForkJoinPool implements ScheduledExecutorService: " + (pool instanceof ScheduledExecutorService));
  }

  static void socket() throws IOException {
    int port;
    try (ServerSocket ss = new ServerSocket(0, 1, InetAddress.getLoopbackAddress())) { port = ss.getLocalPort(); }
    InetSocketAddress closedPort = new InetSocketAddress(InetAddress.getLoopbackAddress(), port);
    Socket s = new Socket();
    try { s.connect(closedPort, 5000); } catch (IOException e) { System.out.println("socket 1st connect to a closed port threw " + e.getClass().getName()); }
    System.out.println("socket after the failed connect: isClosed=" + s.isClosed());
    try { s.connect(closedPort, 5000); } catch (IOException e) { System.out.println("socket 2nd connect on the same Socket threw " + err(e)); }
    s.close();
    Socket u = new Socket();
    try { u.connect(InetSocketAddress.createUnresolved("no-such-host.invalid", 80)); } catch (IOException e) { System.out.println("socket connect to an unresolved address threw " + err(e)); }
    System.out.println("socket after the unresolved connect: isClosed=" + u.isClosed());
    u.close();
  }

  static void file(String dir) throws IOException {
    File empty = new File("");
    System.out.println("file new File(\"\"): exists=" + empty.exists() + " isDirectory=" + empty.isDirectory()
        + " canRead=" + empty.canRead() + " lastModified>0=" + (empty.lastModified() > 0));
    File ro = new File(dir, "readonly.txt");
    System.out.println("file createNewFile(readonly.txt)=" + ro.createNewFile() + " setReadOnly()=" + ro.setReadOnly());
    boolean deleted = ro.delete();
    System.out.println("file delete() on the read-only file returned " + deleted + "; exists afterwards=" + ro.exists());
    if (ro.exists()) { ro.setWritable(true); ro.delete(); }
    File sp = new File(dir, "trailing ");
    try {
      System.out.println("file createNewFile(\"trailing \") returned " + sp.createNewFile());
    } catch (IOException e) { System.out.println("file createNewFile(\"trailing \") threw " + err(e).replace(dir, "<dir>")); }
    File spd = new File(dir, "trailingdir ");
    System.out.println("file mkdir(\"trailingdir \") returned " + spd.mkdir());
    try (var names = Files.list(Path.of(dir))) {
      System.out.println("file directory now holds: " + names.map(p -> "[" + p.getFileName() + "]").sorted().toList());
    }
  }

  static void tz(boolean printDefault) {
    for (String id : List.of("EST", "MST", "HST")) {
      TimeZone z = TimeZone.getTimeZone(id);
      System.out.println("tz " + id + ": rawOffsetHours=" + z.getRawOffset() / 3_600_000.0 + " useDaylightTime=" + z.useDaylightTime()
          + " toZoneId=" + z.toZoneId() + " SHORT_IDS=" + ZoneId.SHORT_IDS.get(id));
    }
    // JDK 25 prints its warning on every TimeZone.getTimeZone call with a three-letter ID, not once per run.
    for (int i = 1; i <= 2; i++) System.out.println("tz PST call " + i + ": id=" + TimeZone.getTimeZone("PST").getID());
    if (printDefault) System.out.println("tz default=" + TimeZone.getDefault().getID());
  }

  static void locale() {
    System.out.println("locale java.locale.providers=" + System.getProperty("java.locale.providers"));
    ZonedDateTime t = ZonedDateTime.of(2026, 12, 3, 14, 5, 0, 0, ZoneId.of("UTC"));
    for (String tag : List.of("en-US", "en-GB", "de-DE", "fr-FR", "vi-VN", "ja-JP", "en-IN")) {
      Locale l = Locale.forLanguageTag(tag);
      System.out.println("locale " + tag + " date MEDIUM: " + esc(DateTimeFormatter.ofLocalizedDateTime(FormatStyle.MEDIUM).withLocale(l).format(t)));
      System.out.println("locale " + tag + " date FULL: " + esc(DateTimeFormatter.ofLocalizedDate(FormatStyle.FULL).withLocale(l).format(t)));
      System.out.println("locale " + tag + " currency: " + esc(NumberFormat.getCurrencyInstance(l).format(1234567.891)));
      System.out.println("locale " + tag + " compact: " + esc(NumberFormat.getCompactNumberInstance(l, NumberFormat.Style.SHORT).format(1234567)));
    }
    DecimalFormat df = new DecimalFormat("");
    System.out.println("locale new DecimalFormat(\"\"): maxFractionDigits=" + df.getMaximumFractionDigits() + " format(1.23456789)=" + df.format(1.23456789));
  }

  @SuppressWarnings("removal")
  static void removed() {
    Thread th = Thread.currentThread();
    try { th.suspend(); System.out.println("removed Thread.suspend() returned"); } catch (Throwable t) { System.out.println("removed Thread.suspend() threw " + err(t)); }
    try { th.resume(); System.out.println("removed Thread.resume() returned"); } catch (Throwable t) { System.out.println("removed Thread.resume() threw " + err(t)); }
    try { System.out.println("removed Thread.countStackFrames() returned " + th.countStackFrames()); } catch (Throwable t) { System.out.println("removed Thread.countStackFrames() threw " + err(t)); }
    try { new ThreadGroup("empty").stop(); System.out.println("removed ThreadGroup.stop() on an empty group returned"); } catch (Throwable t) { System.out.println("removed ThreadGroup.stop() threw " + err(t)); }
    try { th.stop(); System.out.println("removed Thread.stop() returned"); } catch (Throwable t) { System.out.println("removed Thread.stop() threw " + err(t)); }
  }

  static final CountDownLatch FINALIZED = new CountDownLatch(1);

  static class WithFinalizer {
    @SuppressWarnings({"removal", "deprecation"})
    @Override protected void finalize() { FINALIZED.countDown(); }
  }

  @SuppressWarnings({"removal", "deprecation"})
  static void finalizeCheck() throws InterruptedException {
    new WithFinalizer();
    boolean ran = false;
    for (int i = 0; i < 5 && !ran; i++) {
      System.gc();
      System.runFinalization();
      ran = FINALIZED.await(1, TimeUnit.SECONDS);
    }
    System.out.println("finalize finalizer ran=" + ran);
  }

  static void tls() throws Exception {
    String d = Security.getProperty("jdk.tls.disabledAlgorithms");
    System.out.println("tls jdk.tls.disabledAlgorithms has TLS_RSA_*: " + d.contains("TLS_RSA_*")
        + "; has rsa_pkcs1_sha1 usage HandshakeSignature: " + d.contains("rsa_pkcs1_sha1 usage HandshakeSignature"));
    SSLParameters p = SSLContext.getDefault().getDefaultSSLParameters();
    List<String> rsa = Arrays.stream(p.getCipherSuites()).filter(s -> s.startsWith("TLS_RSA_")).toList();
    System.out.println("tls default client cipher suites=" + p.getCipherSuites().length + ", of which TLS_RSA_*=" + rsa.size() + " " + rsa);
    System.out.println("tls default protocols=" + Arrays.toString(p.getProtocols()));
    System.out.println("tls jdk.includeInExceptions=" + Security.getProperty("jdk.includeInExceptions"));
    try { InetAddress.getByName("no-such-host.invalid"); } catch (UnknownHostException e) { System.out.println("tls UnknownHostException message=" + e.getMessage()); }
  }

  /** Allocates short-lived arrays until {@code <dir>/stop} exists, so that jstat can read the counters. */
  static void alloc(String dir) throws Exception {
    Path stop = Path.of(dir, "stop");
    System.out.println("alloc READY pid=" + ProcessHandle.current().pid());
    long sink = 0;
    while (!Files.exists(stop)) {
      for (int i = 0; i < 10_000; i++) sink += new byte[256].length;
      Thread.sleep(1);
    }
    System.out.println("alloc stopped " + (sink > 0));
  }

  static class LabException extends Exception {
    LabException(int i) { super("lab " + i); }
  }

  static void exceptions() {
    int caught = 0;
    for (int i = 0; i < 20; i++) {
      try { throw new LabException(i); } catch (LabException e) { caught++; }
    }
    System.out.println("exceptions caught=" + caught);
  }

  static int work(int n) { return n * 31 + 7; }

  static void work() {
    int s = 0;
    for (int i = 0; i < 1000; i++) s += work(i);
    System.out.println("work sum=" + s);
  }

  /** Keeps one thread on the CPU for about 1.5 s so that a CPU-time sampler has something to sample. */
  static void spin() {
    long end = System.nanoTime() + 1_500_000_000L;
    long s = 0;
    while (System.nanoTime() < end) for (int i = 0; i < 100_000; i++) s += work(i);
    System.out.println("spin done " + (s != 0));
  }
}
