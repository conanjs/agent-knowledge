import java.lang.System.Logger;
import java.text.MessageFormat;
import java.util.ResourceBundle;

/** A System.LoggerFinder found by ServiceLoader: replaces the default backend. */
public class LabLoggerFinder extends System.LoggerFinder {
    @Override
    public Logger getLogger(String name, Module module) {
        return new Logger() {
            public String getName() { return name; }
            public boolean isLoggable(Level level) { return true; }
            public void log(Level level, ResourceBundle bundle, String msg, Throwable thrown) {
                System.out.println("[lab-finder] " + level + " " + name + ": " + msg);
            }
            public void log(Level level, ResourceBundle bundle, String format, Object... params) {
                System.out.println("[lab-finder] " + level + " " + name + ": " + MessageFormat.format(format, params));
            }
        };
    }
}
