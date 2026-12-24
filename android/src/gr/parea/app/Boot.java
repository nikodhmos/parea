package gr.parea.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** After a reboot or an update, and every few minutes while sharing. */
public final class Boot extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        Beacon b = Beacon.self;
        if (b != null) b.tick();
        else if (!Store.links(c).isEmpty() && Store.always(c)) Beacon.start(c);
    }
}
