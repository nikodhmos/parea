package gr.parea.app;

import android.app.NotificationManager;
import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;

/**
 * The sound of a friend's SOS, and of a phone that somebody is looking for.
 * Parea plays it itself, as an alarm clock does, because phones that are silent
 * or only vibrate may leave out the sound of a notice. Whatever the volume was:
 * it goes up as far as it can, again if somebody turns it down, and back
 * afterwards. Once a second it looks how things are: under "Do not disturb" and
 * during a phone call there is no sound, and as soon as that is over there is.
 */
final class Siren {
    static final int FIND = 1, SOS = 2, CRASH = 3;         // a later one takes over only from what matters less
    private static final Handler hand = new Handler(Looper.getMainLooper());
    private static MediaPlayer player;
    private static int what;                               // of these three it is about just now, also while it has to be quiet
    private static Uri sound;
    private static boolean once, ears;                     // a single time; and with headphones or the like connected
    private static long retry;                             // it wouldn't play: not again before then
    private static long until, waits;                      // until when it sounds; and until when an SOS would, that came in the middle of a more important question
    private static Context app;

    private Siren() { }

    /** Has whoever carries this phone asked not to be disturbed? */
    static boolean unwanted(Context c) {
        try { return Note.manager(c).getCurrentInterruptionFilter() > NotificationManager.INTERRUPTION_FILTER_ALL; } catch (RuntimeException e) { return false; }
    }

    private static AudioManager audio(Context c) { return (AudioManager) c.getSystemService(Context.AUDIO_SERVICE); }

    /** On the phone, with this one at somebody's ear, or something in it. On the loudspeaker it isn't. */
    private static boolean talking(Context c) {
        try { AudioManager a = audio(c); int m = a.getMode(); return (m == AudioManager.MODE_IN_CALL || m == AudioManager.MODE_IN_COMMUNICATION) && !a.isSpeakerphoneOn(); } catch (RuntimeException e) { return false; }
    }

    /** A friend's SOS, for so long; or a test, once. */
    static void ring(Context c, boolean once, long ms) { play(c, Note.morse(c), once, ms, SOS); }

    /** Somebody is looking for this phone: an ordinary ringing tone, for half a minute. */
    static void find(Context c) { play(c, Note.bell(c), false, 30000, FIND); }

    /** "Are you OK?" after what may have been a crash. That has to be heard, whatever they have asked for. */
    static void ask(Context c) { play(c, Note.bell(c), false, 80000, CRASH); }

    /** Is an SOS sounding, or waiting for a moment when it may? */
    static synchronized boolean busy() { return what == SOS && !once; }

    private static synchronized void play(Context c, Uri uri, boolean single, long ms, int kind) {
        long end = SystemClock.elapsedRealtime() + ms;
        if (what > kind && kind == SOS && !single) waits = end;
        if (what > kind || (single && what != 0)) return;
        if (what == SOS && kind == SOS && !once) { until = Math.max(until, end); return; }   // it is sounding already
        waits = kind == CRASH && what == SOS && !once ? until : 0;               // it goes on after the question
        if (what != 0) { what = 0; silence(); }
        app = c.getApplicationContext();
        what = kind;
        retry = 0;
        sound = uri;
        once = single;
        until = end;
        if (once && (unwanted(app) || talking(app))) { if (!unwanted(app)) Note.shake(app, Note.MORSE); what = 0; return; }
        if (!once && Beacon.self == null) Alarm.start(app);                      // also while it has to be quiet: somebody has to notice when that is over
        look();
    }

    private static final Runnable again = new Runnable() { @Override public void run() { look(); } };

    private static synchronized void look() {
        hand.removeCallbacks(again);
        if (what == 0) return;
        if (SystemClock.elapsedRealtime() >= until) { stop(app); return; }
        boolean talking = talking(app);
        if ((what != CRASH && unwanted(app)) || talking) {
            silence();
            if (talking) Note.shake(app, new long[] { 0, 600, 200 });
        } else {
            louder(app);
            if (player == null) { if (SystemClock.elapsedRealtime() >= retry) start(); } else if (!ears && worn(app)) protect(player);      // somebody has just put something in their ears
        }
        hand.postDelayed(again, 1000);
    }

    private static void start() {
        try {
            audio(app).requestAudioFocus(focus, AudioManager.STREAM_ALARM, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT);     // music and films wait
        } catch (RuntimeException e) { /* then both can be heard */ }
        try {
            final MediaPlayer p = new MediaPlayer();
            player = p;
            p.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            p.setWakeMode(app, PowerManager.PARTIAL_WAKE_LOCK);
            p.setDataSource(app, sound);
            p.setLooping(!once);
            ears = false;
            if (worn(app)) protect(p);
            p.setOnCompletionListener(new MediaPlayer.OnCompletionListener() { @Override public void onCompletion(MediaPlayer x) { over(x); } });
            p.prepare();
            p.start();
        } catch (Exception e) {
            silence();
            retry = SystemClock.elapsedRealtime() + 8000;
            Note.sound(app, sound);
        }
        if (what == SOS && !once) Note.sounds(app);
    }

    private static final AudioManager.OnAudioFocusChangeListener focus = new AudioManager.OnAudioFocusChangeListener() { @Override public void onAudioFocusChange(int now) { } };

    /** Is there something in somebody's ears? */
    private static boolean worn(Context c) {
        try {
            for (AudioDeviceInfo d : audio(c).getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
                int t = d.getType();                                             // on a cable, Bluetooth, USB, a hearing aid
                if (t == 3 || t == 4 || t == 7 || t == 8 || t == 22 || t == 23 || t == 26) return true;
            }
        } catch (RuntimeException e) { /* nobody knows */ }
        return false;
    }

    /** As loud as this is, it could do harm in an ear: so it comes out of the phone's own speaker, or more softly on phones that can't choose. */
    private static void protect(MediaPlayer p) {
        ears = true;
        try { if (!aloud(p)) p.setVolume(0.3f, 0.3f); } catch (RuntimeException e) { /* it has just ended */ }
    }

    private static boolean aloud(MediaPlayer p) {
        if (Build.VERSION.SDK_INT < 28) return false;
        try {
            for (AudioDeviceInfo d : audio(app).getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
                if (d.getType() == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) return (Boolean) MediaPlayer.class.getMethod("setPreferredDevice", AudioDeviceInfo.class).invoke(p, d);
            }
        } catch (Exception e) { /* it can't */ }
        return false;
    }

    private static synchronized void over(MediaPlayer p) { if (player == p) stop(app); }

    /** No sound just now. */
    private static void silence() {
        MediaPlayer p = player;
        player = null;
        if (p == null) return;
        try { p.release(); } catch (RuntimeException e) { /* it is gone already */ }
        try { audio(app).abandonAudioFocus(focus); } catch (RuntimeException e) { /* there was none */ }
        back(app);
    }

    static synchronized void stop(Context c) {
        hand.removeCallbacks(again);
        boolean asked = what == CRASH;
        what = 0;
        silence();
        Alarm.stop(c);
        long end = waits;
        waits = 0;
        if (asked && end > SystemClock.elapsedRealtime()) ring(c, false, end - SystemClock.elapsedRealtime());      // somebody else in the same car, perhaps
    }

    /** Whoever was looking for this phone has found it. An SOS that sounds just now is something else. */
    static synchronized void found(Context c) { if (what == FIND) stop(c); }

    /** The SOS is over, or the phone is found. The question after a crash goes on until it is answered. */
    static synchronized void hush(Context c) { waits = 0; if (what != CRASH) stop(c); }

    private static void louder(Context c) {
        try {
            AudioManager a = audio(c);
            int was = a.getStreamVolume(AudioManager.STREAM_ALARM), most = a.getStreamMaxVolume(AudioManager.STREAM_ALARM);
            if (was >= most) return;
            if (Store.box(c).getLong("volume", -1) < 0) Store.box(c).edit().putLong("volume", was).commit();   // written down, in case the phone stops us in the middle
            a.setStreamVolume(AudioManager.STREAM_ALARM, most, 0);
        } catch (RuntimeException e) { /* a phone that doesn't allow it: as loud as it is */ }
    }

    /** The volume as it was before. Also asked for after a restart: we may have been stopped in the middle. */
    static synchronized void back(Context c) {
        if (player != null) return;
        long was = Store.box(c).getLong("volume", -1);
        if (was < 0) return;
        Store.box(c).edit().putLong("volume", -1).commit();
        try { audio(c).setStreamVolume(AudioManager.STREAM_ALARM, (int) was, 0); } catch (RuntimeException e) { /* it stays loud */ }
    }
}
