package android.app;

/** Only for compiling against an older SDK; the phone has the real one. */
public final class NotificationChannel {
    public NotificationChannel(String id, CharSequence name, int importance) { throw new RuntimeException("stub"); }
    public void enableVibration(boolean on) { }
    public void setVibrationPattern(long[] pattern) { }
    public void setSound(android.net.Uri sound, android.media.AudioAttributes attributes) { }
    public void setShowBadge(boolean on) { }
    public int getImportance() { return 0; }
}
