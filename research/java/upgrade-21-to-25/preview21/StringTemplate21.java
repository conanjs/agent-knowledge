/** String templates, a JDK 21 preview (JEP 430) withdrawn in JDK 23. */
public class StringTemplate21 {
  public static void main(String[] args) {
    String user = "ada";
    System.out.println(STR."string template: hello \{user}");
  }
}
