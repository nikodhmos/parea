package android.hardware;

public final class Sensor {
    public static final int TYPE_ACCELEROMETER = 1, TYPE_MAGNETIC_FIELD = 2, TYPE_SIGNIFICANT_MOTION = 17;
    public final int type;
    Sensor(int t) { type = t; }
    public int getType() { return type; }
}
