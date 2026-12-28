package android.hardware;

import android.os.Rig;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

public class SensorManager {
    public static final int SENSOR_DELAY_NORMAL = 3, SENSOR_DELAY_UI = 2;
    private static final Map<Object, SensorEventListener> on = new ConcurrentHashMap<>();

    public Sensor getDefaultSensor(int t) { return t == Sensor.TYPE_MAGNETIC_FIELD && Rig.noCompass ? null : new Sensor(t); }
    public boolean requestTriggerSensor(TriggerEventListener l, Sensor s) { Rig.motion = l; return true; }
    public boolean cancelTriggerSensor(TriggerEventListener l, Sensor s) { Rig.motion = null; return true; }

    /** Says which way is down, or where north is, again and again until somebody has heard enough. No two times are quite alike, and what a compass says first means nothing. */
    public boolean registerListener(final SensorEventListener l, final Sensor s, int rate, final android.os.Handler h) {
        final Object turn = new Object();
        final boolean north = s.type == Sensor.TYPE_MAGNETIC_FIELD;
        if (north) Rig.say("NORTH");
        on.put(turn, l);
        h.postDelayed(new Runnable() {
            int n = 0;
            @Override public void run() {
                if (!on.containsKey(turn)) return;
                float[] v = north ? Rig.north : Rig.pose;
                if (v != null) {
                    v = v.clone();
                    // A cable or a charging pad pulls at the compass, now this way and now that.
                    for (int i = 0; i < 3; i++) v[i] = north && n == 0 ? 0 : v[i] + (float) ((north ? 0.9 : 0.05) * Math.sin(Rig.now() / 1000.0 + n * 2.1 + i)) + (north && Rig.plugged ? (float) (30 * Math.sin(Rig.now() / 7e5 + i)) : 0);
                    n++;
                    l.onSensorChanged(new SensorEvent(s, v));
                }
                h.postDelayed(this, 60);
            }
        }, 60);
        return true;
    }
    public void unregisterListener(SensorEventListener l) { on.values().removeIf((x) -> x == l); }
}
