package android.os;

import java.util.List;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;

public final class Looper {
    static final List<Looper> all = new CopyOnWriteArrayList<>();
    private static Looper main;
    final AtomicInteger busy = new AtomicInteger();
    private final ExecutorService run;

    Looper(String name) { run = Executors.newSingleThreadExecutor(r -> { Thread t = new Thread(r, name); t.setDaemon(true); return t; }); all.add(this); }
    public static synchronized Looper getMainLooper() { if (main == null) main = new Looper("main"); return main; }
    public static Looper myLooper() { return getMainLooper(); }

    boolean exec(Runnable r) {
        busy.incrementAndGet();
        try {
            run.execute(() -> { try { r.run(); } catch (Throwable t) { Rig.say("CRASH " + t); t.printStackTrace(System.out); } finally { busy.decrementAndGet(); } });
            return true;
        } catch (RejectedExecutionException e) { busy.decrementAndGet(); return false; }
    }
    void quit() { run.shutdown(); all.remove(this); }
}
