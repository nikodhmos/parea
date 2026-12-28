package android.media;

public class AudioDeviceInfo {
    public static final int TYPE_BUILTIN_SPEAKER = 2;
    private final int type;
    AudioDeviceInfo(int type) { this.type = type; }
    public int getType() { return type; }
}
