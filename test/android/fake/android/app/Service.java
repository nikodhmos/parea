package android.app;
import java.util.*;

public abstract class Service extends android.content.ContextWrapper { public static final int START_STICKY = 1, START_NOT_STICKY = 2; static final Map<Class<?>, Service> live = new HashMap<>(); boolean dead;
  public void onCreate() { } public int onStartCommand(android.content.Intent i, int f, int id) { return 0; } public void onDestroy() { } public abstract android.os.IBinder onBind(android.content.Intent i);
  public final void startForeground(int id, Notification n) { if (getClass().getSimpleName().equals("Beacon") && !android.os.Rig.granted.contains("android.permission.ACCESS_FINE_LOCATION") && !android.os.Rig.granted.contains("android.permission.ACCESS_COARSE_LOCATION")) throw new SecurityException("location"); android.os.Rig.shade.put("null:" + id, n); android.os.Rig.say("FOREGROUND " + n); }
  public final void stopSelf() { android.os.Rig.say("STOPSELF"); stop(getClass()); }
  public static void launch(android.content.Intent i) { new android.os.Handler().post(() -> { try { Service s; synchronized (live) { s = live.get(i.cls); } if (s == null) { java.lang.reflect.Constructor<?> k = i.cls.getDeclaredConstructor(); k.setAccessible(true); s = (Service) k.newInstance(); synchronized (live) { live.put(i.cls, s); } s.onCreate(); } if (!s.dead) s.onStartCommand(i, 0, 1); } catch (Exception e) { throw new RuntimeException(e); } }); }
  public void onTaskRemoved(android.content.Intent i) { }
  public static void stop(Class<?> c) { final Service s; synchronized (live) { s = live.remove(c); } if (s != null) { s.dead = true; new android.os.Handler().post(() -> s.onDestroy()); } } }
