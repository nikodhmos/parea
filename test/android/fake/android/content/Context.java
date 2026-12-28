package android.content;
import java.util.*;

public abstract class Context { public static final int MODE_PRIVATE = 0; public static final String LOCATION_SERVICE = "location", SENSOR_SERVICE = "sensor", POWER_SERVICE = "power", CONNECTIVITY_SERVICE = "connectivity", ALARM_SERVICE = "alarm", NOTIFICATION_SERVICE = "notification", VIBRATOR_SERVICE = "vibrator", AUDIO_SERVICE = "audio", CLIPBOARD_SERVICE = "clipboard", KEYGUARD_SERVICE = "keyguard", ACTIVITY_SERVICE = "activity", JOB_SCHEDULER_SERVICE = "jobscheduler";
  static final Map<String, Object> services = new HashMap<>(); static SharedPreferences prefs; static synchronized SharedPreferences prefs() { return prefs == null ? prefs = new Prefs() : prefs; }
  public Context getApplicationContext() { return android.os.Rig.app; } public String getPackageName() { return "gr.parea.app"; } public java.io.File getFilesDir() { return android.os.Rig.dir; }
  public SharedPreferences getSharedPreferences(String n, int m) { return prefs(); } public final String getString(int id) { return android.os.Rig.text(id); } public final String getString(int id, Object... a) { return String.format(android.os.Rig.text(id), a); }
  public synchronized Object getSystemService(String n) { synchronized (services) { return services.computeIfAbsent(n, k -> { switch (k) { case "location": return new android.location.LocationManager(); case "sensor": return new android.hardware.SensorManager(); case "power": return new android.os.PowerManager(); case "connectivity": return new android.net.ConnectivityManager(); case "alarm": return new android.app.AlarmManager(); case "notification": return new android.app.NotificationManager(); case "audio": return new android.media.AudioManager(); case "vibrator": return new android.os.Vibrator(); case "keyguard": return new android.app.KeyguardManager(); case "jobscheduler": return new android.app.job.JobScheduler(); default: return null; } }); } }
  public int checkSelfPermission(String p) { return android.os.Rig.granted.contains(p) ? 0 : -1; }
  public Intent registerReceiver(BroadcastReceiver r, IntentFilter f) { if (r != null) { android.os.Rig.events = r; return null; } return new Intent().putExtra("level", 64).putExtra("scale", 100).putExtra("plugged", android.os.Rig.plugged ? 1 : 0); }
  public void unregisterReceiver(BroadcastReceiver r) { android.os.Rig.events = null; }
  /** Google hears that an app wants an address, and answers a moment later. */
  public void sendBroadcast(Intent i) {
    if (!"com.google.iid.TOKEN_REQUEST".equals(i.action) || !android.os.Rig.google) return;
    final Object kid = i.extras.get("kid"); final String token = "tok-" + kid + "-" + (++android.os.Rig.addresses) + ":APA91bExample";
    android.os.Rig.say("GOOGLE " + kid + " " + token + " " + i.extras.get("sender") + " " + (i.extras.get("app") != null));
    new android.os.Handler().post(() -> ears("gr.parea.app.Push").onReceive(android.os.Rig.app, new Intent("com.google.android.c2dm.intent.REGISTRATION").putExtra("registration_id", kid + ":" + token)));
  }
  /** One of the app's own receivers, as Android makes it when there is something for it. */
  public static BroadcastReceiver ears(String name) { try { java.lang.reflect.Constructor<?> k = Class.forName(name).getDeclaredConstructor(); k.setAccessible(true); return (BroadcastReceiver) k.newInstance(); } catch (Exception e) { throw new RuntimeException(e); } }
  public ComponentName startService(Intent i) { return startForegroundService(i); }
  public ComponentName startForegroundService(Intent i) { if (android.os.Rig.refuse) { android.os.Rig.say("REFUSED"); throw new IllegalStateException("not from the background"); } android.os.Rig.say("START " + i.cls.getSimpleName()); android.app.Service.launch(i); return null; }
  public boolean stopService(Intent i) { android.app.Service.stop(i.cls); return true; }
  public void startActivity(Intent i) { android.os.Rig.say("ACTIVITY " + (i.cls == null ? i.action : i.cls.getSimpleName()) + " " + i.extras); if (i.cls != null && i.cls.getSimpleName().equals("Sos")) android.app.Activity.show(i); }
  public android.content.res.Resources getResources() { return new android.content.res.Resources(); } public android.content.res.Resources.Theme getTheme() { return null; } }
class Prefs implements SharedPreferences { final Map<String, Object> m = new java.util.concurrent.ConcurrentHashMap<>(); java.io.File f() { return new java.io.File(android.os.Rig.dir, "prefs"); }
  @SuppressWarnings("unchecked") Prefs() { try (java.io.ObjectInputStream in = new java.io.ObjectInputStream(new java.io.FileInputStream(f()))) { m.putAll((Map<String, Object>) in.readObject()); } catch (Exception e) { } }
  synchronized void keep() { try (java.io.ObjectOutputStream out = new java.io.ObjectOutputStream(new java.io.FileOutputStream(f()))) { out.writeObject(new HashMap<>(m)); } catch (Exception e) { throw new RuntimeException(e); } } public String getString(String k, String d) { Object v = m.get(k); return v == null ? d : (String) v; } public long getLong(String k, long d) { Object v = m.get(k); return v == null ? d : (Long) v; } public boolean getBoolean(String k, boolean d) { Object v = m.get(k); return v == null ? d : (Boolean) v; }
  public Editor edit() { return new Editor() { final Map<String, Object> n = new HashMap<>(); public Editor putString(String k, String v) { n.put(k, v); return this; } public Editor putLong(String k, long v) { n.put(k, v); return this; } public Editor putBoolean(String k, boolean v) { n.put(k, v); return this; } public void apply() { m.putAll(n); keep(); } public boolean commit() { m.putAll(n); keep(); return true; } }; } }
