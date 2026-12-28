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

    static synchronized void links(Context c, String lines) { put(c, box(c).edit().putLong("hold", -1), lines); }

    /** Nothing is shared any more? Then where the phone stood is nobody's business, and that it is quiet from now on is no gap. */
    private static void put(Context c, SharedPreferences.Editor e, String lines) {
        (lines.length() == 0 ? e.putLong("alive", 0).putString("base", "") : e).putString("links", lines).apply();
    }

    static synchronized void drop(Context c, String url) {
        StringBuilder s = new StringBuilder();
        for (String l : box(c).getString("links", "").split("\n")) if (l.length() > 0 && !l.equals(url) && !l.startsWith(url + "\t")) s.append(l).append('\n');
        put(c, box(c).edit(), s.toString());
    }

    /** Where the phone stood last, and what wifi says there: so that it knows its way after a restart. It never leaves the phone. */
    static String base(Context c) { String s = box(c).getString("base", ""); return s.length() == 0 ? null : s; }
    static synchronized void base(Context c, String kept) { if (kept == null || sharing(c)) box(c).edit().putString("base", kept == null ? "" : kept).apply(); }
    private static boolean sharing(Context c) { return box(c).getString("links", "").length() > 0; }

    /** It is running. Written down now and then, to notice afterwards when it was not. */
    static synchronized void alive(Context c) { if (sharing(c)) box(c).edit().putLong("alive", System.currentTimeMillis()).apply(); }

    /** It has just started. If Android had stopped it for a while, although the phone was on, its owner should know from when to when. */
    static void woke(Context c, long up) {
        long now = System.currentTimeMillis(), last = box(c).getLong("alive", 0), gap = now - last;
        if (last > 0 && gap > 25 * 60000L && up > gap) box(c).edit().putLong("gapFrom", last).putLong("gapTo", now).apply();
        alive(c);
    }

    /** Has the server heard what was chosen there without a signal? */
    static boolean told(Context c, Link l) { return l.wish == null || box(c).getLong("told " + l.url, 0) >= l.wishAt; }
    static void tell(Context c, Link l) { box(c).edit().putLong("told " + l.url, l.wishAt).commit(); }

    /** When my own SOS was pressed, 0 when there is none, and the one group it is for, if not all. */
    static long sos(Context c) { return box(c).getLong("sos", 0); }
    static String sosTo(Context c) { String s = box(c).getString("sosTo", ""); return s.length() == 0 ? null : s; }

    /** It is on. An "I'm OK" about the one before it no longer counts. */
    static synchronized void sos(Context c, long when, String to) {
        box(c).edit().putLong("sos", when).putString("sosTo", to == null ? "" : to).putString("ending", "").commit();
    }

    /** The groups whose server really has it. */
    static List<String> sosOn(Context c) { return lines(c, "sosOn"); }
    static void sosOn(Context c, List<String> urls) { box(c).edit().putString("sosOn", join(urls)).commit(); }

    /** It is over. `tell`: the groups that have not heard it yet, each with a tab and which SOS it was. */
    static synchronized void over(Context c, List<String> tell) {
        box(c).edit().putLong("sos", 0).putString("sosTo", "").putString("sosOn", "").putString("ending", join(tell))
                .putLong("sosOff", System.currentTimeMillis()).commit();         // lets the web app drop an older one it still wants to send
    }

    static List<String> ending(Context c) { return lines(c, "ending"); }
    static synchronized void ended(Context c, String line) { List<String> l = ending(c); l.remove(line); box(c).edit().putString("ending", join(l)).commit(); }
    static synchronized void unended(Context c, String line) { List<String> l = ending(c); if (!l.contains(line)) l.add(line); box(c).edit().putString("ending", join(l)).commit(); }

    private static List<String> lines(Context c, String key) {
        List<String> all = new ArrayList<String>();
        for (String l : box(c).getString(key, "").split("\n")) if (l.length() > 0) all.add(l);
        return all;
    }

    private static String join(List<String> lines) {
        StringBuilder s = new StringBuilder();
        for (String l : lines) s.append(l).append('\n');
        return s.toString();
    }

    /** Friends' SOS that somebody has seen on this phone, so that they don't ring here again. The last few are enough. */
    static boolean saw(Context c, String key) { return (" " + box(c).getString("saw", "") + " ").contains(" " + key + " "); }
    static synchronized void sawIt(Context c, String key) {
        if (saw(c, key)) return;
        String all = box(c).getString("saw", "") + " " + key;
        box(c).edit().putString("saw", all.length() > 600 ? all.substring(all.indexOf(' ', all.length() - 600) + 1) : all.trim()).commit();
    }

    /** Groups that this phone reports nothing to, each with a tab and the server's key: they can only ring here for an SOS. */
    static List<String> alarms(Context c) { return lines(c, "alarms"); }

    /** May an SOS fill the screen of this phone while it is locked? Since Android 14 that can be switched off. */
    static boolean full(Context c) {
        if (Build.VERSION.SDK_INT < 34) return true;
        try { return (Boolean) NotificationManager.class.getMethod("canUseFullScreenIntent").invoke(c.getSystemService(Context.NOTIFICATION_SERVICE)); } catch (Exception e) { return true; }
    }

    /** Is it an hour now since an SOS could last be heard here? Then whoever carries the phone is told, once. Not again before a month has passed: some switch "Do not disturb" on every night. */
    static void mute(Context c, boolean now) {
        SharedPreferences p = box(c);
        long since = p.getLong("mute", 0), t = System.currentTimeMillis(), hour = 3600000;
        if (!now || since > t) { if (since != 0) { p.edit().putLong("mute", 0).apply(); Note.manager(c).cancel(5); } return; }
        if (since == 0) p.edit().putLong("mute", t).apply();
        else if (t - since > hour && Math.abs(t - p.getLong("muteTold", 0)) > 30 * 24 * hour) { p.edit().putLong("muteTold", t).apply(); Note.mute(c); }
    }

    /** What could get in the way of an SOS here, for whoever sends one. */
    static String lack(Context c) {
        String s = (Siren.unwanted(c) ? ",dnd" : "") + (unlimited(c) && !limited(c) ? "" : ",battery") + (full(c) ? "" : ",full");
        return s.length() == 0 ? s : s.substring(1);
    }

    /** Should this phone watch out for a crash while it is in a car? */
    static boolean crash(Context c) { return box(c).getBoolean("crash", false); }

    /** May this phone make a sound when its owner sends an SOS? */
    static boolean quiet(Context c) { return box(c).getBoolean("quiet", false); }

    static boolean may(Context c, String permission) {
        return c.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED;
    }

    static boolean location(Context c) {
        return may(c, Manifest.permission.ACCESS_FINE_LOCATION) || may(c, Manifest.permission.ACCESS_COARSE_LOCATION);
    }

    /** Not just "approximate", which Android offers right next to it. Without it nobody can see the exact spot, not even in an SOS. */
    static boolean exact(Context c) { return may(c, Manifest.permission.ACCESS_FINE_LOCATION); }

    static boolean always(Context c) {
        return location(c) && (Build.VERSION.SDK_INT < 29 || may(c, "android.permission.ACCESS_BACKGROUND_LOCATION"));
    }

    static boolean unlimited(Context c) {
        return ((PowerManager) c.getSystemService(Context.POWER_SERVICE)).isIgnoringBatteryOptimizations(c.getPackageName());
    }

    /** Has its owner, or Android by itself, restricted what the app may do in the background? */
    static boolean limited(Context c) {
        if (Build.VERSION.SDK_INT < 28) return false;
        try {
            Object a = c.getSystemService(Context.ACTIVITY_SERVICE), u = c.getSystemService("usagestats");
            if ((Boolean) a.getClass().getMethod("isBackgroundRestricted").invoke(a)) return true;
            return (Integer) u.getClass().getMethod("getAppStandbyBucket").invoke(u) >= 45;      // "restricted": it may hardly ever wake up
        } catch (Exception e) { return false; }
    }

    /** Is the battery saver on, and of the kind that hides the position whenever the screen is off? */
    static boolean saver(Context c) {
        PowerManager p = (PowerManager) c.getSystemService(Context.POWER_SERVICE);
        if (Build.VERSION.SDK_INT < 28 || !p.isPowerSaveMode()) return false;
        try {
            int how = (Integer) PowerManager.class.getMethod("getLocationPowerSaveMode").invoke(p);
            return how == 1 || how == 2;                                         // no satellites, or no positions at all
        } catch (Exception e) { return false; }
    }

    static boolean alerts(Context c) {
        try {
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            return (Boolean) NotificationManager.class.getMethod("areNotificationsEnabled").invoke(nm);
        } catch (Exception e) { return true; }
    }
}
