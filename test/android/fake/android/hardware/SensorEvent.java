package android.hardware;

public class SensorEvent { public final float[] values; SensorEvent(float[] v) { values = v.clone(); } }
