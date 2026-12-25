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

    /** The Parea this phone talks to. Set when the app is built, or by opening an invitation from somewhere else. */
    static String server(Context c) {
        String s = box(c).getString("server", null);
        if (s == null) s = c.getString(R.string.server);
        return s.length() == 0 ? null : s;
    }

    static List<Link> links(Context c) {
        List<Link> all = new ArrayList<Link>();
        long hold = box(c).getLong("hold", -1);                                 // how the first version remembered a pause
        for (String s : box(c).getString("links", "").split("\n")) {
            if (s.length() > 0) all.add(new Link(s.indexOf('\t') < 0 && hold >= 0 ? s + "\tpaused\t" + hold : s));
        }
        return all;
    }

    static void links(Context c, String lines) { box(c).edit().putString("links", lines).putLong("hold", -1).apply(); }

    static synchronized void drop(Context c, String url) {
        StringBuilder s = new StringBuilder();
        for (String l : box(c).getString("links", "").split("\n")) if (l.length() > 0 && !l.equals(url) && !l.startsWith(url + "\t")) s.append(l).append('\n');
        box(c).edit().putString("links", s.toString()).apply();
    }

    /** When my own SOS was pressed, 0 when there is none, and the one group it is for, if not all. */
    static long sos(Context c) { return box(c).getLong("sos", 0); }
    static String sosTo(Context c) { String s = box(c).getString("sosTo", ""); return s.length() == 0 ? null : s; }

    static void sos(Context c, long when, String to) {
        SharedPreferences.Editor e = box(c).edit().putLong("sos", when).putString("sosTo", to == null ? "" : to);
        if (when == 0) e.putLong("sosOff", System.currentTimeMillis());          // lets the web app drop an older one it still wants to send
        e.commit();
    }

    /** Friends' SOS that somebody has seen on this phone, so that they don't ring here again. The last few are enough. */
    static boolean saw(Context c, String key) { return (" " + box(c).getString("saw", "") + " ").contains(" " + key + " "); }
    static synchronized void sawIt(Context c, String key) {
        if (saw(c, key)) return;
        String all = box(c).getString("saw", "") + " " + key;
        box(c).edit().putString("saw", all.length() > 600 ? all.substring(all.indexOf(' ', all.length() - 600) + 1) : all.trim()).commit();
    }

    /** May this phone make a sound when its owner sends an SOS? */
    static boolean quiet(Context c) { return box(c).getBoolean("quiet", false); }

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
