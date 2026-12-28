package gr.parea.app;

import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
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
import java.io.File;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Runs with the phone locked. Sends the position to the groups and listens for
 * alerts. GPS is on only while the phone is actually moving; at rest a motion
 * sensor, which costs almost nothing, waits for the next step. While a friend
 * has the map open it reports every second or two.
 */
public final class Beacon extends Service implements LocationListener {
    static volatile Beacon self;

    private static final long MINUTE = 60000L, HOUR = 60 * MINUTE;

    private HandlerThread thread;
    private Handler hand;                                  // everything below happens on this one thread
    private ExecutorService net, talk;                     // except sending, which waits in line here
    private Unsent unsent;                                 // used on the net thread only
    private LocationManager places;
    private SensorManager sensors;
    private Sensor stirSensor, weight, compass;            // one that wakes the phone up when it is carried along, one that knows which way is down, and one for north
    private Awake look, post, wire, news, touch;           // what the phone has to stay awake for
    private int posts;                                     // jobs that wait or run on the net thread
    private ConnectivityManager.NetworkCallback online;
    private BroadcastReceiver events;                      // plugged in, unplugged, picked up
    static volatile boolean plugged;
    private long beatAt = -HOUR;
    private final Motion motion = new Motion();
    private final Drive drive = new Drive();               // used on the beacon thread only
    private final float[] down = new float[3];             // which way that is on the road, without the bumps
    private float[] downThen;
    private long downAt, turnedAt = -MINUTE;
    private boolean shaken;                                // the sensor that feels the road is on
    private final Map<String, Ear> ears = new HashMap<String, Ear>();
    private volatile List<Link> links = new ArrayList<Link>();
    private boolean held, rough, asked;
    private volatile boolean deaf;                         // Android shows none of our notices, so no SOS can ring here
    private String tuned = "", shown = "", kept;
    private float[] pose, lies;                            // how the phone lay when it last knew where it was, and how it lies now: which way is down, and north
    private final float[][] felt = new float[6][5];        // what the two sensors say just now
    private int downs, norths, mute;                       // how often each of them has answered; and how many times the compass hasn't
    private Network wifi, port;                            // the wifi it is connected to, and the one it was connected to then
    private boolean feeling;
    private final List<Runnable> onFelt = new ArrayList<Runnable>();
    private long feltAt = -MINUTE, glanceAt = -HOUR, glanceUntil;
    private volatile String told;                          // the trouble with the position that friends already know about
    static volatile String trouble;                        // "off", "signal", "saver", "mock", or null: why this phone can't say where it is
    private long liveUntil, gpsAt, saidAt;
    private static volatile long fakeAt = -1;              // when another app last made this phone's position up
    private double saidLat, saidLon;
    private float speed = -1, course = -1;

    /** Only with permission for location: without it Android would punish the attempt with a crash. */
    static boolean start(Context c) {
        if (!Store.location(c)) return false;
        Intent i = new Intent(c, Beacon.class);
        try {
            if (Build.VERSION.SDK_INT >= 26) Context.class.getMethod("startForegroundService", Intent.class).invoke(c, i);
            else c.startService(i);
            return true;
        } catch (Exception e) { return false; }                                  // Android says not now; the next alarm tries again, or opening the app
    }

    /** The app is on the screen: whatever has been stopped goes on, and its owner sees no other position than friends do. */
    static void seen(Context c) {
        if (Store.links(c).isEmpty()) return;
        final Beacon b = self;
        if (b == null) { start(c); return; }
        b.on(new Runnable() { @Override public void run() { b.poke(); b.watch(75000); } });
    }

    @Override public void onCreate() {
        super.onCreate();
        Note.channels(this);
        links = Store.links(this);
        shown = mood();
        try {
            startForeground(1, Note.ongoing(this, shown));
        } catch (RuntimeException e) {
            Boot.arm(this);
            Note.stopped(this);
            stopSelf();
            return;
        }
        places = (LocationManager) getSystemService(LOCATION_SERVICE);
        sensors = (SensorManager) getSystemService(SENSOR_SERVICE);
        stirSensor = sensors == null ? null : sensors.getDefaultSensor(Sensor.TYPE_SIGNIFICANT_MOTION);
        weight = sensors == null ? null : sensors.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
        compass = sensors == null ? null : sensors.getDefaultSensor(Sensor.TYPE_MAGNETIC_FIELD);
        PowerManager power = (PowerManager) getSystemService(POWER_SERVICE);
        look = new Awake(power, "look");
        post = new Awake(power, "send");
        wire = new Awake(power, "line");
        news = new Awake(power, "news");
        touch = new Awake(power, "touch");
        unsent = new Unsent(new File(getFilesDir(), "unsent.txt"));
        net = Executors.newSingleThreadExecutor();
        // Live positions are worth nothing a moment later: if the line is slow, the oldest are dropped.
        talk = new ThreadPoolExecutor(1, 1, 0, TimeUnit.SECONDS, new ArrayBlockingQueue<Runnable>(3), new ThreadPoolExecutor.DiscardOldestPolicy());
        thread = new HandlerThread("beacon");
        thread.start();
        hand = new Handler(thread.getLooper());
        online = new ConnectivityManager.NetworkCallback() {
            @Override public void onAvailable(final Network n) { on(new Runnable() { @Override public void run() { if (isWifi(n)) wifi = n; poke(); flush(); Call.end(Beacon.this); } }); }
            @Override public void onLost(final Network n) { on(new Runnable() { @Override public void run() { if (n != null && n.equals(wifi)) wifi = null; moored(); check(true); } }); }   // out of the reach of this wifi: gone, perhaps
        };
        try {
            ((ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE)).registerNetworkCallback(
                    new NetworkRequest.Builder().addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET).build(), online);
        } catch (RuntimeException e) { online = null; }
        events = new BroadcastReceiver() {
            @Override public void onReceive(Context c, Intent i) {
                final String what = String.valueOf(i.getAction());
                if (!what.equals(Intent.ACTION_SCREEN_ON)) plugged = what.equals(Intent.ACTION_POWER_CONNECTED);
                Boot.pulse(Beacon.this);
                on(new Runnable() { @Override public void run() { check(false); beat(); } });
            }
        };
        IntentFilter which = new IntentFilter(Intent.ACTION_POWER_CONNECTED);
        which.addAction(Intent.ACTION_POWER_DISCONNECTED);
        which.addAction(Intent.ACTION_SCREEN_ON);
        registerReceiver(events, which);
        Intent battery = registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
        plugged = battery != null && battery.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) != 0;
        self = this;
        motion.feels = stirSensor != null;
        Store.woke(this, up());
        kept = Store.base(this);
        if (kept != null) motion.recall(kept, up());
        motion.stir(up());
        motion.doubt(up());
        deaf = !Note.rings(this);
        Note.running(this);
        Siren.back(this);                                                        // stopped in the middle of an alarm
        Boot.arm(this);
        Boot.pulse(this);
        hand.postDelayed(minute, MINUTE);
        Call.resume(this);
        if (Call.active()) calling(true);
    }

    @Override public int onStartCommand(Intent i, int flags, int id) {
        if (hand == null) return START_NOT_STICKY;
        sync();
        return START_STICKY;
    }

    @Override public IBinder onBind(Intent i) { return null; }

    @Override public void onDestroy() {
        self = null;
        trouble = null;
        if (hand != null) {
            hand.removeCallbacksAndMessages(null);
            try { places.removeUpdates(this); } catch (RuntimeException e) { /* was not listening */ }
            if (stirSensor != null) sensors.cancelTriggerSensor(stirred, stirSensor);
            if (weight != null) { sensors.unregisterListener(scales); sensors.unregisterListener(road); }
            unregisterReceiver(events);
            plugged = false;
            Boot.pulse(this);
            if (online != null) ((ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE)).unregisterNetworkCallback(online);
            Boot.arm(this);                                                      // if it was not us who ended this, it begins again
            final Ear[] all;
            synchronized (ears) { all = ears.values().toArray(new Ear[0]); ears.clear(); }
            new Thread() { @Override public void run() { for (Ear e : all) e.hangUp(); } }.start();
            net.shutdown();
            talk.shutdownNow();
            thread.quit();
            for (Awake a : new Awake[] { look, post, wire, news, touch }) a.done();
        }
        super.onDestroy();
    }

    /** Swiped away from the list of open apps. Some phones stop everything then, so it looks right away if it is still there. */
    @Override public void onTaskRemoved(Intent i) { Boot.arm(this, 5000); }

    /**
     * Keeps the processor running for one purpose. Asleep, a phone counts no
     * seconds and finishes nothing: "again in three seconds" can then take
     * hours, and nobody can reach it in the meantime.
     */
    private static final class Awake {
        private final PowerManager.WakeLock lock;
        private long until;
        Awake(PowerManager p, String what) { lock = p.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "parea:" + what); lock.setReferenceCounted(false); }
        /** From now on for this long, whatever was said before. */
        synchronized void set(long ms) { if (ms <= 0) { done(); return; } until = up() + ms; lock.acquire(ms); }
        /** Whoever needs it longest decides. */
        synchronized void least(long ms) { if (up() + ms > until || !lock.isHeld()) set(ms); }
        synchronized void done() { until = 0; if (lock.isHeld()) lock.release(); }
    }

    private void on(Runnable r) { Handler h = hand; if (h != null) h.post(r); }

    // ───────── settings changed: links added or removed, exact, rough or paused ─────────

    void sync() { on(new Runnable() { @Override public void run() { apply(); } }); }

    /** What one group may know right now. My own SOS shows it the exact spot. */
    private static String how(Link l, long now) { return Call.covers(l.url) ? "precise" : l.now(now); }

    /** Only a group that sees the exact spot may ask for more of it. */
    private boolean exact(String url) {
        for (Link l : links) if (l.url.equals(url)) return "precise".equals(how(l, System.currentTimeMillis()));
        return false;
    }

    /** Nothing is reported to that group: the line is only there so that an SOS can ring. */
    private static boolean silent(Link l) { return "paused".equals(l.how) && l.until == 0; }

    private void apply() {
        links = Store.links(this);
        if (links.isEmpty()) { Store.base(this, null); stopSelf(); return; }
        Set<String> urls = new HashSet<String>();
        for (Link l : links) urls.add(l.url);
        synchronized (ears) {
            for (Iterator<Ear> i = ears.values().iterator(); i.hasNext(); ) {
                Ear e = i.next();
                if (!urls.contains(e.link)) { e.hangUp(); i.remove(); }
            }
            for (Link l : links) {
                Ear e = ears.get(l.url);
                boolean off = silent(l);
                if (e == null) { ears.put(l.url, e = new Ear(l.url, off)); wire.least(MINUTE); e.start(); }
                else if (e.off != off) { e.off = off; e.poke(); }
            }
        }
        told = null;                                                             // a group that was paused may not know yet
        reweigh();
        listen();
        choices();
    }

    /** Paused, say, where there was no signal, and the page that would have passed it on is closed by now: then the server hears it from here. */
    private void choices() {
        for (final Link l : links) {
            if (Store.told(this, l)) continue;
            send(new Runnable() {
                @Override public void run() {
                    if (Store.told(Beacon.this, l)) return;
                    String age = String.valueOf(Math.max(0, System.currentTimeMillis() - l.wishAt) / 1000.0);
                    if (done(l.url, post(l.url, "{\"_type\":\"mode\",\"mode\":\"" + l.wish + "\",\"until\":" + l.wishUntil + ",\"back\":\"" + ("approx".equals(l.back) ? "approx" : "precise") + "\",\"age\":" + age + "}"))) Store.tell(Beacon.this, l);
                }
            });
        }
    }

    /** While paused nobody was looking, so the old position means nothing any more. */
    private void reweigh() {
        boolean was = held;
        weigh();
        if (!was || held) return;
        motion.doubt(up());
        motion.stir(up());
    }

    /** Is there anyone to report to, and does anyone get more than a rough area? */
    private void weigh() {
        long now = System.currentTimeMillis();
        boolean some = false, exact = false;
        for (Link l : links) {
            String how = how(l, now);
            exact |= "precise".equals(how);
            some |= "precise".equals(how) || "approx".equals(how);
        }
        held = !some;
        rough = some && !exact;
        String mood = mood();
        if (!mood.equals(shown)) Note.manager(this).notify(1, Note.ongoing(this, shown = mood));
    }

    /** For the notice that stays up: what do friends see? */
    private String mood() {
        long now = System.currentTimeMillis();
        String best = "paused";
        if (trouble != null && !held) return trouble;
        for (Link l : links) {
            String how = how(l, now);
            if ("precise".equals(how)) return Store.exact(this) ? how : "approx";
            if ("approx".equals(how) || ("hand".equals(how) && "paused".equals(best))) best = how;
        }
        return best;
    }

    // ───────── where am I ─────────

    private final TriggerEventListener stirred = new TriggerEventListener() {
        @Override public void onTrigger(TriggerEvent e) { on(new Runnable() { @Override public void run() { motion.touched = true; motion.doubt(up()); wake(); } }); }
    };

    /**
     * On some phones the motion sensor is slow, or misses things. So now and then,
     * whenever the phone is awake anyway, Parea looks which way is down and which
     * way is north: a phone that nobody has touched lies exactly as before. From
     * one table to another only north is different. That costs next to nothing.
     */
    private void feel(Runnable then) {
        if (weight == null) { motion.touched = true; if (then != null) then.run(); return; }
        if (then != null) onFelt.add(then);
        if (feeling) return;
        feeling = true;
        downs = norths = 0;
        touch.least(3000);
        hand.postDelayed(numb, 2000);
        sensors.registerListener(scales, weight, SensorManager.SENSOR_DELAY_UI, hand);
        if (compass != null) sensors.registerListener(scales, compass, SensorManager.SENSOR_DELAY_UI, hand);
    }

    private final SensorEventListener scales = new SensorEventListener() {
        @Override public void onSensorChanged(SensorEvent e) {
            boolean north = e.sensor.getType() == Sensor.TYPE_MAGNETIC_FIELD;
            int n = north ? norths : downs;
            if (!feeling || n >= 5) return;
            for (int i = 0; i < 3; i++) felt[north ? i + 3 : i][n] = e.values[i];
            if (north) norths++; else downs++;
            if (downs == 5 && (norths == 5 || compass == null)) enough();
        }
        @Override public void onAccuracyChanged(Sensor s, int accuracy) { }
    };

    /** One of the two doesn't answer. Without north it has to do; without down nobody knows. */
    private final Runnable numb = new Runnable() {
        @Override public void run() {
            if (!feeling) return;
            if (compass != null && norths == 0 && downs > 0 && ++mute >= 3) compass = null;   // there is none that works
            enough();
        }
    };

    /** The middle one of so many numbers: a single odd one makes no difference. NaN if there are none. */
    private static float middle(float[] all, int n) {
        if (n == 0) return Float.NaN;
        float[] row = java.util.Arrays.copyOf(all, n);
        java.util.Arrays.sort(row);
        return row[n / 2];
    }

    private void enough() {
        feeling = false;
        hand.removeCallbacks(numb);
        sensors.unregisterListener(scales);
        feltAt = up();
        lies = downs == 0 ? null : new float[6];
        for (int i = 0; lies != null && i < 6; i++) lies[i] = middle(felt[i], i < 3 ? downs : plugged ? 0 : norths);   // a charger pulls at the compass
        if (lies == null || pose == null || apart(lies, pose)) motion.touched = true;
        else if (Float.isNaN(pose[3])) pose = lies;
        List<Runnable> all = new ArrayList<Runnable>(onFelt);
        onFelt.clear();
        for (Runnable r : all) r.run();
    }

    /** By more than what a phone that nobody touches says from one time to the next. What isn't known makes no difference. */
    private static boolean apart(float[] a, float[] b) {
        float tilt = 0, turn = 0;
        for (int i = 0; i < 3; i++) { tilt += Math.abs(a[i] - b[i]); turn += (a[i + 3] - b[i + 3]) * (a[i + 3] - b[i + 3]); }
        return tilt > 0.6f || turn > 15 * 15;                                    // three or four degrees; a tenth of a turn
    }

    /** It is where Parea thinks it is, and lies like this. */
    private final Runnable known = new Runnable() {
        @Override public void run() {
            if (!motion.holds()) return;
            port = wifi;
            moored();
            if (lies == null) return;
            pose = lies;
            motion.touched = false;
        }
    };

    /** Still on the same wifi, without a break: then it can't have gone far. */
    private void moored() { motion.anchored = port != null && port.equals(wifi); }

    private boolean isWifi(Network n) {
        try {
            NetworkCapabilities c = n == null ? null : ((ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE)).getNetworkCapabilities(n);
            return c != null && c.hasTransport(NetworkCapabilities.TRANSPORT_WIFI);
        } catch (RuntimeException e) { return false; }
    }

    /** Has somebody taken it along without the motion sensor noticing? `now`: there is a reason to ask, otherwise every few minutes will do. */
    private void check(boolean now) {
        if (held || rough || !motion.firm() || (!now && up() - feltAt < 5 * MINUTE)) return;
        feel(new Runnable() { @Override public void run() { if (motion.touched) glance(); } });
    }

    /**
     * Somebody has touched it. Most of the time it is still in the same room, and
     * wifi can say so for next to nothing. If it says something else, or nothing,
     * satellites are asked.
     */
    private void glance() {
        long now = up();
        if (held || rough || !motion.firm() || now < glanceUntil || now - glanceAt < 4 * MINUTE) return;
        glanceAt = now;
        glanceUntil = now + 50000;
        listen();
        hand.postDelayed(nothing, 50000);
    }

    private final Runnable nothing = new Runnable() {
        @Override public void run() { if (glanceUntil == 0) return; glanceUntil = 0; if (motion.firm()) { motion.doubt(up()); wake(); } }
    };

    private void wake() {
        motion.stir(up());
        listen();
    }

    /** Time that only goes forwards. The phone's clock may be set back, and then an hour ago is still to come. */
    private static long up() { return SystemClock.elapsedRealtime(); }

    private boolean live() { return up() < liveUntil; }

    /** Ask Android for positions: every second while somebody watches, often while moving, rarely at rest, never while paused. */
    private void listen() {
        boolean live = live() && !rough, glance = up() < glanceUntil && !motion.moving, firm = stirSensor != null && motion.firm() && !glance && !(live && motion.touched);   // firm: nothing to ask, the motion sensor will say when it moves
        String want = held || !Store.location(this) ? "off" : (motion.moving ? "go" : firm ? "firm" : "rest") + (rough ? " rough" : (live && !firm) || glance ? " live" : "") + (drive.on && motion.moving ? " road" : "");
        look.set(want.equals("off") ? 0 : motion.moving ? 10 * MINUTE : live ? liveUntil - up() + 1000 : glance ? glanceUntil - up() + 1000 : 0);
        if (want.equals(tuned)) return;
        tuned = want;
        try { places.removeUpdates(this); } catch (RuntimeException e) { /* was not listening */ }
        if (stirSensor != null) sensors.cancelTriggerSensor(stirred, stirSensor);
        if (want.equals("off")) return;
        List<String> have = places.getAllProviders();
        String soft = have.contains("fused") ? "fused" : "network";
        if (rough) ask(have, "network", 3 * MINUTE);                             // a square kilometre needs no GPS
        else if (motion.moving) {
            ask(have, "gps", live || drive.on ? 1000 : 10000);
            ask(have, soft, live ? 3000 : 20000);
        } else {
            ask(have, soft, firm ? 10 * MINUTE : live || glance ? 15000 : stirSensor == null ? 3 * MINUTE : 10 * MINUTE);
            ask(have, "passive", 20000);
        }
        if (!motion.moving && stirSensor != null) sensors.requestTriggerSensor(stirred, stirSensor);
    }

    private void ask(List<String> have, String provider, long every) {
        if (!have.contains(provider)) return;
        try { places.requestLocationUpdates(provider, every, 0, this, thread.getLooper()); } catch (RuntimeException e) { /* only rough location allowed */ }
    }

    private static long age(Location l) { return SystemClock.elapsedRealtime() - l.getElapsedRealtimeNanos() / 1000000L; }

    @Override public void onLocationChanged(final Location l) {
        long now = up();
        if (l == null || held || age(l) > 2 * MINUTE) return;
        if (motion.firm() && !rough && !"gps".equals(l.getProvider()) && now - feltAt > 3000) {   // has it been touched? Then what wifi says weighs more
            feel(new Runnable() { @Override public void run() { onLocationChanged(l); } });
            return;
        }
        if (l.isFromMockProvider()) {                                            // that is not where it is. Friends hear so, and see the last real one with its time
            boolean news = !faked();
            fakeAt = now;
            if (news) { motion.doubt(now); check(); }
            return;
        }
        boolean sky = "gps".equals(l.getProvider());
        if (sky) { gpsAt = now; if (measures()) driven(l, now); }
        else if (motion.has && now - gpsAt < 8000) return;                       // cell towers and wifi only fill the gaps
        boolean was = motion.moving;
        motion.alert = Call.active();
        boolean worth = motion.feed(l.getLatitude(), l.getLongitude(), l.hasAccuracy() ? l.getAccuracy() : 100, sky, now);
        speed = l.hasSpeed() ? l.getSpeed() : -1;
        course = l.hasBearing() ? l.getBearing() : -1;
        boolean agrees = !motion.moving && motion.fresh && motion.holds();
        if (agrees && glanceUntil > 0) { glanceUntil = 0; hand.removeCallbacks(nothing); tuned = ""; listen(); }
        if (agrees && (was || motion.touched)) { feel(known); keep(); }
        if (was != motion.moving) { listen(); keep(); if (motion.hunch) hand.postDelayed(brief, Motion.SOON + 1000); }
        if (!motion.sure || !motion.fresh) return;
        long then = System.currentTimeMillis() - Math.max(0, age(l));                                   // when it was measured, not when we heard of it
        if (worth || asked || told != null) { asked = false; report(then); check(); }
        else if (live()) whisper(then);
    }

    // ───────── in a car ─────────

    /** Does anybody want to know how this phone is driven? */
    private boolean measures() {
        if (Store.crash(this)) return true;
        long now = System.currentTimeMillis();
        for (Link l : links) if (l.drive && "precise".equals(how(l, now))) return true;
        return false;
    }

    private void driven(Location l, long now) {
        boolean held = now - turnedAt < 4000 && inUse() && !Unlock.locked(this);
        if (drive.fix(l.hasSpeed() ? l.getSpeed() : -1, l.hasAccuracy() ? l.getAccuracy() : 100, held, now, System.currentTimeMillis() - Math.max(0, age(l)))) shake(true);
        arrived();
    }

    private void shake(boolean on) {
        if (on == shaken || weight == null) return;
        shaken = on;
        downThen = null;
        if (on) sensors.registerListener(road, weight, SensorManager.SENSOR_DELAY_GAME, hand); else sensors.unregisterListener(road);
        tuned = "";
        listen();
    }

    /** Fifty times a second: a hard hit, and whether somebody is holding the phone. One in a holder keeps its angle, one in a hand doesn't. */
    private final SensorEventListener road = new SensorEventListener() {
        @Override public void onSensorChanged(SensorEvent e) {
            long now = up();
            float x = e.values[0], y = e.values[1], z = e.values[2];
            drive.jolt((float) Math.sqrt(x * x + y * y + z * z), now);
            for (int i = 0; i < 3; i++) down[i] = downThen == null ? e.values[i] : down[i] + (e.values[i] - down[i]) * 0.05f;
            if (downThen == null || now - downAt > 1500) {
                if (downThen != null && angle(down, downThen) > 7) turnedAt = now;
                downThen = down.clone();
                downAt = now;
            }
            if (drive.crashed(now) && Store.crash(Beacon.this)) Call.crash(Beacon.this);
        }
        @Override public void onAccuracyChanged(Sensor s, int accuracy) { }
    };

    /** Between two directions, in degrees. */
    private static double angle(float[] a, float[] b) {
        double ab = 0, aa = 0, bb = 0;
        for (int i = 0; i < 3; i++) { ab += a[i] * b[i]; aa += a[i] * a[i]; bb += b[i] * b[i]; }
        return aa * bb == 0 ? 0 : Math.toDegrees(Math.acos(Math.max(-1, Math.min(1, ab / Math.sqrt(aa * bb)))));
    }

    /** Is the trip over? Then whoever is meant to see how it went gets the sums. */
    private void arrived() {
        final String sums = drive.over(up());
        if (sums == null) return;
        shake(false);
        if (sums.length() == 0) return;
        final List<String> to = new ArrayList<String>();
        for (Link l : links) if (l.drive && "precise".equals(how(l, System.currentTimeMillis()))) to.add(l.url);
        if (!to.isEmpty()) send(new Runnable() { @Override public void run() { for (String url : to) deliver(url, sums); } });
    }

    /** Nothing has touched it, and no satellite answers either: that was enough of a look. */
    private final Runnable brief = new Runnable() { @Override public void run() { if (motion.rest(up())) listen(); } };

    /** What it knows about this place, for after a restart. */
    private void keep() {
        String s = motion.moving ? kept : motion.keep();
        if (s == null ? kept == null : s.equals(kept)) return;
        Store.base(this, kept = s);
    }

    @Override public void onProviderEnabled(String p) { on(new Runnable() { @Override public void run() { tuned = ""; wake(); check(); } }); }
    @Override public void onProviderDisabled(String p) { on(new Runnable() { @Override public void run() { check(); } }); }
    @Override public void onStatusChanged(String p, int status, Bundle extras) { }

    /** Does another app make this phone's position up? */
    static boolean faked() { return fakeAt >= 0 && up() - fakeAt < 3 * MINUTE; }

    /** Is the location switched on in Android's own settings? */
    static boolean located(Context c) {
        LocationManager m = (LocationManager) c.getSystemService(LOCATION_SERVICE);
        try { return m.isProviderEnabled("gps") || m.isProviderEnabled("network"); } catch (RuntimeException e) { return true; }
    }

    /**
     * Without a position friends must not take the last one for a new one. They
     * hear what is wrong instead, and see the old position with its real time.
     */
    private void check() {
        long now = System.currentTimeMillis();
        boolean on = located(this);
        if (!on) motion.doubt(up());
        trouble = held ? null : !on ? "off" : faked() && !motion.sure ? "mock" : motion.lost(up()) > 2 * MINUTE ? Store.saver(this) ? "saver" : "signal" : null;
        String mood = mood();
        if (!mood.equals(shown)) Note.manager(this).notify(1, Note.ongoing(this, shown = mood));
        final String why = trouble;
        if (why == null || why.equals(told)) return;                             // a new position says by itself that all is well
        final List<String> to = new ArrayList<String>();
        for (Link l : links) { String how = how(l, now); if ("precise".equals(how) || "approx".equals(how)) to.add(l.url); }
        told = why;
        send(new Runnable() {
            @Override public void run() {
                for (String url : to) if (post(url, "{\"_type\":\"gps\",\"why\":\"" + why + "\"}") < 0) told = null;   // no connection: again in a minute
            }
        });
    }

    /** Somebody has the map open. The first time that also means a fresh look around, even at rest. */
    private void watch(long ms) {
        long now = SystemClock.elapsedRealtime();
        boolean fresh = now > liveUntil + 2 * MINUTE;
        liveUntil = Math.max(liveUntil, now + Math.min(ms, 30 * MINUTE));
        if (held || rough) return;
        if (fresh) motion.stir(now);
        listen();
        hand.removeCallbacks(settle);
        hand.postDelayed(settle, liveUntil - now + 500);
        hand.removeCallbacks(still);
        still.run();
    }

    /** As long as somebody is watching, a phone that stands still says so four times a minute: its motion sensor has felt nothing. */
    private final Runnable still = new Runnable() {
        @Override public void run() {
            if (!live() || held || rough) return;
            hand.postDelayed(this, 15000);
            if (motion.feels && motion.holds()) feel(new Runnable() { @Override public void run() { if (!motion.holds()) return; if (motion.touched) listen(); else whisper(System.currentTimeMillis()); } });
        }
    };

    private final Runnable settle = new Runnable() { @Override public void run() { listen(); } };

    /** Somebody pressed refresh: the next position goes out, moved or not. */
    private void fix() {
        if (held || rough) return;
        asked = true;
        tuned = "";
        wake();
        Location l = newest(this);
        if (l != null && age(l) < 5000) onLocationChanged(l);
        hand.removeCallbacks(here);
        hand.postDelayed(here, 8000);
    }

    /** Whoever pressed refresh is waiting. Indoors there may be no position to be had; but if nothing has moved the phone, it is still there. */
    private final Runnable here = new Runnable() {
        @Override public void run() {
            if (asked) feel(new Runnable() { @Override public void run() { if (asked && !held && !rough && motion.feels && motion.holds() && !motion.touched) { asked = false; report(System.currentTimeMillis()); } } });
        }
    };

    /** The last position Android knows of. */
    static Location newest(Context c) {
        LocationManager m = (LocationManager) c.getSystemService(LOCATION_SERVICE);
        Location best = null;
        for (String p : new String[] { "gps", "fused", "network", "passive" }) {
            try {
                Location l = m.getLastKnownLocation(p);
                if (l != null && !l.isFromMockProvider() && (best == null || l.getElapsedRealtimeNanos() > best.getElapsedRealtimeNanos())) best = l;
            } catch (RuntimeException e) { /* not allowed, or no such provider on this phone */ }
        }
        return best;
    }

    // ───────── telling the group ─────────

    /** `then` is when we were there. Over the open line the server needs the age, because it can't check this clock. */
    private String pack(long then, boolean rough) {
        try {
            JSONObject o = new JSONObject();
            double[] at = rough ? Motion.coarse(motion.lat, motion.lon) : new double[] { motion.lat, motion.lon };
            o.put("_type", "location").put("tid", "pa").put("tst", then / 1000.0).put("age", Math.max(0, System.currentTimeMillis() - then) / 1000.0);
            o.put("lat", at[0]).put("lon", at[1]).put("acc", rough ? 1000 : Math.round(motion.acc));
            long made = rough ? 0 : motion.held(up());
            if (made > 0) o.put("held", made);                                   // for so long wifi has been saying this, and no satellite otherwise
            if (!rough && motion.moving && speed >= 0) o.put("vel", Math.round(speed * 36) / 10.0);
            if (!rough && motion.moving && course >= 0) o.put("cog", Math.round(course) % 360);
            Intent b = registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
            if (b != null) {
                int level = b.getIntExtra(BatteryManager.EXTRA_LEVEL, -1), scale = b.getIntExtra(BatteryManager.EXTRA_SCALE, 100);
                if (level >= 0 && scale > 0) o.put("batt", level * 100 / scale);
                o.put("bs", b.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) != 0 ? 2 : 1);
            }
            return o.toString();
        } catch (JSONException e) { return null; }
    }

    /** A position worth keeping: sent for certain, now or once there is a connection. */
    private void report(long then) {
        final long now = System.currentTimeMillis();
        final Map<String, String> out = new LinkedHashMap<String, String>();
        for (Link l : links) {
            String how = how(l, now);
            if ("precise".equals(how) || "approx".equals(how)) out.put(l.url, pack(then, "approx".equals(how)));
        }
        told = null;
        motion.sent(up());
        saidAt = up();
        saidLat = motion.lat;
        saidLon = motion.lon;
        if (!out.isEmpty()) send(new Runnable() { @Override public void run() { for (Map.Entry<String, String> e : out.entrySet()) deliver(e.getKey(), e.getValue()); } });
    }

    /** Sending waits in line here, and the phone stays awake until the last of it is out. */
    private void send(final Runnable job) {
        synchronized (post) { posts++; post.least(MINUTE); }
        try {
            net.execute(new Runnable() { @Override public void run() { try { job.run(); } finally { sent(); } } });
        } catch (RuntimeException e) { sent(); }                                 // shutting down
    }
    private void sent() { synchronized (post) { if (--posts == 0) post.done(); } }

    /** Every answer also says whether the server can reach this phone. If it can't, the line gets opened again at once. */
    private int post(String link, String json) {
        post.least(MINUTE);
        long began = up();
        Wire.Answer a = Wire.send(link, json);
        if (a.cut) { Ear e; synchronized (ears) { e = ears.get(link); } if (e != null) e.again(began); }
        return a.code;
    }

    /** In between, for whoever is watching: over the open line, and lost if the line is. */
    private void whisper(long then) {
        long now = System.currentTimeMillis();
        double moved = Motion.metres(motion.lat, motion.lon, saidLat, saidLon);
        if (up() - saidAt < 900 || (moved < Math.max(2, motion.acc * 0.15) && up() - saidAt < 5000)) return;
        saidAt = up();
        saidLat = motion.lat;
        saidLon = motion.lon;
        final String json = pack(then, false);
        for (Link l : links) {
            final Ear e;
            synchronized (ears) { e = ears.get(l.url); }
            if (json == null || e == null || !e.line.isOpen() || !"precise".equals(how(l, now))) continue;
            try { talk.execute(new Runnable() { @Override public void run() { e.line.say(json); } }); } catch (RuntimeException x) { /* shutting down */ }
        }
    }

    /** Oldest first. What can't be sent now stays in a file, with the time it was measured. */
    private void deliver(String link, String json) {
        if (json != null && !unsent.has(link)) {
            if (done(link, post(link, json))) return;
            unsent.add(link, json);
            return;
        }
        if (json != null) unsent.add(link, json);
        while (unsent.has(link)) {
            if (!done(link, post(link, unsent.oldest(link)))) return;
            unsent.sent(link);
        }
    }

    /** False if it is worth trying again later. */
    private boolean done(String link, int code) {
        if (code == 404) {                                                       // switched off, or removed from the group
            Store.drop(this, link);
            Widget.refresh(this);
            unsent.forget(link);
            sync();
            return true;
        }
        return code >= 200 && code != 403 && code != 429 && code < 500;
    }

    /** There is a connection again: send what was kept. */
    private void flush() {
        choices();
        send(new Runnable() { @Override public void run() { for (Link l : links) if (unsent.has(l.url)) deliver(l.url, null); } });
    }

    // ───────── hearing from the group ─────────

    private final class Ear extends Thread implements Wire.Ear {
        final String link;
        volatile boolean off;
        private volatile boolean stop, soon;
        volatile Wire.Line line = new Wire.Line();

        Ear(String link, boolean off) { super("ear"); this.link = link; this.off = off; setDaemon(true); }

        @Override public void run() {
            long nap = 3000;
            while (!stop) {
                long began = up();
                Wire.Line l = new Wire.Line();
                line = l;
                try {
                    l.open(link, off, this);
                } catch (Wire.Gone g) {
                    if (!stop) { Store.drop(Beacon.this, link); Widget.refresh(Beacon.this); sync(); }
                    return;
                } catch (Exception e) { /* lost it; try again below */ }
                l.close();
                if (up() - began > MINUTE) nap = 3000;
                if (nap < 20000) wire.least(nap + 30000);                        // after a few tries it sleeps on, and goes on at the next sign of life
                synchronized (this) { if (!stop && !soon) try { wait(nap); } catch (InterruptedException e) { return; } }
                nap = soon ? 3000 : Math.min(nap * 2, 4 * MINUTE);
                soon = false;
            }
        }

        /** Once all lines are known to be alive, the phone may go back to sleep. */
        @Override public void alive() {
            synchronized (ears) { for (Ear e : ears.values()) if (!e.line.fine()) return; }
            wire.done();
        }

        @Override public void heard(String text) {
            news.least(20000);
            final JSONObject d;
            try { d = new JSONObject(text); } catch (JSONException e) { return; }
            final String type = d.optString("type");
            if ("watch".equals(type)) on(new Runnable() { @Override public void run() { if (exact(link)) watch(d.optLong("ms", 75000)); } });
            else if ("fix".equals(type)) on(new Runnable() { @Override public void run() { if (exact(link)) fix(); } });
            else if ("calm".equals(type)) Call.over(Beacon.this);
            else if ("mine".equals(type)) { if (deaf) line.ask(true, off); Call.news(Beacon.this, link, d); }
            else {
                boolean sos = "sos".equals(type);
                if (sos && Note.known(Beacon.this, d, link)) return;
                boolean shown = Note.alert(Beacon.this, d, link);
                if (sos) {
                    // A receipt, but only if it is really on this screen.
                    if (shown) line.say("{\"_type\":\"got\",\"of\":\"" + d.optString("of").replaceAll("[^\\w-]", "") + "\"}");
                    final String tag = d.optString("tag");
                    hand.postDelayed(new Runnable() { @Override public void run() { Note.hush(Beacon.this, tag, false); } }, 75000);   // the server makes it ring again until it is seen
                } else if ("drill".equals(type)) {
                    if (shown) line.say("{\"_type\":\"rang\",\"of\":\"" + d.optString("of").replaceAll("[^\\w-]", "") + "\",\"ts\":" + d.optLong("ts") + "}");
                } else if ("nudge".equals(type)) on(new Runnable() { @Override public void run() { if (!held) wake(); } });   // a friend is asking: look around, even at rest
            }
        }

        void hurry() { synchronized (this) { soon = true; notifyAll(); } }
        void hangUp() { stop = true; line.close(); hurry(); }
        /** "Still there?" If no answer comes, the line has died without a word, and a new one is made. Until then the phone stays awake. */
        void poke() {
            wire.least(45000);
            final Wire.Line l = line;
            if (!l.isOpen()) { hurry(); return; }
            final int question = l.ask();
            new Thread("ask") { @Override public void run() { l.ask(deaf, off); } }.start();   // on a dead line even this may take forever
            hand.postDelayed(new Runnable() { @Override public void run() { l.giveUp(question); } }, 15000);
        }
        /** The server knew of no line from here when it was asked at that time. */
        void again(long asked) { if (line.isOpen() && line.openAt < asked) line.close(); hurry(); }
    }

    private void poke() { synchronized (ears) { for (Ear e : ears.values()) e.poke(); } }

    /**
     * "I'm here." The server answers this by itself: it writes nothing down and is
     * not even woken up, so it costs next to nothing. Every minute while the phone
     * is in use or on the charger; asleep it is heard every 12 minutes.
     */
    void beat() {
        long now = up();
        if (held || now - beatAt < 45000) return;
        beatAt = now;
        final List<Wire.Line> lines = new ArrayList<Wire.Line>();
        synchronized (ears) { for (Ear e : ears.values()) if (!e.off && e.line.isOpen()) lines.add(e.line); }
        if (lines.isEmpty()) return;
        post.least(3000);
        try { talk.execute(new Runnable() { @Override public void run() { for (Wire.Line l : lines) l.say("ping"); } }); } catch (RuntimeException x) { /* shutting down */ }
    }

    /** From the alarm that goes off every minute on the charger. */
    void pulse() { post.least(3000); on(new Runnable() { @Override public void run() { check(false); beat(); } }); }

    private boolean inUse() {
        try { return ((PowerManager) getSystemService(POWER_SERVICE)).isInteractive(); } catch (RuntimeException e) { return false; }
    }

    /** Is at least one line to the server open, so that alerts can come in? */
    boolean hears() { synchronized (ears) { for (Ear e : ears.values()) if (e.line.isOpen()) return true; } return false; }

    /** My own SOS began or ended. */
    void calling(final boolean on) {
        on(new Runnable() { @Override public void run() { weigh(); if (on) { asked = true; watch(20 * MINUTE); } listen(); } });
    }

    // ───────── keeping time ─────────

    private final Runnable minute = new Runnable() {
        @Override public void run() {
            motion.rest(up());
            arrived();
            reweigh();                                                           // a timed pause may be over
            if (Main.front) watch(75000);                                        // satellites are being asked for the map anyway
            listen();
            check();
            check(false);
            if (plugged || wifi != null || inUse()) beat();                      // on mobile data only while somebody uses the phone: every word there keeps its radio on for a while
            boolean was = deaf;
            deaf = !Note.rings(Beacon.this);                                     // whoever sends an SOS sees whom it can't reach
            if (deaf != was) poke();
            hand.postDelayed(this, MINUTE);
        }
    };

    /** Called every 12 minutes, even in deep sleep. */
    void tick() {
        if (hand == null) return;
        wire.least(45000);
        Store.alive(this);
        on(new Runnable() {
            @Override public void run() {
                motion.rest(up());
                arrived();
                reweigh();
                tuned = "";                                                      // asked for anew: what Android has quietly dropped would never come back
                listen();
                check();
                // Nothing has moved it since the last position, so that still stands.
                if (!held && motion.has && motion.sure && !motion.moving && stirSensor != null) feel(new Runnable() {
                    @Override public void run() {
                        if (motion.touched && !rough && motion.firm()) glance(); else if (motion.silence(up()) > 2 * MINUTE) report(System.currentTimeMillis());
                    }
                });
                flush();
                keep();
                poke();
                Call.end(Beacon.this);
            }
        });
    }
}
