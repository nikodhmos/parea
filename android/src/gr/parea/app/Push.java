package gr.parea.app;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONArray;
import org.json.JSONException;

/**
 * The second way to this phone. Google keeps a line of its own to every phone,
 * and wakes it up even when ours has died or Android has stopped the app. It
 * gives out an address to whoever asks with a key, as it does for browsers; the
 * key is the one our server has anyway, so there is no account and no bill.
 * All that comes this way is "wake up", without a word. What it is about, the
 * phone then asks our own server. Phones without Google's services do without.
 */
public final class Push extends BroadcastReceiver {
    private static final String GOOGLE = "com.google.android.gms";
    private static final long HOUR = 3600000L;

    private static String group(String link) { return link.replaceFirst("^.*/ot/([^/]+)/.*$", "$1"); }

    /** `have`: the server knows an address for this phone already. Once a week a new one is asked for all the same: they don't last for ever. */
    static void ask(Context c, String link, String key, boolean have) {
        String gid = group(link);
        long now = System.currentTimeMillis(), got = Store.box(c).getLong("push " + gid, 0), asked = Store.box(c).getLong("push? " + gid, 0);
        if (!gid.matches("\\w{4,12}") || !key.matches("[\\w-]{80,100}") || (have && now - got < 7 * 24 * HOUR && now >= got) || (now - asked < 60000 && now >= asked)) return;
        Store.box(c).edit().putLong("push? " + gid, now).apply();
        try {
            c.sendBroadcast(new Intent("com.google.iid.TOKEN_REQUEST").setPackage(GOOGLE).putExtra("scope", "GCM").putExtra("sender", key).putExtra("subscription", key).putExtra("X-subscription", key)
                    .putExtra("subtype", "wp:" + gid).putExtra("X-subtype", "wp:" + gid).putExtra("kid", gid)
                    .putExtra("app", PendingIntent.getBroadcast(c, 0, new Intent(), PendingIntent.FLAG_IMMUTABLE)));   // so that Google knows which app it is
        } catch (RuntimeException e) { /* a phone without Google */ }
    }

    /** Every private link to this group on this phone: also when nothing is shared there and it is only for an SOS. */
    private static Set<String> links(Context c, String gid) {
        Set<String> all = new LinkedHashSet<String>();
        for (Link l : Store.links(c)) if (group(l.url).equals(gid)) all.add(l.url);
        for (String l : Store.alarms(c)) if (group(l).equals(gid)) all.add(l.split("\t")[0]);
        return all;
    }

    @Override public void onReceive(final Context c0, Intent i) {
        final Context c = c0.getApplicationContext();
        String what = String.valueOf(i.getAction());
        if (what.endsWith(".REGISTRATION")) {
            String id = i.getStringExtra("registration_id");
            int at = id == null ? -1 : id.indexOf(':');                          // the name we gave it, and the address
            if (at < 1) return;
            final String gid = id.substring(0, at), token = id.substring(at + 1);
            if (!token.matches("[\\w:.-]{20,400}")) return;
            later(c, new Runnable() {
                @Override public void run() {
                    for (String l : links(c, gid)) if (Wire.post(l, "{\"_type\":\"token\",\"token\":\"" + token + "\"}") == 200) Store.box(c).edit().putLong("push " + gid, System.currentTimeMillis()).apply();
                }
            });
        } else if (what.endsWith(".RECEIVE")) {
            String to = String.valueOf(i.getStringExtra("subtype"));
            if (to.startsWith("wp:")) woken(c, to.substring(3));
        }
    }

    /** Awake. Our own line is mended as well, but that takes its time: so the question goes out by itself. */
    private void woken(final Context c, final String gid) {
        later(c, new Runnable() {
            @Override public void run() {
                Beacon b = Beacon.self;
                if (b != null) b.woken(); else if (!Store.links(c).isEmpty()) Beacon.start(c);
                for (String link : links(c, gid)) {
                    Wire.Answer a = Wire.send(link, "{\"_type\":\"news\"}");
                    for (int n = 0; n < 4 && a.code < 0; n++) { SystemClock.sleep(1500); a = Wire.send(link, "{\"_type\":\"news\"}"); }   // it has only just woken up, and may have no connection yet
                    if (a.code != 200) continue;
                    try {
                        JSONArray all = new JSONArray(a.text);
                        for (int n = 0; n < all.length(); n++) Note.arrived(c, all.getJSONObject(n), link, null);
                    } catch (JSONException e) { /* nothing that makes sense */ }
                }
            }
        });
    }

    /** Android gives a receiver ten seconds, and stops the whole app if it takes longer. So it hears in time that we are done, however slow the network is, and a lock keeps the phone awake for the rest. */
    private void later(Context c, final Runnable job) {
        final PendingResult hold = goAsync();
        final AtomicBoolean told = new AtomicBoolean();
        final Runnable done = new Runnable() { @Override public void run() { if (hold != null && !told.getAndSet(true)) hold.finish(); } };
        final PowerManager.WakeLock awake = ((PowerManager) c.getSystemService(Context.POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "parea:push");
        awake.acquire(45000);
        new Handler(Looper.getMainLooper()).postDelayed(done, 8000);
        new Thread("sos-push") { @Override public void run() { try { job.run(); } finally { done.run(); if (awake.isHeld()) awake.release(); } } }.start();
    }
}
