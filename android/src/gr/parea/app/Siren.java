package gr.parea.app;

import android.app.NotificationManager;
import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;

/**
 * The sound of a friend's SOS. Parea plays it itself, as an alarm clock does,
 * because phones that are silent or only vibrate may leave out the sound of a
 * notice. Whatever the volume was: it goes up as far as it can, and back
 * afterwards. Only "Do not disturb" keeps it quiet.
 */
final class Siren {
    private static final long LONGEST = 80000;             // the server makes it ring again until somebody has seen it
    private static final Handler hand = new Handler(Looper.getMainLooper());
    private static MediaPlayer player;

    private Siren() { }

    /** Has whoever carries this phone asked not to be disturbed? */
    static boolean unwanted(Context c) {
        try { return Note.manager(c).getCurrentInterruptionFilter() > NotificationManager.INTERRUPTION_FILTER_ALL; } catch (RuntimeException e) { return false; }
    }

    private static AudioManager audio(Context c) { return (AudioManager) c.getSystemService(Context.AUDIO_SERVICE); }

    /** Over and over, or once for a test. */
    static synchronized void ring(Context c0, boolean once) {
        final Context c = c0.getApplicationContext();
        if (unwanted(c) || (once && player != null)) return;
        stop(c);
        louder(c);
        try {
            final MediaPlayer p = new MediaPlayer();
            player = p;
            p.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            p.setWakeMode(c, PowerManager.PARTIAL_WAKE_LOCK);
            p.setDataSource(c, Note.morse(c));
            p.setLooping(!once);
            p.setOnCompletionListener(new MediaPlayer.OnCompletionListener() { @Override public void onCompletion(MediaPlayer x) { over(c, x); } });
            p.prepare();
            p.start();
            hand.postDelayed(new Runnable() { @Override public void run() { over(c, p); } }, LONGEST);
        } catch (Exception e) {
            stop(c);
            Note.sound(c);
        }
    }

    private static synchronized void over(Context c, MediaPlayer p) { if (player == p) stop(c); }

    static synchronized void stop(Context c) {
        MediaPlayer p = player;
        player = null;
        if (p != null) try { p.release(); } catch (RuntimeException e) { /* it is gone already */ }
        back(c);
    }

    private static void louder(Context c) {
        try {
            AudioManager a = audio(c);
            int was = a.getStreamVolume(AudioManager.STREAM_ALARM), most = a.getStreamMaxVolume(AudioManager.STREAM_ALARM);
            if (was >= most) return;
            Store.box(c).edit().putLong("volume", was).commit();                 // written down, in case the phone stops us in the middle
            a.setStreamVolume(AudioManager.STREAM_ALARM, most, 0);
        } catch (RuntimeException e) { /* a phone that doesn't allow it: as loud as it is */ }
    }

    /** As it was. Unless somebody has turned it down meanwhile: then they meant it. */
    static void back(Context c) {
        long was = Store.box(c).getLong("volume", -1);
        if (was < 0) return;
        Store.box(c).edit().putLong("volume", -1).commit();
        try {
            AudioManager a = audio(c);
            if (a.getStreamVolume(AudioManager.STREAM_ALARM) == a.getStreamMaxVolume(AudioManager.STREAM_ALARM)) a.setStreamVolume(AudioManager.STREAM_ALARM, (int) was, 0);
        } catch (RuntimeException e) { /* it stays loud */ }
    }
}
