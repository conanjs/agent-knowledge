import module java.base;

/** Final features of Java 25 a service can adopt (JEP 506, 511, 513, plus 456 and 485). Compile with --release 25. */
public class Features25 {
  static final ScopedValue<String> REQUEST_ID = ScopedValue.newInstance();

  static class Base {
    Base() { describe(); }
    void describe() {}
  }

  static class Child extends Base {
    private final String name;

    Child(String name) {
      if (name == null || name.isBlank()) throw new IllegalArgumentException("name is blank");
      this.name = name; // JEP 513: a field may be assigned before super()
      super();
    }

    @Override void describe() {
      System.out.println("features flexible constructor body: Base() called describe(), which saw name=" + name);
    }
  }

  public static void main(String[] args) throws Exception {
    ScopedValue.where(REQUEST_ID, "req-42").run(() ->
        System.out.println("features scoped value inside run(): " + REQUEST_ID.get()));
    System.out.println("features scoped value bound after run() returned: " + REQUEST_ID.isBound());
    try {
      REQUEST_ID.orElse(null);
    } catch (NullPointerException e) {
      System.out.println("features ScopedValue.orElse(null) threw NullPointerException");
    }
    ScopedValue.where(REQUEST_ID, "req-43").run(() -> {
      Thread t = Thread.ofVirtual().start(() ->
          System.out.println("features thread started with Thread.ofVirtual() inside run() sees the value bound: " + REQUEST_ID.isBound()));
      try { t.join(); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    });
    new Child("orders");
    List<Integer> xs = List.of(1, 2, 3, 4, 5); // java.util.List through 'import module java.base'
    System.out.println("features module import declaration resolved List and Gatherers: "
        + xs.stream().gather(Gatherers.windowFixed(2)).toList());
    int count = 0;
    for (var _ : xs) count++; // JEP 456 unnamed variable
    System.out.println("features unnamed variable loop counted " + count);
  }
}
