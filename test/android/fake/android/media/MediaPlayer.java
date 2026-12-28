package android.media;

public class MediaPlayer {
    public interface OnCompletionListener { void onCompletion(MediaPlayer p); }
    private String what; private boolean loop, gone; private OnCompletionListener done; private float loud = 1; private AudioDeviceInfo out;
    public void setAudioAttributes(AudioAttributes a) { }
    public void setWakeMode(android.content.Context c, int m) { }
    public void setDataSource(android.content.Context c, android.net.Uri u) { what = "" + u; android.os.Rig.say("SOUND " + what.replaceAll("^.*/", "")); }
    public void setLooping(boolean on) { loop = on; }
    private boolean on;
    public void setVolume(float l, float r) { loud = l; if (on) android.os.Rig.say("OUT soft"); }
    public boolean setPreferredDevice(AudioDeviceInfo d) { out = d; if (on) android.os.Rig.say("OUT " + d.getType()); return true; }
    public void setOnCompletionListener(OnCompletionListener l) { done = l; }
    public void prepare() { }
    public void start() {
        on = true;
        android.os.Rig.say("SIREN " + (loop ? "loop" : "once") + " volume=" + AudioManager.alarm + (out != null ? " out=" + out.getType() : "") + (loud < 1 ? " soft" : ""));
        android.os.Rig.say("HEARD " + (loop ? "loop" : "once") + " from=" + android.os.Rig.now());
        if (!loop) new android.os.Handler().postDelayed(() -> { if (!gone) done.onCompletion(this); }, 4000);
    }
    public void release() { gone = true; android.os.Rig.say("SIREN off"); android.os.Rig.say("HEARD to=" + android.os.Rig.now()); }
}
