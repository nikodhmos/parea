package android.app;
import java.util.*;

public final class PendingIntent { public static final int FLAG_UPDATE_CURRENT = 1, FLAG_IMMUTABLE = 2; public String kind; public android.content.Intent i; static PendingIntent of(String k, android.content.Intent i) { PendingIntent p = new PendingIntent(); p.kind = k; p.i = i; return p; }
  public static PendingIntent getActivity(android.content.Context c, int id, android.content.Intent i, int f) { return of("activity", i); } public static PendingIntent getBroadcast(android.content.Context c, int id, android.content.Intent i, int f) { return of("broadcast", i); }
  public void send() { if (kind.equals("activity")) android.os.Rig.app.startActivity(i); else new android.os.Handler().post(() -> { try { java.lang.reflect.Constructor<?> k = i.cls.getDeclaredConstructor(); k.setAccessible(true); ((android.content.BroadcastReceiver) k.newInstance()).onReceive(android.os.Rig.app, i); } catch (Exception e) { throw new RuntimeException(e); } }); } }
