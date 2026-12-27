package android.os;

import java.util.*;

public final class PowerManager {
    public static final int PARTIAL_WAKE_LOCK = 1;
    private static final Set<WakeLock> all = Collections.synchronizedSet(new HashSet<WakeLock>());
    public static boolean held() { synchronized (all) { return !all.isEmpty(); } }

    public boolean isIgnoringBatteryOptimizations(String p) { return Rig.unlimited; }
    public boolean isInteractive() { return Rig.screen; }
    public boolean isPowerSaveMode() { return Rig.saver >= 0; }
    public int getLocationPowerSaveMode() { return Math.max(0, Rig.saver); }
    public WakeLock newWakeLock(int f, String tag) { return new WakeLock(); }

    /** As in Android: not counted, and every new timeout takes the place of the one before. */
    public final class WakeLock {
        private Object end;
        public void setReferenceCounted(boolean b) { }
        public void acquire() { all.add(this); }
        public synchronized void acquire(long ms) { if (end != null) Rig.off(end); all.add(this); end = Rig.after(ms, () -> all.remove(this)); }
        public boolean isHeld() { return all.contains(this); }
        public synchronized void release() { if (end != null) Rig.off(end); end = null; all.remove(this); }
    }
}
