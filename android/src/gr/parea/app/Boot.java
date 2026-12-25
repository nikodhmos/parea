package gr.parea.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** After a reboot or an update, every few minutes while sharing, and when a button in one of our notices is pressed. */
public final class Boot extends BroadcastReceiver {
    static final String TICK = "gr.parea.app.TICK", SOS = "gr.parea.app.SOS", STOP = "gr.parea.app.STOP", HUSH = "gr.parea.app.HUSH";

    @Override public void onReceive(Context c, Intent i) {
        String what = String.valueOf(i.getAction());
        if (what.equals(SOS)) { Call.arm(c, 5); return; }
        if (what.equals(STOP)) { Call.stop(c); return; }
        if (what.equals(HUSH)) { Note.hush(c, String.valueOf(i.getStringExtra("tag"))); return; }
        Beacon b = Beacon.self;
        if (b != null) b.tick();
        else if (!Store.links(c).isEmpty() && Store.always(c)) Beacon.start(c);
    }
}
