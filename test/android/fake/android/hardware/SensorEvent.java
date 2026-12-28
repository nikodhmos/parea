package android.hardware;

public class SensorEvent {
    public final float[] values;
    public final Sensor sensor;
    SensorEvent(Sensor s, float[] v) { sensor = s; values = v; }
}
