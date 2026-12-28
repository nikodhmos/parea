package android.media;

import android.os.Rig;

/** The volume of the alarm clock, from 0 to 15; what the phone is doing with sound just now; and where it can come out. */
public class AudioManager {
    public static final int STREAM_ALARM = 4, MODE_NORMAL = 0, MODE_RINGTONE = 1, MODE_IN_CALL = 2, MODE_IN_COMMUNICATION = 3, GET_DEVICES_OUTPUTS = 2, AUDIOFOCUS_GAIN_TRANSIENT = 2;
    public interface OnAudioFocusChangeListener { void onAudioFocusChange(int now); }
    public static volatile int alarm = 6;
    public int getStreamVolume(int s) { return alarm; }
    public int getStreamMaxVolume(int s) { return 15; }
    public void setStreamVolume(int s, int v, int flags) { alarm = v; }
    public int getMode() { return Math.abs(Rig.talk); }
    public boolean isSpeakerphoneOn() { return Rig.talk < 0; }
    public AudioDeviceInfo[] getDevices(int flags) { return Rig.outputs.stream().map(AudioDeviceInfo::new).toArray(AudioDeviceInfo[]::new); }
    public int requestAudioFocus(OnAudioFocusChangeListener l, int stream, int how) { if (Rig.music) Rig.say("MUSIC waits"); return 1; }
    public int abandonAudioFocus(OnAudioFocusChangeListener l) { if (Rig.music) Rig.say("MUSIC again"); return 1; }
}
