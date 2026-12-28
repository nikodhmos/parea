package gr.parea.app;

import android.app.NotificationManager;
import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;

/**
 * The sound of a friend's SOS, and of a phone that somebody is looking for.
 * Parea plays it itself, as an alarm clock does,
 * because phones that are silent or only vibrate may leave out the sound of a
 * notice. Whatever the volume was: it goes up as far as it can, and back
 * afterwards. Only "Do not disturb" keeps it quiet.
 */
final class Siren {
    private static final long LONGEST = 80000;             // the server makes it ring again until somebody has seen it
    private static final Handler hand = new Handler(Looper.getMainLooper());
    private static final int FIND = 1, SOS = 2, CRASH = 3;
    private static MediaPlayer player;
    private static int what;                               // of these three is sounding; a later one takes over only from what matters less

    private Siren() { }

    /** Has whoever carries this phone asked not to be disturbed? */
    static boolean unwanted(Context c) {
        try { return Note.manager(c).getCurrentInterruptionFilter() > NotificationManager.INTERRUPTION_FILTER_ALL; } catch (RuntimeException e) { return false; }
    }

    private static AudioManager audio(Context c) { return (AudioManager) c.getSystemService(Context.AUDIO_SERVICE); }

    /** A friend's SOS: over and over, or once for a test. */
    static void ring(Context c, boolean once) { play(c, Note.morse(c), once, LONGEST, SOS); }

    /** Somebody is looking for this phone: an ordinary ringing tone, for half a minute. */
    static void find(Context c) { play(c, Note.bell(c), false, 30000, FIND); }

    /** "Are you OK?" after what may have been a crash. That has to be heard, whatever they have asked for. */
    static void ask(Context c) { play(c, Note.bell(c), false, LONGEST, CRASH); }

    private static synchronized void play(Context c0, final Uri sound, boolean once, long longest, int kind) {
        final Context c = c0.getApplicationContext();
        if ((kind != CRASH && unwanted(c)) || (player != null && (once || what > kind))) return;
        stop(c);
        what = kind;
        louder(c);
        try {
            final MediaPlayer p = new MediaPlayer();
            player = p;
            p.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            p.setWakeMode(c, PowerManager.PARTIAL_WAKE_LOCK);
            p.setDataSource(c, sound);
            p.setLooping(!once);
            p.setOnCompletionListener(new MediaPlayer.OnCompletionListener() { @Override public void onCompletion(MediaPlayer x) { over(c, x); } });
            p.prepare();
            p.start();
            hand.postDelayed(new Runnable() { @Override public void run() { over(c, p); } }, longest);
        } catch (Exception e) {
            stop(c);
            Note.sound(c, sound);
        }
    }

    private static synchronized void over(Context c, MediaPlayer p) { if (player == p) stop(c); }

    static synchronized void stop(Context c) {
        MediaPlayer p = player;
        player = null;
        what = 0;
        if (p != null) try { p.release(); } catch (RuntimeException e) { /* it is gone already */ }
        back(c);
    }

    /** The SOS is over, or the phone is found. The question after a crash goes on until it is answered. */
    static synchronized void hush(Context c) { if (what != CRASH) stop(c); }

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
