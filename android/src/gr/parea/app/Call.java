package gr.parea.app;

import android.content.Context;
import android.location.Location;
import android.os.PowerManager;
import android.os.SystemClock;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * My own SOS. Pressed outside the app, on the home screen or in Parea's notice,
 * it goes to all my groups. Pressed inside the app it goes to that group, and
 * the phone takes over here so that closing the app doesn't stop it. It repeats
 * until the server answers, and says whose phone it reached only when that
 * phone has said so. Whether it is on is for the server to say: this phone may
 * have been off, or the SOS may have come from another device.
 */
final class Call {
    static final int OFF = 0, COUNTING = 1, TRYING = 2, ON = 3;

    static volatile int state = OFF;
    static volatile int left;                              // seconds until it goes
    static volatile String got = "", saw = "", waiting = "";   // names: where it rings, who has seen it, whom it has not reached
    static volatile boolean answered;                      // do we know any of that yet?
    static volatile long since;                            // when it was pressed
    private static volatile String only;                   // the one group it is for, or null for all of them
    static volatile boolean crash;                         // nobody has pressed anything: the phone has felt something

    private static final String ASK = "{\"_type\":\"sos\"}";
    private static final Object bell = new Object();
    private static int turn;                               // so that a thread from an earlier SOS notices it is out of date
    private static boolean ending;                         // "I'm OK" is on its way

    /** What each group's server last said about it. Only groups where it is on. */
    private static final Map<String, JSONObject> said = new LinkedHashMap<String, JSONObject>();

    private Call() { }

    static boolean active() { return state == TRYING || state == ON; }

    /** Does this group get to see the exact spot because of it? */
    static boolean covers(String url) {
        String o = only;
        if (!active()) return false;
        if (o == null || o.equals(url)) return true;
        synchronized (said) { return said.containsKey(url); }
    }

    /** The app is open and shows it already. */
    static boolean shown() { return only != null && Main.front; }

    /** Counts down first, so it never goes out by accident. */
    static void arm(Context c, int seconds) { begin(c, COUNTING, seconds, null, System.currentTimeMillis(), true); }

    /** That may have been a crash. Whoever is all right has half a minute to say so; if nobody does, it is an SOS. */
    static void crash(Context c) {
        if (state != OFF) return;
        crash = true;
        begin(c, COUNTING, 30, null, System.currentTimeMillis(), true);
        Siren.ask(c);
    }

    /** Pressed inside the app, for one group. */
    static void take(Context c, String url) { begin(c, TRYING, 0, url, System.currentTimeMillis(), true); }

    private static List<Link> targets(Context c, String to) {
        List<Link> all = Store.links(c);
        if (to != null) for (Iterator<Link> i = all.iterator(); i.hasNext(); ) if (!i.next().url.equals(to)) i.remove();
        return all;
    }

    /** Skip the rest of the countdown. */
    static void now() { synchronized (bell) { if (state == COUNTING) { left = 0; bell.notifyAll(); } } }

    /**
     * The app was killed in the middle of it, or the phone was off. Where the
     * server had it, it stays on until the server says otherwise. If it never
     * got out and that is long ago, it only would alarm them now.
     */
    static void resume(Context c) {
        end(c);
        long began = Store.sos(c);
        if (began == 0 || state != OFF) return;
        List<String> had = Store.sosOn(c);
        boolean old = System.currentTimeMillis() - began > 15 * 60000L;
        if (old && had.isEmpty()) {
            Store.over(c, new ArrayList<String>());
            Note.never(c, began);
            return;
        }
        synchronized (said) { said.clear(); for (String url : had) said.put(url, new JSONObject()); }
        begin(c, had.isEmpty() ? TRYING : ON, 0, Store.sosTo(c), began, !old);
    }

    /** `shout`: send it to groups that don't have it yet. Otherwise only keep up with those that do. */
    private static void begin(Context c0, int first, int seconds, String to, long when, final boolean shout) {
        final Context c = c0.getApplicationContext();
        final int mine;
        synchronized (bell) {
            if (state != OFF) return;
            state = first;
            left = seconds;
            got = saw = waiting = "";
            answered = false;
            since = when;
            only = to;
            mine = ++turn;
        }
        new Thread("sos") {
            @Override public void run() {
                PowerManager.WakeLock awake = ((PowerManager) c.getSystemService(Context.POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "parea:sos");
                awake.acquire(20 * 60000L);
                try { go(c, mine, shout); } finally { if (awake.isHeld()) awake.release(); }
            }
        }.start();
    }

    /** "Cancel" and "I'm OK". The others are told until the server has it. */
    static void stop(Context c0) {
        final Context c = c0.getApplicationContext();
        boolean out;
        Map<String, Long> tell = new LinkedHashMap<String, Long>();              // the groups, and which SOS of mine it is there
        synchronized (bell) {
            if (state == OFF) return;
            out = state != COUNTING;
            for (Link l : targets(c, only)) tell.put(l.url, 0L);
            synchronized (said) {
                for (Map.Entry<String, JSONObject> e : said.entrySet()) tell.put(e.getKey(), e.getValue().optLong("sos"));
                said.clear();
            }
            state = OFF;
            turn++;
            bell.notifyAll();
        }
        if (crash) { crash = false; Siren.stop(c); }
        if (out) {
            List<String> lines = new ArrayList<String>();
            for (Map.Entry<String, Long> e : tell.entrySet()) lines.add(e.getKey() + "\t" + e.getValue());
            Store.over(c, lines);
        }
        Note.mine(c);
        if (!out) return;
        Beacon b = Beacon.self;
        if (b != null) b.calling(false);
        end(c);
    }

    /**
     * "I'm OK" has to arrive, even if there is no connection for hours. What is
     * still to be told stays written down, and is tried again whenever the
     * phone wakes up.
     */
    static void end(Context c0) {
        final Context c = c0.getApplicationContext();
        synchronized (bell) {
            if (ending || Store.ending(c).isEmpty()) return;
            ending = true;
        }
        new Thread("sos-end") {
            @Override public void run() {
                for (int n = 0; ; n++) {
                    for (String line : Store.ending(c)) {
                        String[] p = line.split("\t");
                        int code = Wire.post(p[0], p.length > 1 && !p[1].equals("0") ? "{\"_type\":\"sos\",\"on\":false,\"since\":" + p[1] + "}" : "{\"_type\":\"sos\",\"on\":false}");
                        if (code == 200 || code == 404) Store.ended(c, line);
                    }
                    synchronized (bell) { if (n >= 200 || Store.ending(c).isEmpty()) { ending = false; return; } }
                    SystemClock.sleep(3000);
                }
            }
        }.start();
    }

    /** A group's server says it is over: ended inside the app, or on another device. I'm OK, so the others hear it too. */
    static void over(Context c) { if (state == ON) stop(c); }

    /** The server says how my own SOS stands in one group: when the line opens, and whenever something about it changes. */
    static void news(Context c, String url, JSONObject d) {
        long on = d.optLong("sos");
        for (String line : Store.ending(c)) if (line.startsWith(url + "\t")) { if (on > 0) end(c); return; }   // "I'm OK" has not got there yet
        if (on == 0) {
            boolean had;
            synchronized (said) { had = said.containsKey(url); }
            if (had) over(c);
            return;
        }
        keep(c, url, d);
        if (state == OFF) {                                                      // sent from another device, or this phone lost track of it
            begin(c, ON, 0, url, on, false);
            return;
        }
        if (active()) tally();
        Note.mine(c);
    }

    private static void keep(Context c, String url, JSONObject d) {
        List<String> all = null;
        synchronized (said) { if (said.put(url, d) == null) all = new ArrayList<String>(said.keySet()); }
        if (all != null) Store.sosOn(c, all);
    }

    private static boolean mine(int turn) { return Call.turn == turn && state != OFF; }

    private static void nap(int turn, long ms) {
        synchronized (bell) { if (mine(turn)) try { bell.wait(ms); } catch (InterruptedException e) { /* go on */ } }
    }

    private static void go(Context c, int turn, boolean shout) {
        while (mine(turn) && state == COUNTING) {
            if (left <= 0) {
                synchronized (bell) { if (!mine(turn)) return; state = TRYING; since = System.currentTimeMillis(); }
                if (crash) Siren.stop(c);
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

        long began = SystemClock.elapsedRealtime();
        while (mine(turn)) {
            List<Link> links = targets(c, to);
            if (links.isEmpty()) { stop(c); return; }                            // removed from the group, or switched off
            boolean all = true, ended = false, more = false;
            for (Link l : links) {
                if (!mine(turn)) return;
                boolean had;
                synchronized (said) { had = said.containsKey(l.url); }
                Wire.Answer a = Wire.send(l.url, had || !shout ? ASK : shout(c));
                if (state == OFF) {                                              // cancelled while this was on its way
                    if (!had && shout) { Store.unended(c, l.url + "\t0"); end(c); }
                    return;
                }
                if (a.code == 404) { Store.drop(c, l.url); synchronized (said) { said.remove(l.url); } Widget.refresh(c); continue; }
                if (a.code != 200) { all = false; more |= !had && shout; continue; }
                try {
                    JSONObject o = new JSONObject(a.text);
                    if (o.optLong("sos") > 0) keep(c, l.url, o);
                    else if (had) {
                        // Usually it is over. But an "I'm OK" from just before this SOS may still have been on its way.
                        if (ending && shout) synchronized (said) { said.remove(l.url); more = true; } else ended = true;
                    }
                } catch (JSONException e) { all = false; }
            }
            if (ended) { over(c); return; }
            if (!mine(turn)) return;
            boolean some;
            synchronized (said) { some = !said.isEmpty(); }
            if (some) {
                tally();
                boolean first;
                synchronized (bell) { first = mine(turn) && state == TRYING; if (first) state = ON; }
                if (first && !shown()) {
                    if (!Store.quiet(c)) Note.sound(c);
                    Note.shake(c, Note.MORSE);
                }
            }
            Note.mine(c);
            long gone = SystemClock.elapsedRealtime() - began;
            if (gone > 18 * 60000L && all) return;                               // still on; from here the open line tells us what changes
            nap(turn, more ? 2500 : gone < 3 * 60000L ? 3000 : 20000);
        }
    }

    /** What all groups together know, as names. Somebody who is in two of them counts as reached if one phone rang. */
    private static void tally() {
        Set<String> yes = new LinkedHashSet<String>(), eyes = new LinkedHashSet<String>(), no = new LinkedHashSet<String>();
        synchronized (said) {
            for (JSONObject o : said.values()) {
                if (o.optLong("sos") > 0) answered = true;
                names(o.optJSONArray("got"), yes);
                names(o.optJSONArray("saw"), eyes);
                names(o.optJSONArray("wait"), no);
            }
        }
        no.removeAll(yes);
        yes.removeAll(eyes);
        got = join(yes);
        saw = join(eyes);
        waiting = join(no);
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
            if (crash) o.put("crash", 1);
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
