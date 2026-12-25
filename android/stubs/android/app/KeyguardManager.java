package android.app;

/** What newer Android versions have. Only for the compiler; the phone brings its own. */
public class KeyguardManager {
    public abstract static class KeyguardDismissCallback {
        public void onDismissError() { }
        public void onDismissSucceeded() { }
        public void onDismissCancelled() { }
    }
    public native boolean isDeviceLocked();
    public native void requestDismissKeyguard(Activity a, KeyguardDismissCallback c);
}
