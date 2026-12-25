package android.os;
import java.util.*;

public final class PowerManager { public static final int PARTIAL_WAKE_LOCK = 1; public boolean isIgnoringBatteryOptimizations(String p) { return Rig.unlimited; } public WakeLock newWakeLock(int f, String tag) { return new WakeLock(); }
  public final class WakeLock { volatile boolean on; public void setReferenceCounted(boolean b) { } public void acquire(long ms) { on = true; } public void acquire() { on = true; } public boolean isHeld() { return on; } public void release() { if (!on) throw new RuntimeException("WakeLock under-locked"); on = false; } } }
