package gr.parea.app;

import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.IBinder;

/**
 * Keeps the app alive while an SOS sounds on a phone where nothing else of ours
 * is running, because its owner doesn't share in the background. Without it
 * Android would stop the sound after a few seconds.
 */
public final class Alarm extends Service {
    private static boolean on;

    static synchronized void start(Context c) {
        if (on) return;
        Intent i = new Intent(c, Alarm.class);
        try {
            if (Build.VERSION.SDK_INT >= 26) Context.class.getMethod("startForegroundService", Intent.class).invoke(c, i); else c.startService(i);
            on = true;
        } catch (Exception e) { /* Android says no: it sounds for as long as it lets us */ }
    }

    static synchronized void stop(Context c) {
        if (!on) return;
        on = false;
        c.stopService(new Intent(c, Alarm.class));
    }

    @Override public int onStartCommand(Intent i, int flags, int id) {
        Note.channels(this);
        try { startForeground(6, Note.sounding(this)); } catch (RuntimeException e) { /* it goes on without */ }
        return START_NOT_STICKY;
    }

    @Override public IBinder onBind(Intent i) { return null; }
}
