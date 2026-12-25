package android.app;

import android.os.Handler;
import android.os.Rig;

public class KeyguardManager {
    public abstract static class KeyguardDismissCallback { public void onDismissError() { } public void onDismissSucceeded() { } public void onDismissCancelled() { } }
    public boolean isKeyguardLocked() { return Rig.locked; }
    public boolean isDeviceSecure() { return Rig.secure; }
    public boolean isDeviceLocked() { return Rig.locked && Rig.secure; }
    /** Shows the PIN pad; a phone without a PIN just opens. */
    public void requestDismissKeyguard(Activity a, KeyguardDismissCallback c) {
        if (!Rig.locked) { if (c != null) new Handler().post(c::onDismissError); return; }
        ask(c == null ? null : c::onDismissSucceeded, c == null ? null : c::onDismissCancelled);
    }

    private static Runnable yes, no;
    /** The PIN pad is on the screen. What happens after the right PIN, and if somebody gives up. */
    public static void ask(Runnable right, Runnable given) { yes = right; no = given; Rig.say("PIN?"); if (!Rig.secure) typed(true); }
    public static void typed(boolean right) {
        Runnable r = right ? yes : no;
        yes = no = null;
        if (right) Rig.locked = false;
        if (r != null) new Handler().post(r);
    }
}
