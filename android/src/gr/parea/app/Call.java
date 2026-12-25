package gr.parea.app;

import android.content.Context;
import android.location.Location;
import android.os.PowerManager;
import android.os.SystemClock;
import java.util.HashSet;
import java.util.Iterator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * My own SOS. Pressed outside the app, on the home screen or in Parea's notice,
 * it goes to all my groups. Pressed inside the app it goes to that group, and
 * the phone takes over here so that closing the app doesn't stop it. It repeats
 * until the server answers, and says whose phone it reached only when that
 * phone has said so.
 */
final class Call {
    static final int OFF = 0, COUNTING = 1, TRYING = 2, ON = 3;

    static volatile int state = OFF;
    static volatile int left;                              // seconds until it goes
    static volatile String got = "", saw = "", waiting = "";   // names: where it rings, who has seen it, whom it has not reached
    static volatile long since;                            // when it was pressed
    private static volatile String only;                   // the one group it is for, or null for all of them

    private static final String ENOUGH = "{\"_type\":\"sos\",\"on\":false}";
    private static final Object bell = new Object();
    private static int turn;                               // so that a thread from an earlier SOS notices it is out of date

    private Call() { }

    static boolean active() { return state == TRYING || state == ON; }

    /** Does this group get to see the exact spot because of it? */
    static boolean covers(String url) { String o = only; return active() && (o == null || o.equals(url)); }

    /** The app is open and shows it already. */
    static boolean shown() { return only != null && Main.front; }

    /** Counts down first, so it never goes out by accident. */
    static void arm(Context c, int seconds) { begin(c.getApplicationContext(), COUNTING, seconds, null, System.currentTimeMillis()); }

    /** Pressed inside the app, for one group. */
    static void take(Context c, String url) { begin(c.getApplicationContext(), TRYING, 0, url, System.currentTimeMillis()); }

    private static List<Link> targets(Context c, String to) {
        List<Link> all = Store.links(c);
        if (to != null) for (Iterator<Link> i = all.iterator(); i.hasNext(); ) if (!i.next().url.equals(to)) i.remove();
        return all;
    }

    /** Skip the rest of the countdown. */
    static void now() { synchronized (bell) { if (state == COUNTING) { left = 0; bell.notifyAll(); } } }

    /** The process was killed in the middle of it: go on, unless it's long ago. */
    static void resume(Context c) {
        long began = Store.sos(c);
        if (began == 0 || state != OFF) return;
        if (System.currentTimeMillis() - began > 15 * 60000L) Store.sos(c, 0, null);
        else begin(c.getApplicationContext(), TRYING, 0, Store.sosTo(c), began);
    }

    private static void begin(final Context c, int first, int seconds, String to, long when) {
        final int mine;
        synchronized (bell) {
            if (state != OFF) return;
            state = first;
            left = seconds;
            got = saw = waiting = "";
            since = when;
            only = to;
            mine = ++turn;
        }
        new Thread("sos") {
            @Override public void run() {
                PowerManager.WakeLock awake = ((PowerManager) c.getSystemService(Context.POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "parea:sos");
                awake.acquire(20 * 60000L);
                try { go(c, mine); } finally { if (awake.isHeld()) awake.release(); }
            }
        }.start();
    }

    /** "Cancel" and "I'm OK". The others are told until the server has it. */
    static void stop(Context c0) {
        final Context c = c0.getApplicationContext();
        final boolean out;
        final String to;
        synchronized (bell) {
            if (state == OFF) return;
            out = state != COUNTING;
            to = only;
            state = OFF;
            turn++;
            bell.notifyAll();
        }
        Note.mine(c);
        if (!out) return;
        Store.sos(c, 0, null);
        Beacon b = Beacon.self;
        if (b != null) b.calling(false);
        new Thread("sos-end") {
            @Override public void run() {
                Set<String> told = new HashSet<String>();
                for (int n = 0; n < 200 && state == OFF; n++) {
                    boolean all = true;
                    for (Link l : targets(c, to)) {
                        if (told.contains(l.url)) continue;
                        int code = Wire.post(l.url, ENOUGH);
                        if (code == 200 || code == 404) told.add(l.url); else all = false;
                    }
                    if (all) return;
                    SystemClock.sleep(3000);
                }
            }
        }.start();
    }

    /** A group's server says it is over: ended inside the app, or on another device. I'm OK, so the others hear it too. */
    static void over(Context c) { if (state == ON) stop(c); }

    private static boolean mine(int turn) { return Call.turn == turn && state != OFF; }

    private static void nap(int turn, long ms) {
        synchronized (bell) { if (mine(turn)) try { bell.wait(ms); } catch (InterruptedException e) { /* go on */ } }
    }

    private static void go(Context c, int turn) {
        while (mine(turn) && state == COUNTING) {
            if (left <= 0) {
                synchronized (bell) { if (!mine(turn)) return; state = TRYING; since = System.currentTimeMillis(); }
                break;
            }
            Note.mine(c);
            Note.shake(c, new long[] { 0, 70 });
            nap(turn, 1000);
            if (left > 0) left--;
        }
        if (!mine(turn)) return;
        String to = only;
        Store.sos(c, since, to);
        Note.mine(c);
        Beacon b = Beacon.self;
        if (b != null) b.calling(true); else Beacon.start(c);

        Set<String> have = new HashSet<String>();                                // the groups whose server has answered
        long began = SystemClock.elapsedRealtime();
        while (mine(turn)) {
            List<Link> links = targets(c, to);
            if (links.isEmpty()) { stop(c); return; }                            // removed from the group, or switched off
            Set<String> yes = new LinkedHashSet<String>(), eyes = new LinkedHashSet<String>(), no = new LinkedHashSet<String>();
            boolean all = true, ended = false;
            for (Link l : links) {
                if (!mine(turn)) return;
                Wire.Answer a = Wire.send(l.url, have.contains(l.url) ? "{\"_type\":\"sos\"}" : shout(c));
                if (state == OFF) { Wire.post(l.url, ENOUGH); return; }          // cancelled while this was on its way
                if (a.code == 404) { Store.drop(c, l.url); Widget.refresh(c); continue; }
                if (a.code != 200) { all = false; continue; }
                try {
                    JSONObject o = new JSONObject(a.text);
                    if (o.optLong("sos") > 0) have.add(l.url); else if (have.contains(l.url)) ended = true;
                    names(o.optJSONArray("got"), yes);
                    names(o.optJSONArray("saw"), eyes);
                    names(o.optJSONArray("wait"), no);
                } catch (JSONException e) { all = false; }
            }
            if (ended) { over(c); return; }
            if (!mine(turn)) return;
            if (!have.isEmpty()) {
                no.removeAll(yes);
                yes.removeAll(eyes);
                if (all) { got = join(yes); saw = join(eyes); waiting = join(no); }
                boolean first;
                synchronized (bell) { first = mine(turn) && state == TRYING; if (first) state = ON; }
                if (first && !shown()) {
                    if (!Store.quiet(c)) Note.sound(c);
                    Note.shake(c, Note.MORSE);
                }
            }
            Note.mine(c);
            long gone = SystemClock.elapsedRealtime() - began;
            if (gone > 18 * 60000L && all) return;                                // still on, but nothing new will come this way
            nap(turn, !all || have.size() < links.size() ? 2500 : gone < 3 * 60000L ? 3000 : 20000);
        }
    }

    private static void names(JSONArray from, Set<String> to) { for (int i = 0; from != null && i < from.length(); i++) to.add(from.optString(i)); }

    private static String join(Set<String> names) {
        StringBuilder s = new StringBuilder();
        for (String n : names) s.append(s.length() > 0 ? ", " : "").append(n);
        return s.toString();
    }

    /** With the last position this phone knows, and when that was, so nobody takes an old one for new. */
    private static String shout(Context c) {
        try {
            JSONObject o = new JSONObject().put("_type", "sos").put("on", true);
            Location l = Store.location(c) ? Beacon.newest(c) : null;
            if (l != null) {
                long age = Math.max(0, SystemClock.elapsedRealtime() - l.getElapsedRealtimeNanos() / 1000000L);
                o.put("lat", l.getLatitude()).put("lon", l.getLongitude()).put("acc", l.hasAccuracy() ? Math.round(l.getAccuracy()) : 100)
                        .put("tst", (System.currentTimeMillis() - age) / 1000.0);
            }
            return o.toString();
        } catch (JSONException e) { return "{\"_type\":\"sos\",\"on\":true}"; }
    }
}
