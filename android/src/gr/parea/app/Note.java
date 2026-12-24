package gr.parea.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import org.json.JSONObject;

/** Everything that shows up in the notification shade. */
final class Note {
    private Note() { }

    private static final long[] ALARM = { 0, 700, 250, 700, 250, 700, 250, 1200 };

    static NotificationManager manager(Context c) { return (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE); }

    static void channels(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        try {
            NotificationChannel share = new NotificationChannel("share", c.getString(R.string.ch_share), 2);   // quiet
            share.setShowBadge(false);
            NotificationChannel news = new NotificationChannel("news", c.getString(R.string.ch_news), 4);      // pops up
            NotificationChannel sos = new NotificationChannel("sos", c.getString(R.string.ch_sos), 4);
            sos.enableVibration(true);
            sos.setVibrationPattern(ALARM);
            sos.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM),
                    new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());
            java.lang.reflect.Method add = NotificationManager.class.getMethod("createNotificationChannel", NotificationChannel.class);
            for (NotificationChannel ch : new NotificationChannel[] { share, news, sos }) add.invoke(manager(c), ch);
        } catch (Exception e) { /* an Android without channels */ }
    }

    private static Notification.Builder builder(Context c, String channel) {
        if (Build.VERSION.SDK_INT >= 26) {
            try {
                return Notification.Builder.class.getConstructor(Context.class, String.class).newInstance(c, channel);
            } catch (Exception e) { /* fall through */ }
        }
        return new Notification.Builder(c);
    }

    private static PendingIntent open(Context c, String where, int id) {
        Intent i = new Intent(c, Main.class).setAction("gr.parea.app.OPEN").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra("open", where);
        return PendingIntent.getActivity(c, id, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static Notification ongoing(Context c, boolean held) {
        return builder(c, "share").setSmallIcon(R.drawable.ic_stat).setContentTitle(c.getString(R.string.app))
                .setContentText(c.getString(held ? R.string.paused : R.string.sharing)).setContentIntent(open(c, "", 1))
                .setOngoing(true).setShowWhen(false).setPriority(Notification.PRIORITY_LOW).setCategory(Notification.CATEGORY_SERVICE).build();
    }

    /** Shows an alert from the server and returns its type. */
    static String alert(Context c, String json) {
        try {
            JSONObject d = new JSONObject(json);
            String type = d.optString("type"), tag = d.optString("tag", "news"), url = d.optString("url");
            boolean sos = "sos".equals(type);
            Notification.Builder b = builder(c, sos ? "sos" : "news").setSmallIcon(R.drawable.ic_stat).setContentTitle(d.optString("title", "Parea"))
                    .setContentText(d.optString("body")).setStyle(new Notification.BigTextStyle().bigText(d.optString("body")))
                    .setWhen(d.optLong("ts", System.currentTimeMillis())).setShowWhen(true).setAutoCancel(true)
                    .setContentIntent(open(c, url.startsWith("/#") ? url : "", tag.hashCode()))
                    .setPriority(Notification.PRIORITY_HIGH).setCategory(sos ? Notification.CATEGORY_ALARM : Notification.CATEGORY_MESSAGE)
                    .setColor(sos ? 0xffcf2e25 : 0xff2f5bea);
            if (Build.VERSION.SDK_INT < 26) {
                Uri sound = RingtoneManager.getDefaultUri(sos ? RingtoneManager.TYPE_ALARM : RingtoneManager.TYPE_NOTIFICATION);
                b.setSound(sound).setVibrate(sos ? ALARM : new long[] { 0, 120, 60, 120 });
            }
            manager(c).notify(tag, 2, b.build());
            return type;
        } catch (Exception e) { return ""; }
    }
}
