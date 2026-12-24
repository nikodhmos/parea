package gr.parea.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.hardware.Sensor;
import android.hardware.SensorManager;
import android.hardware.TriggerEvent;
import android.hardware.TriggerEventListener;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkRequest;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.PowerManager;
import android.os.SystemClock;
import java.util.ArrayDeque;
import java.util.HashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Runs with the phone locked. Sends the position to the group and listens for
 * alerts. GPS is on only while the phone is actually moving; at rest a motion
 * sensor, which costs almost nothing, waits for the next step.
 */
public final class Beacon extends Service implements LocationListener {
    static volatile Beacon self;

    private static final long MINUTE = 60000L, TICK = 12 * MINUTE;

    private HandlerThread thread;
    private Handler hand;                                  // everything below happens on this one thread
    private ExecutorService net;                           // except sending, which waits in line here
    private LocationManager places;
    private SensorManager sensors;
    private Sensor stirSensor;
    private PowerManager.WakeLock moving, brief;
    private ConnectivityManager.NetworkCallback online;
    private final Motion motion = new Motion();
    private final Map<String, Ear> ears = new HashMap<String, Ear>();
    private final Map<String, ArrayDeque<String>> unsent = new HashMap<String, ArrayDeque<String>>();
    private boolean held, shownHeld;
    private float speed = -1, course = -1;

    static void start(Context c) {
        Intent i = new Intent(c, Beacon.class);
        try {
            if (Build.VERSION.SDK_INT >= 26) Context.class.getMethod("startForegroundService", Intent.class).invoke(c, i);
            else c.startService(i);
        } catch (Exception e) { /* Android says not now; opening the app or the next boot tries again */ }
    }

    @Override public void onCreate() {
        super.onCreate();
        Note.channels(this);
        held = shownHeld = Store.held(this);
        try {
            startForeground(1, Note.ongoing(this, held));
        } catch (RuntimeException e) {
            stopSelf();
            return;
        }
        places = (LocationManager) getSystemService(LOCATION_SERVICE);
        sensors = (SensorManager) getSystemService(SENSOR_SERVICE);
        stirSensor = sensors == null ? null : sensors.getDefaultSensor(Sensor.TYPE_SIGNIFICANT_MOTION);
        PowerManager power = (PowerManager) getSystemService(POWER_SERVICE);
        moving = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "parea:moving");
        brief = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "parea:send");
        moving.setReferenceCounted(false);
        brief.setReferenceCounted(false);
        net = Executors.newSingleThreadExecutor();
        thread = new HandlerThread("beacon");
        thread.start();
        hand = new Handler(thread.getLooper());
        online = new ConnectivityManager.NetworkCallback() {
            @Override public void onAvailable(Network n) { on(new Runnable() { @Override public void run() { hurry(); } }); }
        };
        try {
            ((ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE)).registerNetworkCallback(
                    new NetworkRequest.Builder().addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET).build(), online);
        } catch (RuntimeException e) { online = null; }
        self = this;
        alarm();
        hand.postDelayed(minute, MINUTE);
        listen();
    }

    @Override public int onStartCommand(Intent i, int flags, int id) {
        if (hand == null) return START_NOT_STICKY;
        sync();
        return START_STICKY;
    }

    @Override public IBinder onBind(Intent i) { return null; }

    @Override public void onDestroy() {
        self = null;
        if (hand != null) {
            hand.removeCallbacksAndMessages(null);
            try { places.removeUpdates(this); } catch (RuntimeException e) { /* was not listening */ }
            if (stirSensor != null) sensors.cancelTriggerSensor(stirred, stirSensor);
            if (online != null) ((ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE)).unregisterNetworkCallback(online);
            ((AlarmManager) getSystemService(ALARM_SERVICE)).cancel(tickIntent());
            final Ear[] all;
            synchronized (ears) { all = ears.values().toArray(new Ear[0]); ears.clear(); }
            new Thread() { @Override public void run() { for (Ear e : all) e.hangUp(); } }.start();
            net.shutdownNow();
            thread.quit();
            if (moving.isHeld()) moving.release();
            if (brief.isHeld()) brief.release();
        }
        super.onDestroy();
    }

    private void on(Runnable r) { Handler h = hand; if (h != null) h.post(r); }

    // ───────── settings changed: links added or removed, paused or not ─────────

    void sync() { on(new Runnable() { @Override public void run() { apply(); } }); }

    private void apply() {
        List<String> links = Store.links(this);
        if (links.isEmpty()) { stopSelf(); return; }
        synchronized (ears) {
            for (Iterator<Ear> i = ears.values().iterator(); i.hasNext(); ) {
                Ear e = i.next();
                if (!links.contains(e.link)) { e.hangUp(); i.remove(); }
            }
            for (String l : links) if (!ears.containsKey(l)) { Ear e = new Ear(l); ears.put(l, e); e.start(); }
        }
        boolean now = Store.held(this);
        if (held && !now) motion.stir(System.currentTimeMillis());
        held = now;
        if (held != shownHeld) { shownHeld = held; Note.manager(this).notify(1, Note.ongoing(this, held)); }
        listen();
    }

    // ───────── where am I ─────────

    private final TriggerEventListener stirred = new TriggerEventListener() {
        @Override public void onTrigger(TriggerEvent e) { on(new Runnable() { @Override public void run() { wake(); } }); }
    };

    private void wake() {
        motion.stir(System.currentTimeMillis());
        listen();
    }

    /** Ask Android for positions: often while moving, rarely at rest, never while paused. */
    private void listen() {
        try { places.removeUpdates(this); } catch (RuntimeException e) { /* was not listening */ }
        if (stirSensor != null) sensors.cancelTriggerSensor(stirred, stirSensor);
        if (held || !Store.location(this)) {
            if (moving.isHeld()) moving.release();
            return;
        }
        List<String> have = places.getAllProviders();
        String soft = have.contains("fused") ? "fused" : "network";
        if (motion.moving) {
            moving.acquire(10 * MINUTE);
            ask(have, "gps", 10000);
            ask(have, soft, 20000);
        } else {
            ask(have, soft, stirSensor == null ? 3 * MINUTE : 10 * MINUTE);
            ask(have, "passive", 20000);
            if (stirSensor != null) sensors.requestTriggerSensor(stirred, stirSensor);
            if (moving.isHeld()) moving.release();
        }
    }

    private void ask(List<String> have, String provider, long every) {
        if (!have.contains(provider)) return;
        try { places.requestLocationUpdates(provider, every, 0, this, thread.getLooper()); } catch (RuntimeException e) { /* only rough location allowed */ }
    }

    @Override public void onLocationChanged(Location l) {
        long now = System.currentTimeMillis();
        if (l == null || held || now - l.getTime() > 2 * MINUTE) return;
        boolean was = motion.moving;
        boolean worth = motion.feed(l.getLatitude(), l.getLongitude(), l.hasAccuracy() ? l.getAccuracy() : 100, now);
        speed = l.hasSpeed() ? l.getSpeed() : -1;
        course = l.hasBearing() ? l.getBearing() : -1;
        if (was != motion.moving) listen();
        if (worth) report(now);
    }

    @Override public void onProviderEnabled(String p) { }
    @Override public void onProviderDisabled(String p) { }
    @Override public void onStatusChanged(String p, int status, Bundle extras) { }

    // ───────── telling the group ─────────

    private void report(long now) {
        final String json;
        try {
            JSONObject o = new JSONObject();
            o.put("_type", "location").put("tid", "pa").put("tst", now / 1000);
            o.put("lat", motion.lat).put("lon", motion.lon).put("acc", Math.round(motion.acc));
            if (motion.moving && speed >= 0) o.put("vel", Math.round(speed * 3.6f));
            if (motion.moving && course >= 0) o.put("cog", Math.round(course) % 360);
            Intent b = registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
            if (b != null) {
                int level = b.getIntExtra(BatteryManager.EXTRA_LEVEL, -1), scale = b.getIntExtra(BatteryManager.EXTRA_SCALE, 100);
                if (level >= 0 && scale > 0) o.put("batt", level * 100 / scale);
                o.put("bs", b.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) != 0 ? 2 : 1);
            }
            json = o.toString();
        } catch (JSONException e) { return; }
        motion.sent(now);
        brief.acquire(MINUTE);
        try {
            net.execute(new Runnable() { @Override public void run() { deliver(json); } });
        } catch (RuntimeException e) { /* shutting down */ }
    }

    /** Oldest first; what can't be sent now goes out with the next position. */
    private void deliver(String json) {
        for (String link : Store.links(this)) {
            ArrayDeque<String> wait = unsent.get(link);
            if (wait == null) unsent.put(link, wait = new ArrayDeque<String>());
            wait.add(json);
            while (wait.size() > 300) wait.poll();
            while (!wait.isEmpty()) {
                int code = Wire.post(link, wait.peek());
                if (code == 404) { Store.drop(this, link); unsent.remove(link); sync(); break; }
                if (code < 0 || code == 403 || code == 429 || code >= 500) break;
                wait.poll();
            }
        }
        if (brief.isHeld()) brief.release();
    }

    // ───────── hearing from the group ─────────

    private final class Ear extends Thread implements Wire.Ear {
        final String link;
        private volatile boolean stop;
        private volatile Wire.Line line = new Wire.Line();

        Ear(String link) { super("ear"); this.link = link; setDaemon(true); }

        @Override public void run() {
            long nap = 3000;
            while (!stop) {
                long began = SystemClock.elapsedRealtime();
                Wire.Line l = new Wire.Line();
                line = l;
                try {
                    l.open(link, this);
                } catch (Wire.Gone g) {
                    if (!stop) { Store.drop(Beacon.this, link); sync(); }
                    return;
                } catch (Exception e) { /* lost it; try again below */ }
                l.close();
                if (SystemClock.elapsedRealtime() - began > MINUTE) nap = 3000;
                synchronized (this) { if (!stop) try { wait(nap); } catch (InterruptedException e) { return; } }
                nap = Math.min(nap * 2, 10 * MINUTE);
            }
        }

        @Override public void heard(String text) {
            brief.acquire(20000);
            // A friend is asking: look around for a few minutes, even at rest.
            if ("nudge".equals(Note.alert(Beacon.this, text))) on(new Runnable() { @Override public void run() { if (!held) wake(); } });
        }

        void hurry() { synchronized (this) { notifyAll(); } }
        void hangUp() { stop = true; line.close(); hurry(); }
        void poke() { if (line.isOpen()) line.poke(); else hurry(); }
    }

    private void hurry() { synchronized (ears) { for (Ear e : ears.values()) if (!e.line.isOpen()) e.hurry(); } }

    // ───────── keeping time ─────────

    private final Runnable minute = new Runnable() {
        @Override public void run() {
            if (motion.rest(System.currentTimeMillis())) listen();
            else if (motion.moving && !held && moving != null) moving.acquire(10 * MINUTE);
            if (held && !Store.held(Beacon.this)) apply();
            hand.postDelayed(this, MINUTE);
        }
    };

    /** Called every 12 minutes, even in deep sleep. */
    void tick() {
        if (brief != null) brief.acquire(30000);
        on(new Runnable() {
            @Override public void run() {
                long now = System.currentTimeMillis();
                if (held != Store.held(Beacon.this)) apply();
                if (motion.rest(now)) listen();
                // Nothing moved since the last position, so it still stands.
                if (!held && motion.has && !motion.moving && stirSensor != null && motion.silence(now) > 10 * MINUTE) report(now);
                synchronized (ears) { for (Ear e : ears.values()) e.poke(); }
                alarm();
            }
        });
    }

    private PendingIntent tickIntent() {
        return PendingIntent.getBroadcast(this, 3, new Intent(this, Boot.class).setAction("gr.parea.app.TICK"),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private void alarm() {
        ((AlarmManager) getSystemService(ALARM_SERVICE)).setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP,
                SystemClock.elapsedRealtime() + TICK, tickIntent());
    }
}
