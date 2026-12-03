package com.example;

import java.io.*;
import java.nio.file.*;
import java.util.function.BinaryOperator;

/**
 * Lab for T-117. Modes:
 *   write <dir>                     writes the test streams
 *   read <file>                     reads with whatever JVM-wide filter / factory is configured
 *   stream <pattern> <file>         reads with a per-stream filter built by Config.createFilter
 *   late-filter <file>              calls setObjectInputFilter after readObject
 *   late-factory <file>             calls Config.setSerialFilterFactory after a stream was created
 */
public class DeserLab {

    public record Order(String id, int qty) implements Serializable {}

    /** A linked chain: each node nests one readObject call deeper. */
    public static class Node implements Serializable {
        private static final long serialVersionUID = 1L;
        Node next;
    }

    /**
     * A filter factory. Constructor call: (null, JVM-wide filter) -> keep the JVM-wide filter.
     * setObjectInputFilter call: (JVM-wide filter, stream filter) -> both must pass, undecided classes rejected.
     */
    public static class MergeFactory implements BinaryOperator<ObjectInputFilter> {
        public ObjectInputFilter apply(ObjectInputFilter current, ObjectInputFilter requested) {
            System.out.println("MergeFactory.apply(current=" + current + ", requested=" + requested + ")");
            if (current == null) {
                return requested;
            }
            return ObjectInputFilter.rejectUndecidedClass(ObjectInputFilter.merge(requested, current));
        }
    }

    /** The same, but it also wraps the JVM-wide filter in rejectUndecidedClass at construction: a pitfall. */
    public static class EagerFactory implements BinaryOperator<ObjectInputFilter> {
        public ObjectInputFilter apply(ObjectInputFilter current, ObjectInputFilter requested) {
            System.out.println("EagerFactory.apply(current=" + current + ", requested=" + requested + ")");
            ObjectInputFilter f = requested == null ? current : ObjectInputFilter.merge(requested, current);
            return f == null ? null : ObjectInputFilter.rejectUndecidedClass(f);
        }
    }

    static int calls;

    /** Wraps a filter: prints each decision about a class and every REJECTED one; counts all calls. */
    static ObjectInputFilter tracing(ObjectInputFilter inner) {
        return info -> {
            calls++;
            ObjectInputFilter.Status s = inner.checkInput(info);
            if (info.serialClass() != null || s == ObjectInputFilter.Status.REJECTED) {
                System.out.println("filter -> " + s + " class=" + (info.serialClass() == null ? null : info.serialClass().getName())
                        + " arrayLength=" + info.arrayLength() + " depth=" + info.depth()
                        + " refs=" + info.references() + " bytes=" + info.streamBytes());
            }
            return s;
        };
    }

    public static void main(String[] args) throws Exception {
        switch (args[0]) {
            case "write" -> write(Path.of(args[1]));
            case "read" -> read(Path.of(args[1]), null);
            case "stream" -> read(Path.of(args[2]), tracing(ObjectInputFilter.Config.createFilter(args[1])));
            case "late-filter" -> lateFilter(Path.of(args[1]));
            case "late-factory" -> lateFactory(Path.of(args[1]));
            default -> throw new IllegalArgumentException(args[0]);
        }
    }

    static void write(Path dir) throws IOException {
        Files.createDirectories(dir);
        save(dir.resolve("order.ser"), new Order("A-1", 3));
        save(dir.resolve("gadget.ser"), new com.other.Gadget());
        save(dir.resolve("array.ser"), new int[100_000]);
        Node head = new Node();
        Node n = head;
        for (int i = 1; i < 50; i++) { n.next = new Node(); n = n.next; }   // 50 nodes deep
        save(dir.resolve("deep.ser"), head);
        Order[] many = new Order[200];
        for (int i = 0; i < many.length; i++) many[i] = new Order("O-" + i, i);
        save(dir.resolve("many.ser"), many);
        try (var s = Files.list(dir)) {
            s.sorted().forEach(p -> { try { System.out.println(p.getFileName() + " " + Files.size(p) + " bytes"); } catch (IOException e) { throw new UncheckedIOException(e); } });
        }
    }

    static void save(Path p, Object o) throws IOException {
        try (var out = new ObjectOutputStream(Files.newOutputStream(p))) { out.writeObject(o); }
    }

    static void read(Path p, ObjectInputFilter streamFilter) {
        System.out.println("JVM-wide filter: " + ObjectInputFilter.Config.getSerialFilter());
        try (var in = new ObjectInputStream(Files.newInputStream(p))) {
            if (streamFilter != null) in.setObjectInputFilter(streamFilter);
            Object o = in.readObject();
            System.out.println("RESULT " + p.getFileName() + ": OK " + o.getClass().getName() + " (stream filter calls=" + calls + ")");
        } catch (Throwable t) {
            if (calls > 0) System.out.println("stream filter calls=" + calls);
            System.out.println("RESULT " + p.getFileName() + ": " + t.getClass().getName() + ": " + t.getMessage());
        }
    }

    static void lateFilter(Path p) throws Exception {
        try (var in = new ObjectInputStream(Files.newInputStream(p))) {
            in.readObject();
            in.setObjectInputFilter(ObjectInputFilter.Config.createFilter("!*"));
            System.out.println("RESULT late-filter: no exception");
        } catch (IllegalStateException e) {
            System.out.println("RESULT late-filter: " + e.getClass().getName() + ": " + e.getMessage());
        }
    }

    static void lateFactory(Path p) throws Exception {
        try (var in = new ObjectInputStream(Files.newInputStream(p))) { in.readObject(); }
        try {
            ObjectInputFilter.Config.setSerialFilterFactory(new MergeFactory());
            System.out.println("RESULT late-factory: no exception");
        } catch (IllegalStateException e) {
            System.out.println("RESULT late-factory: " + e.getClass().getName() + ": " + e.getMessage());
        }
    }
}
