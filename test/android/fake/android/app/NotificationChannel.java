package android.app;
import java.util.*;

public final class NotificationChannel { public String id, sound = "default"; public int importance; public NotificationChannel(String id, CharSequence n, int i) { this.id = id; importance = i; } public void enableVibration(boolean b) { } public void setVibrationPattern(long[] p) { } public void setSound(android.net.Uri u, android.media.AudioAttributes a) { sound = "" + u; } public void setShowBadge(boolean b) { } public int getImportance() { return importance; } }
