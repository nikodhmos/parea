package gr.parea.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.PowerManager;
import android.os.SystemClock;

/** After a reboot or an update, every few minutes while sharing, and when a button in one of our notices is pressed. */
public final class Boot extends BroadcastReceiver {
    static final String TICK = "gr.parea.app.TICK", PULSE = "gr.parea.app.PULSE", SOS = "gr.parea.app.SOS", STOP = "gr.parea.app.STOP", SAW = "gr.parea.app.SAW",
            REPLY = "gr.parea.app.REPLY", FOUND = "gr.parea.app.FOUND";
    private static final long EVERY = 12 * 60000L;
    private static PowerManager.WakeLock start;            // kept here, because Android complains about one that is forgotten while it is on
    private static volatile long next;                     // when the alarm is due; 0 in a process that has not set one yet

    @Override public void onReceive(Context c, Intent i) {
        String what = String.valueOf(i.getAction());
        if (what.equals(SOS)) { Call.arm(c, 5); return; }
        if (what.equals(STOP)) {                                                 // called off, in the last second perhaps
            if (Call.state == Call.COUNTING || !Unlock.locked(c)) Call.stop(c); else c.startActivity(Sos.fine(c));
            return;
        }
        if (what.equals(SAW)) { Note.saw(c, i); return; }
        if (what.equals(REPLY)) { Note.answer(c.getApplicationContext(), i); return; }
        if (what.equals(FOUND)) { Note.found(c); return; }
        if (what.equals(PULSE)) {
            pulse(c);
            Beacon b = Beacon.self;
            if (b != null) b.pulse();
            return;
        }
        Siren.back(c);                                                           // switched off in the middle of an alarm: the volume as it was
        look(c);
    }

    /**
     * Is everything still running? The next alarm is set before anything else
     * is tried: whatever goes wrong this time, it goes on in a few minutes.
     */
    static void look(Context c) {
        arm(c);
        if (Store.links(c).isEmpty()) return;
        Beacon b = Beacon.self;
        if (b != null) { b.tick(); return; }
        PowerManager p = (PowerManager) c.getSystemService(Context.POWER_SERVICE);
        if (start == null) (start = p.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "parea:start")).setReferenceCounted(false);
        start.acquire(30000);                                                    // or the phone falls asleep before the service is up
        if (!Store.always(c) || !Beacon.start(c)) Note.stopped(c);
    }

    /** Android's own list of jobs has come by as well. If the alarm got lost, this is the way back. */
    static void second(Context c) { if (Beacon.self == null || SystemClock.elapsedRealtime() > next + 3 * 60000L) look(c); }

    /** On the charger battery doesn't matter, and Android lets the phone wake up for a moment every minute. */
    static void pulse(Context c) {
        AlarmManager m = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        PendingIntent next = PendingIntent.getBroadcast(c, 5, new Intent(c, Boot.class).setAction(PULSE), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        if (!Beacon.plugged || Beacon.self == null && Store.links(c).isEmpty()) { m.cancel(next); return; }
        try {
            m.setExactAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, SystemClock.elapsedRealtime() + 60000, next);
        } catch (SecurityException e) {                                          // exact alarms are switched off: then only while the phone is awake
            m.cancel(next);
        }
    }

    /** Every 12 minutes, even in deep sleep, for as long as something is shared. */
    static void arm(Context c) { arm(c, EVERY); }

    /** At the exact time: an ordinary alarm may come an hour late, and until then nobody knows if the line is alive. */
    static void arm(Context c, long in) {
        AlarmManager m = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        PendingIntent tick = PendingIntent.getBroadcast(c, 3, new Intent(c, Boot.class).setAction(TICK), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        boolean on = !Store.links(c).isEmpty();
        Again.arm(c, on);
        if (!on) { m.cancel(tick); next = 0; return; }
        long at = next = SystemClock.elapsedRealtime() + in;
        try {
            m.setExactAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, at, tick);
        } catch (SecurityException e) {                                          // switched off for this app in Android's settings
            m.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, at, tick);
        }
    }
}
