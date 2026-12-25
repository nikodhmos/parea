package android.os;

import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

/** The pretend phone: its clock, what it is allowed to do, and a diary of what the app did to it. */
public final class Rig {
    // ───────── the clock stands still until a test moves it ─────────

    private static final class Due { long at, n; Runnable job; }
    private static final PriorityQueue<Due> line = new PriorityQueue<>(Comparator.<Due>comparingLong(d -> d.at).thenComparingLong(d -> d.n));
    private static long up = 3600000L, count;
    /** What the clock on the wall is ahead of the time since boot. Changing it is what "setting the clock" does. */
    public static volatile long wall;

    public static long up() { synchronized (line) { return up; } }
    public static long now() { return up() + wall; }

    public static Object after(long ms, Runnable job) {
        synchronized (line) { Due d = new Due(); d.at = up + Math.max(0, ms); d.n = count++; d.job = job; line.add(d); return d; }
    }
    public static void off(Object due) { synchronized (line) { line.remove(due); } }

    /** Everything that is due happens, in order, each at its own time. */
    public static void pass(long ms) {
        long end = up() + ms;
        for (; ; calm()) {
            Due d;
            synchronized (line) { d = line.peek(); if (d == null || d.at > end) { up = Math.max(up, end); break; } line.poll(); up = Math.max(up, d.at); }
            d.job.run();
        }
    }

    /** Object.wait(ms), by this clock. */
    public static void nap(final Object lock, long ms) throws InterruptedException {
        Object d = after(ms, () -> { synchronized (lock) { lock.notifyAll(); } });
        lock.wait();
        off(d);
    }

    /** Wait until the app has nothing left to do right now, and its requests are answered. */
    public static void calm() {
        for (int still = 0; still < 2; ) {
            boolean busy = false;
            for (Looper l : Looper.all) busy |= l.busy.get() > 0;
            for (Thread t : Thread.getAllStackTraces().keySet()) {
                String n = t.getName();
                if ((n.startsWith("pool-") || n.startsWith("sos")) && t.getState() != Thread.State.WAITING && t.getState() != Thread.State.TIMED_WAITING) busy = true;
            }
            still = busy ? 0 : still + 1;
            try { Thread.sleep(busy ? 1 : 2); } catch (InterruptedException e) { return; }
        }
    }

    // ───────── the phone ─────────

    public static final Map<String, String> strings = new HashMap<>();
    public static final Map<Integer, String> names = new HashMap<>();
    public static final Set<String> granted = Collections.synchronizedSet(new HashSet<String>());
    /** Notices allowed; no battery limit; the location switch; the lock screen, and whether it has a PIN. */
    public static volatile boolean notify = true, unlimited = true, location = true, locked, secure = true, asking;
    /** How much later than asked an ordinary alarm goes off. In deep sleep that can be an hour or more. */
    public static volatile long late;
    public static android.content.Context app;
    public static java.io.File dir;
    public static final Map<String, android.app.Notification> shade = new ConcurrentHashMap<>();
    public static final Map<String, android.app.NotificationChannel> channels = new ConcurrentHashMap<>();
    public static volatile android.location.Location last;
    public static final Map<String, Long> asked = new ConcurrentHashMap<>();
    public static volatile android.location.LocationListener ear;
    public static volatile Handler earHand;
    public static volatile android.hardware.TriggerEventListener motion;
    public static volatile android.net.ConnectivityManager.NetworkCallback net;

    public static synchronized void say(String s) { System.out.println(s); System.out.flush(); }
    public static String text(int id) { String n = names.get(id); return n == null ? "?" + id : strings.getOrDefault(n, "?" + n); }
}
