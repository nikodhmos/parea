package android.hardware;
import java.util.*;

public class SensorManager { public Sensor getDefaultSensor(int t) { return new Sensor(); } public boolean requestTriggerSensor(TriggerEventListener l, Sensor s) { android.os.Rig.motion = l; return true; } public boolean cancelTriggerSensor(TriggerEventListener l, Sensor s) { android.os.Rig.motion = null; return true; } }
