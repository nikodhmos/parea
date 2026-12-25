package android.location;
import java.util.*;

public class Location { public String provider; public double lat, lon; public float acc, speed = -1, bearing = -1; public long at = android.os.SystemClock.elapsedRealtimeNanos(); public Location(String p) { provider = p; } public String getProvider() { return provider; } public double getLatitude() { return lat; } public double getLongitude() { return lon; } public boolean hasAccuracy() { return true; } public float getAccuracy() { return acc; } public boolean hasSpeed() { return speed >= 0; } public float getSpeed() { return speed; } public boolean hasBearing() { return bearing >= 0; } public float getBearing() { return bearing; } public long getElapsedRealtimeNanos() { return at; } public long getTime() { return android.os.Rig.now(); } }
