package android.os;

import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

/** The pretend phone: its clock, what it is allowed to do, and a diary of what the app did to it. */
public final class Rig {
    // ───────── the clock stands still until a test moves it ─────────

    private static final class Due { long at, n; Runnable job; }
    private static PriorityQueue<Due> queue() { return new PriorityQueue<>(Comparator.<Due>comparingLong(d -> d.at).thenComparingLong(d -> d.n)); }
    /** Alarms go by the time since boot and wake the phone up. Everything else only gets on while the processor is awake. */
    private static final PriorityQueue<Due> line = queue(), soft = queue();
    private static long up = 3600000L, awake = 3600000L, count;
    /** In a drawer, screen off: the processor sleeps as soon as nobody holds it awake. */
    public static volatile boolean doze;
    /** What the clock on the wall is ahead of the time since boot. Changing it is what "setting the clock" does. */
    public static volatile long wall;

    public static long up() { synchronized (line) { return up; } }
    public static long now() { return up() + wall; }

    public static long uptime() { synchronized (line) { return awake; } }

    private static Object put(PriorityQueue<Due> q, long at, Runnable job) { synchronized (line) { Due d = new Due(); d.at = at; d.n = count++; d.job = job; q.add(d); return d; } }
    public static Object alarm(long ms, Runnable job) { return put(line, up() + Math.max(0, ms), job); }
    public static Object after(long ms, Runnable job) { return put(soft, uptime() + Math.max(0, ms), job); }
    public static void off(Object due) { synchronized (line) { line.remove(due); soft.remove(due); } }

    /** Everything that is due happens, in order, each at its own time. */
    public static void pass(long ms) {
        long end = up() + ms;
        for (; ; calm()) {
            Due d;
            synchronized (line) {
                boolean on = !doze || PowerManager.held();
                Due a = line.peek(), s = on ? soft.peek() : null;
                long atA = a == null ? Long.MAX_VALUE : Math.max(up, a.at), atS = s == null ? Long.MAX_VALUE : up + Math.max(0, s.at - awake), at = Math.min(atA, atS);
                if (at > end) { if (on) awake += end - up; up = Math.max(up, end); break; }
                if (on) awake += at - up;
                up = at;
                d = atS <= atA ? soft.poll() : line.poll();
            }
            d.job.run();
        }
    }

    /** The network needs this much time with the processor awake. Whoever falls asleep in the middle of it finds nobody there afterwards. */
    public static void takes(long ms) throws java.io.IOException {
        if (!doze) return;
        long from = up();
        SystemClock.sleep(ms);
        if (up() - from > ms + 20000) throw new java.net.SocketTimeoutException("slept through it");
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
                if ((n.startsWith("pool-") || n.startsWith("sos") || n.equals("ask")) && t.getState() != Thread.State.WAITING && t.getState() != Thread.State.TIMED_WAITING) busy = true;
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
    public static volatile boolean notify = true, unlimited = true, location = true, locked, secure = true;
    /** On the charger, and with the screen on; and whoever in the app wants to hear about it. */
    public static volatile boolean plugged, screen;
    public static volatile android.content.BroadcastReceiver events;
    /** An address from Google for whoever asks. The next one is another. */
    public static volatile int addresses;
    /** What the battery saver does to positions while the screen is off, as in PowerManager; -1 when it is not on. */
    public static volatile int saver = -1;
    /** Android doesn't let the app start by itself; its list of jobs knows about us. */
    public static volatile boolean refuse, job;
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
    /** How the phone lies, as its accelerometer feels it. null: there is none that works. */
    public static volatile float[] pose = { 0.1f, 0.2f, 9.8f };
    /** Which way its compass feels the earth's field, in microtesla. null: it doesn't answer. Or the phone has none at all. */
    public static volatile float[] north = { 20f, 12f, -39f };
    public static volatile boolean noCompass;
    /** "Do not disturb" is on. */
    public static volatile boolean dnd;
    /** Google's own services are on this phone. An SOS may fill its locked screen. Somebody is listening to music. */
    public static volatile boolean google = true, full = true, music;
    /** What the phone does with sound just now, as in AudioManager: 2 is a phone call, -2 the same on the loudspeaker. And where sound can come out: 1 the ear piece, 2 the speaker, 8 Bluetooth … */
    public static volatile int talk;
    public static final List<Integer> outputs = new java.util.concurrent.CopyOnWriteArrayList<>(Arrays.asList(1, 2));
    public static volatile android.net.ConnectivityManager.NetworkCallback net;
    public static volatile android.net.Network wifi;

    public static volatile float hit;                      // how hard the phone gets knocked next
    public static volatile boolean shaky;                  // somebody holds it
    public static synchronized void say(String s) { System.out.println(s); System.out.flush(); }
    public static String text(int id) { String n = names.get(id); return n == null ? "?" + id : strings.getOrDefault(n, "?" + n); }
}
