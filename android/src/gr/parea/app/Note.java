package gr.parea.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.RemoteInput;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.os.Vibrator;
import android.service.notification.StatusBarNotification;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.json.JSONException;
import org.json.JSONObject;

/** Everything that shows up in the notification shade, and the sounds that go with it. */
final class Note {
    private Note() { }

    /** S O S: three short, three long, three short. In milliseconds: pause, buzz, pause, buzz … */
    static final long[] MORSE = { 0, 110, 110, 110, 110, 110, 330, 330, 110, 330, 110, 330, 330, 110, 110, 110, 110, 110 };
    private static final String QUIET = "share", NEWS = "news", ALARM = "sos3", MINE = "mine";

    static NotificationManager manager(Context c) { return (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE); }

    /** The same signal as a sound: res/raw/sos.ogg, by name, because its number may change with an update. */
    static Uri morse(Context c) { return Uri.parse("android.resource://" + c.getPackageName() + "/raw/sos"); }
    /** An ordinary ringing tone: nobody should think of an SOS because their phone is being looked for. */
    static Uri bell(Context c) { return Uri.parse("android.resource://" + c.getPackageName() + "/raw/ring"); }

    /** Plays at the volume of the alarm clock, so it is heard with the phone on silent. */
    private static AudioAttributes asAlarm() {
        return new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build();
    }

    static void channels(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        try {
            NotificationChannel share = new NotificationChannel(QUIET, c.getString(R.string.ch_share), 2);   // no sound
            share.setShowBadge(false);
            NotificationChannel news = new NotificationChannel(NEWS, c.getString(R.string.ch_news), 4);      // pops up
            NotificationChannel sos = new NotificationChannel(ALARM, c.getString(R.string.ch_sos), 4);
            sos.enableVibration(true);
            sos.setVibrationPattern(MORSE);
            sos.setSound(null, null);                                                                       // Siren makes it: a notice may have none on a phone that is silent
            NotificationChannel mine = new NotificationChannel(MINE, c.getString(R.string.ch_mine), 4);
            mine.setSound(null, null);                                                                      // it makes its own sound, or none
            java.lang.reflect.Method add = NotificationManager.class.getMethod("createNotificationChannel", NotificationChannel.class);
            for (NotificationChannel ch : new NotificationChannel[] { share, news, sos, mine }) add.invoke(manager(c), ch);
            NotificationManager.class.getMethod("deleteNotificationChannel", String.class).invoke(manager(c), "sos2");   // the one that made the sound itself
        } catch (Exception e) { /* an Android without channels */ }
    }

    /** Does Android let this kind of notice through, or did somebody switch it off? */
    private static boolean open(Context c, String channel) {
        if (!Store.alerts(c)) return false;
        if (Build.VERSION.SDK_INT < 26) return true;
        try {
            Object ch = NotificationManager.class.getMethod("getNotificationChannel", String.class).invoke(manager(c), channel);
            return ch == null || (Integer) ch.getClass().getMethod("getImportance").invoke(ch) > 0;
        } catch (Exception e) { return true; }
    }

    private static Notification.Builder builder(Context c, String channel) {
        if (Build.VERSION.SDK_INT >= 26) {
            try {
                return Notification.Builder.class.getConstructor(Context.class, String.class).newInstance(c, channel);
            } catch (Exception e) { /* fall through */ }
        }
        return new Notification.Builder(c);
    }

    private static final int FLAGS = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;

    /** Opens the app, at "/#g=…&p=…" if there is something to look at. */
    static Intent app(Context c, String where) {
        return new Intent(c, Main.class).setAction("gr.parea.app.OPEN").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra("open", where);
    }

    private static PendingIntent open(Context c, String where, int id) { return PendingIntent.getActivity(c, id, app(c, where), FLAGS); }

    private static Notification.Action button(Context c, String what, int label) {
        return new Notification.Action.Builder(R.drawable.ic_stat, c.getString(label), PendingIntent.getBroadcast(c, what.hashCode(), new Intent(c, Boot.class).setAction(what), FLAGS)).build();
    }

    /** The notice that stays up while sharing. Its SOS button works on the locked screen too. */
    static Notification ongoing(Context c, String mood) {
        int text = "precise".equals(mood) ? R.string.sharing : "approx".equals(mood) ? R.string.rough : "hand".equals(mood) ? R.string.hand
                : "off".equals(mood) ? R.string.gps_off : "signal".equals(mood) ? R.string.gps_signal : "saver".equals(mood) ? R.string.gps_saver : "mock".equals(mood) ? R.string.gps_mock : R.string.paused;
        return builder(c, QUIET).setSmallIcon(R.drawable.ic_stat).setContentTitle(c.getString(R.string.app))
                .setContentText(c.getString(text)).setContentIntent(open(c, "", 1)).addAction(button(c, Boot.SOS, R.string.sos))
                .setOngoing(true).setShowWhen(false).setPriority(Notification.PRIORITY_LOW).setCategory(Notification.CATEGORY_SERVICE)
                .setVisibility(Notification.VISIBILITY_PUBLIC).build();
    }

    /**
     * Android has stopped the app and does not let it start by itself. Without
     * this, nobody would notice for hours: neither friends, who take the old
     * position for a phone that is off, nor whoever carries it.
     */
    static void stopped(Context c) {
        try {
            channels(c);
            manager(c).notify(4, builder(c, NEWS).setSmallIcon(R.drawable.ic_stat).setContentTitle(c.getString(R.string.stopped)).setContentText(c.getString(R.string.stopped_why))
                    .setStyle(new Notification.BigTextStyle().bigText(c.getString(R.string.stopped_why))).setContentIntent(open(c, "", 1)).setAutoCancel(true).setOnlyAlertOnce(true)
                    .setPriority(Notification.PRIORITY_HIGH).setColor(0xff2f5bea).build());
        } catch (RuntimeException e) { /* not even that is allowed */ }
    }
    static void running(Context c) { manager(c).cancel(4); }

    // ───────── alerts from friends ─────────

    /** Whose SOS this is, which one of theirs, and where to say that it was seen. Goes along with every button. */
    private static Intent about(Intent i, String tag, String link, JSONObject d) {
        return i.putExtra("tag", tag).putExtra("link", link).putExtra("of", d.optString("of")).putExtra("key", key(d));
    }
    private static String key(JSONObject d) { return d.optString("of") + "@" + d.optLong("ts"); }

    private static PendingIntent sawIt(Context c, String tag, String link, JSONObject d) {
        return PendingIntent.getBroadcast(c, ("saw" + tag).hashCode(), about(new Intent(c, Boot.class).setAction(Boot.SAW), tag, link, d), FLAGS);
    }

    /** This very SOS was already seen here, and the server just doesn't know yet: say it again instead of ringing. */
    static boolean known(Context c, JSONObject d, String link) {
        if (!Store.saw(c, key(d))) return false;
        tell(link, d.optString("of"));
        return true;
    }

    /** Somebody has done something about it: opened it, stopped the sound or swept it away. */
    static void saw(Context c, Intent i) {
        String tag = i.getStringExtra("tag"), link = i.getStringExtra("link"), of = i.getStringExtra("of"), key = i.getStringExtra("key");
        if (tag == null || link == null || key == null) return;
        Store.sawIt(c, key);
        hush(c, tag, true);
        tell(link, of);
    }

    /** Until the server has it, or for half an hour: after that it asks again by itself. */
    private static void tell(final String link, final String of) {
        new Thread("sos-saw") {
            @Override public void run() {
                String json = "{\"_type\":\"saw\",\"of\":\"" + of.replaceAll("[^\\w-]", "") + "\"}";
                for (int n = 0; n < 90 && Wire.post(link, json) < 0; n++) SystemClock.sleep(n < 10 ? 3000 : 20000);
            }
        }.start();
    }

    /** Can a friend's SOS ring on this phone? */
    static boolean rings(Context c) { return open(c, ALARM) && !Siren.unwanted(c); }

    /**
     * Something from the server, over our own line or after Google has woken the
     * phone up. An SOS and a test are answered, so that whoever sent them sees that
     * they have arrived: over the `line` if there is one, or else by themselves.
     */
    static void arrived(Context c, JSONObject d, String link, Wire.Line line) {
        String type = d.optString("type"), of = d.optString("of").replaceAll("[^\\w-]", "");
        boolean sos = "sos".equals(type);
        if (sos ? known(c, d, link) : "trial".equals(type) && Store.saw(c, key(d))) return;
        if (sos) unsaid.put(d.optString("tag", "news"), new String[] { link, of });
        boolean shown = alert(c, d, link);
        if (!shown) return;
        if (sos) { unsaid.remove(d.optString("tag", "news")); say(link, "{\"_type\":\"got\",\"of\":\"" + of + "\"}", line); }
        else if ("drill".equals(type) || "trial".equals(type)) say(link, "{\"_type\":\"rang\",\"of\":\"" + of + "\",\"ts\":" + d.optLong("ts") + "}", line);
    }

    private static final Map<String, String[]> unsaid = new ConcurrentHashMap<String, String[]>();   // an SOS that is here but makes no sound yet: whose, and where to say so once it does

    private static void say(final String link, final String json, Wire.Line line) {
        if (line != null && line.say(json)) return;
        new Thread("sos-got") { @Override public void run() { for (int n = 0; n < 10 && Wire.post(link, json) < 0; n++) SystemClock.sleep(2000); } }.start();
    }

    /** By now it does make a sound: "Do not disturb" is off, or the call is over. */
    static void sounds(Context c) {
        for (Map.Entry<String, String[]> e : unsaid.entrySet()) if (ringing.containsKey(e.getKey()) && open(c, ALARM)) { unsaid.remove(e.getKey()); say(e.getValue()[0], "{\"_type\":\"got\",\"of\":\"" + e.getValue()[1] + "\"}", null); }
    }

    /** Shows an alert from the server. True if it is really on the screen. `link` is the group it came from. */
    static synchronized boolean alert(final Context c, final JSONObject d, final String link) {
        final String type = d.optString("type"), tag = d.optString("tag", "news"), title = d.optString("title", "Parea"), body = d.optString("body");
        String url = d.optString("url").startsWith("/#") ? d.optString("url") : "";
        final boolean sos = "sos".equals(type) || "trial".equals(type), drill = "drill".equals(type);     // a trial is the real thing on one's own phone, for a minute; a test for others is the same sound, once
        boolean chat = "chat".equals(type), buzz = "buzz".equals(type);
        if (!sos && twice(tag + "@" + d.optLong("ts") + "@" + d.optLong("id"))) return false;
        if ("safe".equals(type)) {                                               // over: nothing may go on ringing
            String was = tag.replaceFirst("^safe-", "sos-");
            over(c, was);
            manager(c).cancel(was, 2);
            Sos.close(was);
            if (Main.front) return false;                                        // our own page says it
        }
        if (sos && ringing.containsKey(tag) && key(d).equals(keys.get(tag)) && Siren.busy()) return rings(c);     // it came the other way as well, or the server asks again
        String channel = sos || drill ? ALARM : NEWS;
        Notification.Builder b = builder(c, channel).setSmallIcon(R.drawable.ic_stat).setContentTitle(title).setContentText(body)
                .setStyle(new Notification.BigTextStyle().bigText(body)).setWhen(d.optLong("ts", System.currentTimeMillis())).setShowWhen(true).setAutoCancel(true)
                .setContentIntent(sos ? PendingIntent.getActivity(c, tag.hashCode(), about(app(c, url), tag, link, d), FLAGS) : open(c, url, tag.hashCode())).setPriority(sos ? Notification.PRIORITY_MAX : Notification.PRIORITY_HIGH)
                .setCategory(sos ? Notification.CATEGORY_ALARM : Notification.CATEGORY_MESSAGE).setColor(sos ? 0xffcf2e25 : 0xff2f5bea);
        if (sos) {
            PendingIntent saw = sawIt(c, tag, link, d);
            b.addAction(new Notification.Action.Builder(R.drawable.ic_stat, c.getString(R.string.hush), saw).build()).setDeleteIntent(saw).setVisibility(Notification.VISIBILITY_PUBLIC);
            // On a locked phone this fills the screen, like a call.
            b.setFullScreenIntent(PendingIntent.getActivity(c, tag.hashCode() + 1, about(Sos.alarm(c, title, body, url), tag, link, d), FLAGS), true);
        }
        if (chat) talk(c, b, tag, title, body, url, link);
        if (buzz) {
            PendingIntent found = PendingIntent.getBroadcast(c, Boot.FOUND.hashCode(), new Intent(c, Boot.class).setAction(Boot.FOUND), FLAGS);
            b.addAction(new Notification.Action.Builder(R.drawable.ic_stat, c.getString(R.string.found), found).build()).setDeleteIntent(found).setVisibility(Notification.VISIBILITY_PUBLIC);
            lost = tag;
            Siren.find(c);
            shake(c, new long[] { 0, 500, 300, 500, 300, 500, 900, 500, 300, 500, 300, 500 });
        }
        if (Build.VERSION.SDK_INT < 26) {
            if (sos || drill) b.setVibrate(MORSE);
            else b.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)).setVibrate(new long[] { 0, 120, 60, 120 });
        }
        final Notification n = b.build();
        if (sos) {
            n.flags |= Notification.FLAG_INSISTENT;                              // over and over, until somebody looks
            ringing.put(tag, n);
            keys.put(tag, key(d));
            Siren.ring(c, false, lasts(c, tag, d, link));                        // also if notices are switched off, and if our own page is open: that may be stuck
        } else if (drill) Siren.ring(c, true, 20000);
        Runnable show = new Runnable() {
            @Override public void run() {
                if (sos && (!ringing.containsKey(tag) || (Main.front && onPage.contains(tag)))) return;
                try {
                    if (sos) manager(c).cancel(tag, 2);                          // the quiet notice of the last time makes no sound again
                    manager(c).notify(tag, 2, n);
                } catch (RuntimeException e) { /* notices are switched off: it sounds all the same */ }
            }
        };
        if (sos && Main.front) hand.postDelayed(show, 2500);                     // our own page fills the screen with it, unless it is still loading or has no connection
        else if (!drill || !Main.front) show.run();
        return sos || drill ? rings(c) : open(c, channel);
    }

    // ───────── for how long an SOS sounds ─────────

    private static final Handler hand = new Handler(Looper.getMainLooper());
    private static final long LOUD = 5 * 60000L, LATER = 75000, PAUSE = 150000, LONG = 30 * 60000L;
    private static final Map<String, String> keys = new ConcurrentHashMap<String, String>();        // which SOS of theirs is sounding
    private static final Map<String, Long> first = new ConcurrentHashMap<String, Long>();           // when that was first heard here
    private static final Map<String, Runnable> next = new ConcurrentHashMap<String, Runnable>();
    private static final java.util.Set<String> onPage = ConcurrentHashMap.newKeySet();              // our own page shows these
    private static PowerManager.WakeLock awake;

    /**
     * The first five minutes without a gap. After that a bit more than a minute at
     * a time, with a pause in between, and that for half an hour. The phone sees to
     * it by itself, because the connection may be gone by then; the server goes on
     * asking after that. Seen, or over: then it stops at once.
     */
    private static long lasts(final Context c, final String tag, final JSONObject d, final String link) {
        final long now = SystemClock.elapsedRealtime();
        String key = key(d);
        if ("trial".equals(d.optString("type"))) {
            plan(tag, 60000, new Runnable() { @Override public void run() { over(c, tag); manager(c).cancel(tag, 2); Sos.close(tag); } });
            return 60000;
        }
        if (!first.containsKey(key)) {
            first.put(key, now);
            if (awake == null) (awake = ((PowerManager) c.getSystemService(Context.POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "parea:friend")).setReferenceCounted(false);
            awake.acquire(LONG);
        }
        final long began = first.get(key), ms = Math.max(LATER, began + LOUD - now);
        plan(tag, ms, new Runnable() {
            @Override public void run() {
                hush(c, tag, false);
                if (SystemClock.elapsedRealtime() - began < LONG) plan(tag, PAUSE, new Runnable() { @Override public void run() { if (!ringing.containsKey(tag) && !Store.saw(c, key(d))) alert(c, d, link); } });
            }
        });
        return ms;
    }

    private static void plan(String tag, long ms, Runnable r) {
        Runnable old = next.put(tag, r);
        if (old != null) hand.removeCallbacks(old);
        hand.postDelayed(r, ms);
    }

    /** Seen, or ended: nothing of it goes on. */
    private static void over(Context c, String tag) {
        ringing.remove(tag);
        keys.remove(tag);
        unsaid.remove(tag);
        onPage.remove(tag);
        Runnable r = next.remove(tag);
        if (r != null) hand.removeCallbacks(r);
        if (ringing.isEmpty()) Siren.hush(c);
        if (next.isEmpty() && awake != null && awake.isHeld()) awake.release();
    }

    /** Our own page shows that SOS, as large as the screen: no notice has to lie on top of it. */
    static void shows(Context c, String tag) { if (Main.front) { onPage.add(tag); manager(c).cancel(tag, 2); } }

    /** Our own page isn't on the screen any more, or the phone has just been locked: what still sounds has to be seen all the same. */
    static void left(Context c) {
        for (Map.Entry<String, Notification> e : ringing.entrySet()) if (onPage.remove(e.getKey())) try { manager(c).notify(e.getKey(), 2, e.getValue()); } catch (RuntimeException x) { /* notices are switched off */ }
    }

    /** Closed on the page: that one has been seen. */
    static void seen(Context c, String tag) {
        String k = keys.get(tag);
        if (k != null) Store.sawIt(c, k);
        over(c, tag);
        manager(c).cancel(tag, 2);
    }

    /** All of them, and whoever was looking for this phone has found it. */
    static void seen(Context c) {
        for (String tag : ringing.keySet()) seen(c, tag);
        found(c);
    }

    /** For more than an hour no friend's SOS could have been heard here. Whoever carries this phone is told, without a sound. */
    static void mute(Context c) {
        String why = c.getString(Siren.unwanted(c) ? R.string.mute_dnd : R.string.mute_off);
        try {
            manager(c).notify(5, builder(c, QUIET).setSmallIcon(R.drawable.ic_stat).setContentTitle(c.getString(R.string.mute)).setContentText(why).setStyle(new Notification.BigTextStyle().bigText(why))
                    .setAutoCancel(true).setColor(0xffcf2e25).setPriority(Notification.PRIORITY_LOW).setContentIntent(open(c, "/#ready", 7)).build());
        } catch (RuntimeException e) { /* notices are switched off altogether: the page says so when it is opened */ }
    }

    /** While it sounds on a phone where nothing else of ours is running. */
    static Notification sounding(Context c) {
        return builder(c, QUIET).setSmallIcon(R.drawable.ic_stat).setContentTitle(c.getString(R.string.app)).setContentText(c.getString(R.string.sounding)).setContentIntent(open(c, "", 1)).setColor(0xffcf2e25).setPriority(Notification.PRIORITY_LOW).build();
    }

    // ───────── messages ─────────

    /** What has been written in each conversation since somebody last looked at it: one notice with all of it, not one for each. */
    private static final Map<String, List<String>> written = new ConcurrentHashMap<String, List<String>>();
    private static volatile String lost;                   // the notice that says who is looking for this phone

    private static synchronized List<String> more(Context c, String tag, String line) {
        List<String> all = up(c, tag) ? written.get(tag) : null;
        if (all == null) written.put(tag, all = new ArrayList<String>());
        all.add(line);
        if (all.size() > 6) all.remove(0);
        return new ArrayList<String>(all);
    }

    /** Is that notice still there, or has it been swept away? */
    private static boolean up(Context c, String tag) {
        try { for (StatusBarNotification n : manager(c).getActiveNotifications()) if (tag.equals(n.getTag())) return true; } catch (RuntimeException e) { /* then it isn't */ }
        return false;
    }

    /** All that is new there, and a way to answer without opening the app. */
    private static void talk(Context c, Notification.Builder b, String tag, String title, String line, String url, String link) {
        List<String> all = more(c, tag, line);
        if (all.size() > 1) {
            Notification.InboxStyle s = new Notification.InboxStyle();
            for (String x : all) s.addLine(x);
            b.setStyle(s).setNumber(all.size());
        }
        Intent i = new Intent(c, Boot.class).setAction(Boot.REPLY).putExtra("tag", tag).putExtra("link", link).putExtra("url", url).putExtra("title", title);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? 0x02000000 : 0);         // Android has to put the words into this one
        b.addAction(new Notification.Action.Builder(R.drawable.ic_stat, c.getString(R.string.answer), PendingIntent.getBroadcast(c, ("re " + tag).hashCode(), i, flags))
                .addRemoteInput(new RemoteInput.Builder("text").setLabel(c.getString(R.string.answer)).build()).build());
    }

    /** Written in the notice itself. It shows there at once, and goes out as soon as there is a connection, with the time when it was written. */
    static void answer(final Context c, Intent i) {
        Bundle b = RemoteInput.getResultsFromIntent(i);
        CharSequence words = b == null ? null : b.getCharSequence("text");
        final String text = words == null ? "" : words.toString().trim(), tag = i.getStringExtra("tag"), link = i.getStringExtra("link"), url = i.getStringExtra("url");
        if (text.length() == 0 || tag == null || link == null || url == null) return;
        int at = url.indexOf("&c=");
        String to = at < 0 ? "all" : url.substring(at + 3);                      // everybody, or the one who wrote
        final JSONObject say = new JSONObject();
        try {
            say.put("_type", "chat").put("text", text).put("n", Long.toString(System.nanoTime(), 36));
            if (!to.equals("all")) say.put("to", to);
        } catch (JSONException e) { return; }
        String mine = c.getString(R.string.me, text);
        Notification.InboxStyle s = new Notification.InboxStyle();
        for (String x : more(c, tag, mine)) s.addLine(x);
        try {
            manager(c).notify(tag, 2, builder(c, QUIET).setSmallIcon(R.drawable.ic_stat).setContentTitle(i.getStringExtra("title")).setContentText(mine).setStyle(s).setAutoCancel(true)
                    .setOnlyAlertOnce(true).setContentIntent(open(c, url, tag.hashCode())).setColor(0xff2f5bea).build());
        } catch (RuntimeException e) { /* notices are switched off */ }
        final long when = SystemClock.elapsedRealtime();
        new Thread("sos-answer") {
            @Override public void run() {
                for (int n = 0; n < 150; n++) {
                    try { say.put("age", (SystemClock.elapsedRealtime() - when) / 1000.0); } catch (JSONException e) { return; }
                    if (Wire.post(link, say.toString()) >= 0) return;
                    SystemClock.sleep(n < 10 ? 3000 : 20000);
                }
            }
        }.start();
    }

    /** That conversation is open in the app: whoever reads it there needs no notice of it. */
    static void read(Context c, String tag) {
        written.remove(tag);
        try { manager(c).cancel(tag, 2); } catch (RuntimeException e) { /* there was none */ }
    }

    /** "Found it", pressed here or in the app. */
    static void found(Context c) {
        Siren.found(c);
        String tag = lost;
        lost = null;
        if (tag != null) manager(c).cancel(tag, 2);
    }

    /** After a broken connection the server sends again what may have got lost. What did arrive makes no second sound. */
    private static boolean twice(String key) {
        synchronized (heard) {
            if (!heard.add(key)) return true;
            if (heard.size() > 60) { java.util.Iterator<String> i = heard.iterator(); i.next(); i.remove(); }
            return false;
        }
    }
    private static final java.util.Set<String> heard = new java.util.LinkedHashSet<String>();

    private static final Map<String, Notification> ringing = new ConcurrentHashMap<String, Notification>();   // friends' SOS that make a sound here right now

    /** Stop the sound but leave the notice, so it can still be tapped. Not `seen` yet? Then it says so, and rings again in a while. */
    static void hush(Context c, String tag, boolean seen) {
        Notification was = ringing.remove(tag);
        if (seen) over(c, tag); else if (ringing.isEmpty()) Siren.hush(c);
        if (was == null && !seen) return;
        NotificationManager m = manager(c);
        m.cancel(tag, 2);
        if (was == null) return;
        Notification.Builder b = builder(c, QUIET).setSmallIcon(R.drawable.ic_stat).setContentTitle(was.extras.getCharSequence(Notification.EXTRA_TITLE))
                .setContentText(was.extras.getCharSequence(Notification.EXTRA_TEXT)).setAutoCancel(true).setContentIntent(was.contentIntent).setColor(0xffcf2e25).setVisibility(Notification.VISIBILITY_PUBLIC);
        if (!seen) b.setDeleteIntent(was.deleteIntent).addAction(new Notification.Action.Builder(R.drawable.ic_stat, c.getString(R.string.saw_it), was.deleteIntent).build());
        m.notify(tag, 2, b.build());
    }

    // ───────── my own SOS ─────────

    /** What has really happened with it so far, as words: a title and a line under it. */
    static String[] words(Context c) {
        switch (Call.state) {
            case Call.COUNTING: return Call.crash ? new String[] { c.getString(R.string.crash_count, Call.left), c.getString(R.string.crash_why) } : new String[] { c.getString(R.string.my_count, Call.left), c.getString(R.string.my_count_why) };
            case Call.TRYING: return System.currentTimeMillis() - Call.since < 2500 ? new String[] { c.getString(R.string.my_sending), "" }
                    : new String[] { c.getString(R.string.my_not_yet), c.getString(R.string.my_not_yet_why) };
            case Call.ON:
                String s = !Call.answered ? "" : Call.saw.length() > 0 ? c.getString(R.string.my_saw, Call.saw) : Call.got.length() > 0 ? c.getString(R.string.my_unseen) : c.getString(R.string.my_nobody);
                if (Call.got.length() > 0) s += " " + c.getString(R.string.my_rings, Call.got);
                if (Call.waiting.length() > 0 && Call.got.length() + Call.saw.length() > 0) s += " " + c.getString(R.string.my_waiting, Call.waiting);
                if (Beacon.trouble != null) s += " " + c.getString("off".equals(Beacon.trouble) ? R.string.my_gps_off : "saver".equals(Beacon.trouble) ? R.string.my_gps_saver : "mock".equals(Beacon.trouble) ? R.string.my_gps_mock : R.string.my_gps_signal);
                else if (!Store.exact(c)) s += " " + c.getString(R.string.my_vague);
                return new String[] { c.getString(R.string.my_on), s.trim() };
            default: return new String[] { "", "" };
        }
    }

    static void mine(Context c) {
        if (Call.state == Call.OFF || Call.shown()) { manager(c).cancel("mine", 3); return; }
        String[] w = words(c);
        try {
            Notification.Builder b = builder(c, MINE);
            if (Call.crash && Call.state == Call.COUNTING) b.setFullScreenIntent(PendingIntent.getActivity(c, 9, Sos.mine(c), FLAGS), true);   // like a call: over the lock screen
            manager(c).notify("mine", 3, b.setSmallIcon(R.drawable.ic_stat).setContentTitle(w[0]).setContentText(w[1])
                    .setStyle(new Notification.BigTextStyle().bigText(w[1])).setOngoing(true).setOnlyAlertOnce(true).setShowWhen(false).setColor(0xffcf2e25)
                    .setPriority(Notification.PRIORITY_MAX).setCategory(Notification.CATEGORY_ALARM).setVisibility(Notification.VISIBILITY_PUBLIC)
                    .setContentIntent(PendingIntent.getActivity(c, 5, Sos.mine(c), FLAGS))
                    .addAction(Call.state == Call.COUNTING ? button(c, Boot.STOP, R.string.no) : fine(c)).build());
        } catch (RuntimeException e) { /* notices are switched off; the screen still shows it */ }
    }

    /** Pressed without a connection, and then this phone was off: they should know that nobody heard it. */
    static void never(Context c, long pressed) {
        String title = c.getString(R.string.my_never, new java.text.SimpleDateFormat("HH:mm", java.util.Locale.ROOT).format(new java.util.Date(pressed))), why = c.getString(R.string.my_never_why);
        try {
            manager(c).notify("never", 4, builder(c, NEWS).setSmallIcon(R.drawable.ic_stat).setContentTitle(title).setContentText(why).setStyle(new Notification.BigTextStyle().bigText(why))
                    .setAutoCancel(true).setColor(0xffcf2e25).setPriority(Notification.PRIORITY_HIGH).setContentIntent(open(c, "", 6)).build());
        } catch (RuntimeException e) { /* notices are switched off */ }
    }

    /** "I'm OK" in the notice. Android asks for the PIN first, and our own screen does too, in case Android doesn't. */
    private static Notification.Action fine(Context c) {
        Notification.Action.Builder b = new Notification.Action.Builder(R.drawable.ic_stat, c.getString(Call.state == Call.ON ? R.string.im_ok : R.string.no), PendingIntent.getActivity(c, 8, Sos.fine(c), FLAGS));
        if (Build.VERSION.SDK_INT >= 31) try { Notification.Action.Builder.class.getMethod("setAuthenticationRequired", boolean.class).invoke(b, true); } catch (Exception e) { /* our own screen asks */ }
        return b.build();
    }

    private static volatile Ringtone playing;              // held on to, or Android may tidy it away in the middle

    static void sound(Context c) { sound(c, morse(c)); }
    static void sound(Context c, Uri what) {
        try {
            Ringtone r = playing = RingtoneManager.getRingtone(c, what);
            if (r == null) return;
            r.setAudioAttributes(asAlarm());
            r.play();
        } catch (RuntimeException e) { /* it still shakes */ }
    }

    @SuppressWarnings("deprecation")
    static void shake(Context c, long[] how) {
        try { ((Vibrator) c.getSystemService(Context.VIBRATOR_SERVICE)).vibrate(how, -1, asAlarm()); } catch (RuntimeException e) { /* a phone that can't */ }
    }
}
