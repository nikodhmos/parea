package android.hardware;

import android.os.Rig;

public class SensorManager {
    public static final int SENSOR_DELAY_NORMAL = 3;
    public Sensor getDefaultSensor(int t) { return new Sensor(t); }
    public boolean requestTriggerSensor(TriggerEventListener l, Sensor s) { Rig.motion = l; return true; }
    public boolean cancelTriggerSensor(TriggerEventListener l, Sensor s) { Rig.motion = null; return true; }
    /** Says at once which way is down, and then again and again until somebody has heard enough. */
    public boolean registerListener(final SensorEventListener l, Sensor s, int rate, android.os.Handler h) {
        Rig.scales = l;
        if (Rig.pose != null) h.post(() -> { if (Rig.scales == l) l.onSensorChanged(new SensorEvent(Rig.pose)); });
        return true;
    }
    public void unregisterListener(SensorEventListener l) { if (Rig.scales == l) Rig.scales = null; }
}
