package android.media;

/** The volume of the alarm clock, from 0 to 15. */
public class AudioManager {
    public static final int STREAM_ALARM = 4;
    public static volatile int alarm = 6;
    public int getStreamVolume(int s) { return alarm; }
    public int getStreamMaxVolume(int s) { return 15; }
    public void setStreamVolume(int s, int v, int flags) { alarm = v; }
}
