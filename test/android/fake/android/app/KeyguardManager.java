package android.app;

import android.os.Rig;

public class KeyguardManager {
    public abstract static class KeyguardDismissCallback { }
    public boolean isKeyguardLocked() { return Rig.locked; }
    public boolean isDeviceSecure() { return Rig.secure; }
    public boolean isDeviceLocked() { return Rig.locked && Rig.secure; }
    /** Shows the PIN pad; a phone without a PIN just opens. */
    public void requestDismissKeyguard(Activity a, KeyguardDismissCallback c) { if (!Rig.locked) return; if (Rig.secure) { Rig.asking = true; Rig.say("PIN?"); } else Rig.locked = false; }
}
