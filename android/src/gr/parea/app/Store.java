package gr.parea.app;

import android.Manifest;
import android.app.NotificationManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.PowerManager;
import java.util.ArrayList;
import java.util.List;

/** What the app remembers, and what Android currently allows it to do. */
final class Store {
    private Store() { }

    static SharedPreferences box(Context c) { return c.getSharedPreferences("parea", Context.MODE_PRIVATE); }

    static String server(Context c) { return box(c).getString("server", null); }

    /** One private reporting link per group. */
    static List<String> links(Context c) {
        List<String> all = new ArrayList<String>();
        for (String s : box(c).getString("links", "").split("\n")) if (s.length() > 0) all.add(s);
        return all;
    }

    static void links(Context c, List<String> all) {
        StringBuilder s = new StringBuilder();
        for (String l : all) s.append(l).append('\n');
        box(c).edit().putString("links", s.toString()).apply();
    }

    static synchronized void drop(Context c, String link) {
        List<String> all = links(c);
        if (all.remove(link)) links(c, all);
    }

    /** -1: not paused. 0: paused until switched on again. Otherwise: paused until that moment. */
    static boolean held(Context c) {
        long until = box(c).getLong("hold", -1);
        return until == 0 || until > System.currentTimeMillis();
    }

    static boolean may(Context c, String permission) {
        return c.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED;
    }

    static boolean location(Context c) {
        return may(c, Manifest.permission.ACCESS_FINE_LOCATION) || may(c, Manifest.permission.ACCESS_COARSE_LOCATION);
    }

    static boolean always(Context c) {
        return location(c) && (Build.VERSION.SDK_INT < 29 || may(c, "android.permission.ACCESS_BACKGROUND_LOCATION"));
    }

    static boolean unlimited(Context c) {
        return ((PowerManager) c.getSystemService(Context.POWER_SERVICE)).isIgnoringBatteryOptimizations(c.getPackageName());
    }

    static boolean alerts(Context c) {
        try {
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            return (Boolean) NotificationManager.class.getMethod("areNotificationsEnabled").invoke(nm);
        } catch (Exception e) { return true; }
    }
}
