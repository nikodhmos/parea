package gr.parea.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Vibrator;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.json.JSONObject;

/** Everything that shows up in the notification shade, and the sounds that go with it. */
final class Note {
    private Note() { }

    /** S O S: three short, three long, three short. In milliseconds: pause, buzz, pause, buzz … */
    static final long[] MORSE = { 0, 110, 110, 110, 110, 110, 330, 330, 110, 330, 110, 330, 330, 110, 110, 110, 110, 110 };
    private static final String QUIET = "share", NEWS = "news", ALARM = "sos2", MINE = "mine";

    static NotificationManager manager(Context c) { return (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE); }

    /** The same signal as a sound: res/raw/sos.ogg, by name, because its number may change with an update. */
    static Uri morse(Context c) { return Uri.parse("android.resource://" + c.getPackageName() + "/raw/sos"); }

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
            sos.setSound(morse(c), asAlarm());
            NotificationChannel mine = new NotificationChannel(MINE, c.getString(R.string.ch_mine), 4);
            mine.setSound(null, null);                                                                      // it makes its own sound, or none
            java.lang.reflect.Method add = NotificationManager.class.getMethod("createNotificationChannel", NotificationChannel.class);
            for (NotificationChannel ch : new NotificationChannel[] { share, news, sos, mine }) add.invoke(manager(c), ch);
            NotificationManager.class.getMethod("deleteNotificationChannel", String.class).invoke(manager(c), "sos");   // the one with the ordinary alarm sound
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

    private static Notification.Action button(Context c, String what, String tag, int label) {
        Intent i = new Intent(c, Boot.class).setAction(what).putExtra("tag", tag);
        return new Notification.Action.Builder(R.drawable.ic_stat, c.getString(label), PendingIntent.getBroadcast(c, (what + tag).hashCode(), i, FLAGS)).build();
    }

    /** The notice that stays up while sharing. Its SOS button works on the locked screen too. */
    static Notification ongoing(Context c, String mood) {
        int text = "precise".equals(mood) ? R.string.sharing : "approx".equals(mood) ? R.string.rough : "hand".equals(mood) ? R.string.hand
                : "off".equals(mood) ? R.string.gps_off : "signal".equals(mood) ? R.string.gps_signal : R.string.paused;
        return builder(c, QUIET).setSmallIcon(R.drawable.ic_stat).setContentTitle(c.getString(R.string.app))
                .setContentText(c.getString(text)).setContentIntent(open(c, "", 1)).addAction(button(c, Boot.SOS, "", R.string.sos))
                .setOngoing(true).setShowWhen(false).setPriority(Notification.PRIORITY_LOW).setCategory(Notification.CATEGORY_SERVICE)
                .setVisibility(Notification.VISIBILITY_PUBLIC).build();
    }

    // ───────── alerts from friends ─────────

    /** Shows an alert from the server. True if it is really on the screen. */
    static boolean alert(Context c, JSONObject d) {
        String type = d.optString("type"), tag = d.optString("tag", "news"), title = d.optString("title", "Parea"), body = d.optString("body");
        String url = d.optString("url").startsWith("/#") ? d.optString("url") : "";
        boolean sos = "sos".equals(type);
        if ("safe".equals(type)) {                                               // over: nothing may go on ringing
            String was = tag.replaceFirst("^safe-", "sos-");
            ringing.remove(was);
            manager(c).cancel(was, 2);
            Sos.close(was);
        }
        if (sos && Main.front) return false;                                     // our own page is open and does it itself
        String channel = sos ? ALARM : NEWS;
        Notification.Builder b = builder(c, channel).setSmallIcon(R.drawable.ic_stat).setContentTitle(title).setContentText(body)
                .setStyle(new Notification.BigTextStyle().bigText(body)).setWhen(d.optLong("ts", System.currentTimeMillis())).setShowWhen(true).setAutoCancel(true)
                .setContentIntent(open(c, url, tag.hashCode())).setPriority(sos ? Notification.PRIORITY_MAX : Notification.PRIORITY_HIGH)
                .setCategory(sos ? Notification.CATEGORY_ALARM : Notification.CATEGORY_MESSAGE).setColor(sos ? 0xffcf2e25 : 0xff2f5bea);
        if (sos) {
            b.addAction(button(c, Boot.HUSH, tag, R.string.hush)).setVisibility(Notification.VISIBILITY_PUBLIC);
            // On a locked phone this fills the screen, like a call.
            b.setFullScreenIntent(PendingIntent.getActivity(c, tag.hashCode() + 1, Sos.alarm(c, title, body, url, tag), FLAGS), true);
        }
        if (Build.VERSION.SDK_INT < 26) {
            if (sos) b.setSound(morse(c), asAlarm()).setVibrate(MORSE);
            else b.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)).setVibrate(new long[] { 0, 120, 60, 120 });
        }
        Notification n = b.build();
        if (sos) n.flags |= Notification.FLAG_INSISTENT;                         // over and over, until somebody looks
        try { manager(c).notify(tag, 2, n); } catch (RuntimeException e) { return false; }
        if (sos) ringing.put(tag, new String[] { title, body, url });
        return open(c, channel);
    }

    private static final Map<String, String[]> ringing = new ConcurrentHashMap<String, String[]>();   // friends' SOS that still make a sound here

    /** Stop the sound but leave the notice, so it can still be tapped. */
    static void hush(Context c, String tag) {
        String[] l = ringing.remove(tag);
        if (l == null) return;
        NotificationManager m = manager(c);
        m.cancel(tag, 2);
        m.notify(tag, 2, builder(c, QUIET).setSmallIcon(R.drawable.ic_stat).setContentTitle(l[0]).setContentText(l[1]).setAutoCancel(true)
                .setContentIntent(open(c, l[2], tag.hashCode())).setColor(0xffcf2e25).setVisibility(Notification.VISIBILITY_PUBLIC).build());
    }

    // ───────── my own SOS ─────────

    /** What has really happened with it so far, as words: a title and a line under it. */
    static String[] words(Context c) {
        switch (Call.state) {
            case Call.COUNTING: return new String[] { c.getString(R.string.my_count, Call.left), c.getString(R.string.my_count_why) };
            case Call.TRYING: return System.currentTimeMillis() - Call.since < 2500 ? new String[] { c.getString(R.string.my_sending), "" }
                    : new String[] { c.getString(R.string.my_not_yet), c.getString(R.string.my_not_yet_why) };
            case Call.ON:
                String s = Call.got.length() > 0 ? c.getString(R.string.my_got, Call.got) : c.getString(R.string.my_nobody);
                if (Call.waiting.length() > 0 && Call.got.length() > 0) s += " " + c.getString(R.string.my_waiting, Call.waiting);
                if (Beacon.trouble != null) s += " " + c.getString("off".equals(Beacon.trouble) ? R.string.my_gps_off : R.string.my_gps_signal);
                return new String[] { c.getString(R.string.my_on), s };
            default: return new String[] { "", "" };
        }
    }

    static void mine(Context c) {
        if (Call.state == Call.OFF || Call.shown()) { manager(c).cancel("mine", 3); return; }
        String[] w = words(c);
        try {
            manager(c).notify("mine", 3, builder(c, MINE).setSmallIcon(R.drawable.ic_stat).setContentTitle(w[0]).setContentText(w[1])
                    .setStyle(new Notification.BigTextStyle().bigText(w[1])).setOngoing(true).setOnlyAlertOnce(true).setShowWhen(false).setColor(0xffcf2e25)
                    .setPriority(Notification.PRIORITY_MAX).setCategory(Notification.CATEGORY_ALARM).setVisibility(Notification.VISIBILITY_PUBLIC)
                    .setContentIntent(PendingIntent.getActivity(c, 5, Sos.mine(c), FLAGS))
                    .addAction(button(c, Boot.STOP, "", Call.state == Call.ON ? R.string.im_ok : R.string.no)).build());
        } catch (RuntimeException e) { /* notices are switched off; the screen still shows it */ }
    }

    private static volatile Ringtone playing;              // held on to, or Android may tidy it away in the middle

    static void sound(Context c) {
        try {
            Ringtone r = playing = RingtoneManager.getRingtone(c, morse(c));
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
