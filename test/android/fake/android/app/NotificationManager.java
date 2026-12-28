package android.app;
import java.util.*;

public class NotificationManager { public void notify(int id, Notification n) { notify(null, id, n); } public void notify(String tag, int id, Notification n) { android.os.Rig.shade.put(tag + ":" + id, n); android.os.Rig.say("NOTIFY " + tag + " " + n); } public void cancel(int id) { cancel(null, id); } public void cancel(String tag, int id) { if (android.os.Rig.shade.remove(tag + ":" + id) != null) android.os.Rig.say("CANCEL " + tag); } public static final int INTERRUPTION_FILTER_ALL = 1; public int getCurrentInterruptionFilter() { return android.os.Rig.dnd ? 2 : 1; } public boolean areNotificationsEnabled() { return android.os.Rig.notify; }
  public void createNotificationChannel(NotificationChannel c) { android.os.Rig.channels.putIfAbsent(c.id, c); } public void deleteNotificationChannel(String id) { android.os.Rig.channels.remove(id); } public NotificationChannel getNotificationChannel(String id) { return android.os.Rig.channels.get(id); } }
