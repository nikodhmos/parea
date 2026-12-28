package android.content;

/** Android keeps the phone awake while somebody is hearing something, for ten seconds at most. */
public abstract class BroadcastReceiver {
    public static class PendingResult {
        private final android.os.PowerManager.WakeLock hold = new android.os.PowerManager().newWakeLock(1, "broadcast");
        PendingResult() { hold.acquire(10000); }
        public void finish() { hold.release(); }
    }
    public abstract void onReceive(Context c, Intent i);
    public PendingResult goAsync() { return new PendingResult(); }
}
