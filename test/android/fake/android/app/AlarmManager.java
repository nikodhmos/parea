package android.app;

import android.os.Rig;
import java.util.*;

public class AlarmManager {
    public static final int ELAPSED_REALTIME_WAKEUP = 2;
    private static final Map<String, Object> set = new HashMap<>();

    /** Some phones throw an app's alarms away. */
    public static void lose() { synchronized (Rig.app.getSystemService("alarm")) { for (Object d : set.values()) Rig.off(d); set.clear(); } }
    public static int count() { return set.size(); }

    public synchronized void cancel(PendingIntent p) { Object d = set.remove(p.i.action); if (d != null) Rig.off(d); }
    private synchronized void put(long at, PendingIntent p) { cancel(p); set.put(p.i.action, Rig.alarm(at - Rig.up(), p::send)); }
    public void setAndAllowWhileIdle(int type, long at, PendingIntent p) { Rig.say("ALARM inexact"); put(at + Rig.late, p); }
    public void setExactAndAllowWhileIdle(int type, long at, PendingIntent p) {
        if (!Rig.granted.contains("android.permission.USE_EXACT_ALARM") && !Rig.granted.contains("android.permission.SCHEDULE_EXACT_ALARM")) throw new SecurityException("exact alarms");
        Rig.say("ALARM exact");
        put(at, p);
    }
}
