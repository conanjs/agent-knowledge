/** ScopedValue as previewed in JDK 21 (JEP 446): runWhere was removed by JDK 24 (JEP 487). */
public class ScopedValue21 {
  static final ScopedValue<String> ID = ScopedValue.newInstance();

  public static void main(String[] args) {
    ScopedValue.runWhere(ID, "req-21", () -> System.out.println("ScopedValue21 runWhere: " + ID.get()));
  }
}
