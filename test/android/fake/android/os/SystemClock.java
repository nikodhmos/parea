package android.os;

public final class SystemClock {
    public static long elapsedRealtime() { return Rig.up(); }
    public static long uptimeMillis() { return Rig.uptime(); }
    public static long elapsedRealtimeNanos() { return Rig.up() * 1000000L; }
    public static void sleep(long ms) { Object lock = new Object(); synchronized (lock) { try { Rig.nap(lock, ms); } catch (InterruptedException e) { /* go on */ } } }
}
