import java.lang.System.Logger;
import java.lang.System.Logger.Level;

/** T-65 lab, System.Logger and java.util.logging. Logs one line per level and counts supplier calls. */
public class LogLab {
    static int supplierCalls;

    public static void main(String[] args) {
        Logger log = System.getLogger("lab.orders");
        System.out.println("logger class = " + log.getClass().getName());
        for (Level l : new Level[] {Level.TRACE, Level.DEBUG, Level.INFO, Level.WARNING, Level.ERROR}) {
            System.out.println(l + " isLoggable=" + log.isLoggable(l));
            log.log(l, "System.Logger level {0}, order id={1}", l, 42);
        }
        log.log(Level.DEBUG, () -> { supplierCalls++; return "expensive debug text"; });
        System.out.println("supplier calls for a DEBUG message = " + supplierCalls);
    }
}
