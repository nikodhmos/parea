package gr.parea.app;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Context;

/** Android's own PIN pad, from version 8 on. In a class by itself, because older versions don't know what it is built on. */
final class Unlock extends KeyguardManager.KeyguardDismissCallback {
    private final Sos back;

    private Unlock(Sos back) { this.back = back; }

    private static KeyguardManager keys(Context c) { return (KeyguardManager) c.getSystemService(Context.KEYGUARD_SERVICE); }

    /** Does this phone want a PIN, pattern or finger right now? */
    static boolean locked(Context c) { return keys(c).isDeviceLocked(); }

    /** Asks for it. `back` hears whether it was right; without it the phone just opens. */
    static void ask(Activity a, Sos back) { keys(a).requestDismissKeyguard(a, back == null ? null : new Unlock(back)); }

    @Override public void onDismissSucceeded() { back.unlocked(true); }
    @Override public void onDismissCancelled() { back.unlocked(false); }
    @Override public void onDismissError() { back.unlocked(false); }
}
