package gr.parea.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** After a reboot or an update, every few minutes while sharing, and when a button in one of our notices is pressed. */
public final class Boot extends BroadcastReceiver {
    static final String TICK = "gr.parea.app.TICK", SOS = "gr.parea.app.SOS", STOP = "gr.parea.app.STOP", SAW = "gr.parea.app.SAW";

    @Override public void onReceive(Context c, Intent i) {
        String what = String.valueOf(i.getAction());
        if (what.equals(SOS)) { Call.arm(c, 5); return; }
        if (what.equals(STOP)) {                                                 // called off, in the last second perhaps
            if (Call.state == Call.COUNTING || !Unlock.locked(c)) Call.stop(c); else c.startActivity(Sos.fine(c));
            return;
        }
        if (what.equals(SAW)) { Note.saw(c, i); return; }
        Beacon b = Beacon.self;
        if (b != null) b.tick();
        else if (!Store.links(c).isEmpty() && Store.always(c)) Beacon.start(c);
    }
}
