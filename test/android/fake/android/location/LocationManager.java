package android.location;
import java.util.*;

public class LocationManager { public List<String> getAllProviders() { return Arrays.asList("gps", "network", "fused", "passive"); } public boolean isProviderEnabled(String p) { return android.os.Rig.location || p.equals("passive"); } public boolean isLocationEnabled() { return android.os.Rig.location; } public Location getLastKnownLocation(String p) { return p.equals("gps") ? android.os.Rig.last : null; }
  public void requestLocationUpdates(String p, long ms, float m, LocationListener l, android.os.Looper k) { android.os.Rig.ear = l; android.os.Rig.earHand = new android.os.Handler(k); android.os.Rig.asked.put(p, ms); android.os.Rig.say("ASK " + p + " " + ms); } public void removeUpdates(LocationListener l) { if (!android.os.Rig.asked.isEmpty()) android.os.Rig.say("ASK none"); android.os.Rig.asked.clear(); } }
