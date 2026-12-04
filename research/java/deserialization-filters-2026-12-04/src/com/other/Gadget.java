package com.other;

import java.io.IOException;
import java.io.ObjectInputStream;
import java.io.Serializable;

/** Stands in for a "gadget": a class whose readObject has a side effect. */
public class Gadget implements Serializable {
    private static final long serialVersionUID = 1L;
    public String command = "touch /tmp/pwned";

    private void readObject(ObjectInputStream in) throws IOException, ClassNotFoundException {
        in.defaultReadObject();
        System.out.println("SIDE EFFECT: Gadget.readObject ran with command=" + command);
    }
}
