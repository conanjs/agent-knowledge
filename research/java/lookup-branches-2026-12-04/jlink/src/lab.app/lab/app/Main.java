package lab.app;

import java.net.http.HttpClient;

public class Main {
    public static void main(String[] args) {
        System.Logger log = System.getLogger("lab.app");
        System.out.println("logger class = " + log.getClass().getName());
        log.log(System.Logger.Level.INFO, "started; HttpClient version = {0}", HttpClient.newHttpClient().version());
        log.log(System.Logger.Level.DEBUG, "debug line");
        System.out.println("modules in boot layer: " + ModuleLayer.boot().modules().size());
    }
}
