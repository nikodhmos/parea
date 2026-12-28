package gr.parea.app;

import android.app.*; import android.content.*; import android.location.Location; import android.os.*;
import java.io.*; import java.nio.file.*; import java.util.*; import java.util.regex.*;

/** The pretend phone, running the real app code. Orders come in on stdin, what happens goes out on stdout. */
public class Phone {
    static final class App extends ContextWrapper { }
    static void strings(String file) throws Exception {
        Matcher m = Pattern.compile("<string name=\"(\\w+)\"[^>]*>(.*?)</string>", Pattern.DOTALL).matcher(new String(Files.readAllBytes(Paths.get(file)), "UTF-8"));
        while (m.find()) Rig.strings.put(m.group(1), m.group(2).replace("&amp;", "&").replace("\\'", "'"));
    }
    public static void main(String[] a) throws Exception {
        String res = a[1] + "/";
        strings(res + "values/strings.xml"); if (!"en".equals(System.getProperty("lang"))) strings(res + "values-el/strings.xml");
        Rig.wall = Long.parseLong(a[2]) - Rig.up();
        for (java.lang.reflect.Field f : R.string.class.getFields()) Rig.names.put(f.getInt(null), f.getName());
        Rig.dir = new File(a[0]); Rig.dir.mkdirs(); final Context c = Rig.app = new App();
        Rig.granted.addAll(Arrays.asList("android.permission.ACCESS_FINE_LOCATION", "android.permission.ACCESS_COARSE_LOCATION", "android.permission.ACCESS_BACKGROUND_LOCATION", "android.permission.USE_EXACT_ALARM"));
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in, "UTF-8"));
        System.setOut(new PrintStream(System.out, true, "UTF-8"));
        Rig.say("READY");
        for (String s; (s = in.readLine()) != null; ) {
            String[] w = s.split(" ", 2); String x = w.length > 1 ? w[1] : "";
            try { order(c, w[0], x); } catch (Throwable t) { Rig.say("CRASH " + t); t.printStackTrace(System.out); }
            Rig.calm();
            Rig.say("DONE");
        }
    }
    static void order(Context c, String what, String x) throws Exception {
        switch (what) {
            case "pass": Rig.pass(Long.parseLong(x)); break;
            case "clock": Rig.wall += Long.parseLong(x); break;
            case "doze": Rig.doze = x.equals("on"); break;
            case "saver": Rig.saver = Integer.parseInt(x); break;
            case "refuse": Rig.refuse = x.equals("on"); break;
            case "lose": AlarmManager.lose(); break;                               // the alarm is gone
            case "job": if (Rig.job) new Again().onStartJob(null); else Rig.say("NOJOB"); break;
            case "awake": Rig.say("AWAKE " + PowerManager.held()); break;
            case "swipe": if (Beacon.self != null) Beacon.self.onTaskRemoved(null); break;
            case "late": Rig.late = Long.parseLong(x); break;
            case "location": { Rig.location = x.equals("on"); final android.location.LocationListener e = Rig.ear; if (e != null && !Rig.asked.isEmpty()) Rig.earHand.post(() -> { if (Rig.location) e.onProviderEnabled("gps"); else e.onProviderDisabled("gps"); }); break; }
            case "lock": Rig.locked = true; break;
            case "unlock": Rig.locked = false; break;                              // the owner, some other time
            case "pin": KeyguardManager.typed(true); break;                        // on the PIN pad that is on the screen now
            case "back": KeyguardManager.typed(false); break;
            case "pinless": Rig.secure = false; break;
            case "server": Store.box(c).edit().putString("server", x).commit(); break;
            case "begin": Store.links(c, x.replace("\\n", "\n").replace("\\t", "\t")); Widget.refresh(c); Beacon.start(c); break;
            case "modes": Store.links(c, x.replace("\\n", "\n").replace("\\t", "\t")); if (Beacon.self != null) Beacon.self.sync(); break;
            case "end": Store.links(c, ""); Widget.refresh(c); c.stopService(new Intent(c, Beacon.class)); break;
            case "mock": case "at": {
                String[] p = x.split(" "); final Location l = new Location(p.length > 4 ? p[4] : "gps"); l.lat = Double.parseDouble(p[0]); l.lon = Double.parseDouble(p[1]); l.acc = Float.parseFloat(p[2]); if (p.length > 3) l.speed = Float.parseFloat(p[3]); l.mock = what.equals("mock");
                Rig.last = l; final android.location.LocationListener e = Rig.ear; if (Rig.asked.isEmpty() || e == null || !Rig.location) { Rig.say("DEAF"); break; } Rig.earHand.post(() -> e.onLocationChanged(l)); break;
            }
            case "known": { String[] p = x.split(" "); Location l = new Location("gps"); l.lat = Double.parseDouble(p[0]); l.lon = Double.parseDouble(p[1]); l.acc = 10; l.at -= Long.parseLong(p[2]) * 1000000L; Rig.last = l; break; }
            case "asked": Rig.say("ASKED " + new TreeMap<>(Rig.asked)); break;
            case "widget": Widget.refresh(c); android.appwidget.AppWidgetManager.last.tap.send(); break;
            case "shade": for (Map.Entry<String, Notification> e : new TreeMap<>(Rig.shade).entrySet()) Rig.say("SHADE " + e.getKey() + " " + e.getValue()); Rig.say("SHADE end"); break;
            case "press": { String[] p = x.split("\\|"); Notification n = Rig.shade.get(p[0]); if (n == null) { Rig.say("NOTHING " + p[0]); break; } if (p.length < 2) { n.tap.send(); break; } boolean hit = false; for (Notification.Action t : n.actions) if (t.title.equals(p[1])) { hit = true; if (Rig.locked && (t.auth && Rig.secure || t.p.kind.equals("activity"))) KeyguardManager.ask(t.p::send, null); else t.p.send(); } if (!hit) Rig.say("NOBUTTON"); break; }
            case "reply": { String[] p = x.split("\\|"); Notification n = Rig.shade.get(p[0]); if (n == null) { Rig.say("NOTHING " + p[0]); break; } for (Notification.Action t : n.actions) if (t.title.equals(Rig.strings.get("answer"))) { t.p.i.putExtra("typed", p[1]); t.p.send(); } break; }
            case "hit": Rig.hit = Float.parseFloat(x); break;
            case "hold": Rig.shaky = x.equals("on"); break;
            case "crash": Store.box(c).edit().putBoolean("crash", x.equals("on")).commit(); break;
            case "read": Note.read(c, x); break;
            case "full": { Notification n = Rig.shade.get(x); n.fullTap.send(); break; }
            case "screen": { Activity a = Activity.top; if (a == null || a.gone) { Rig.say("SCREEN none"); break; } StringBuilder s = new StringBuilder("SCREEN"); for (android.view.View v : ((android.view.ViewGroup) a.view).kids) if (v.vis == 0) s.append(" [").append(((android.widget.TextView) v).getText()).append("]"); Rig.say(s.toString()); break; }
            case "tap": { Activity a = Activity.top; android.view.View v = ((android.view.ViewGroup) a.view).kids.get(Integer.parseInt(x)); new Handler().post(() -> v.l.onClick(v)); break; }
            case "front": Main.front = Boolean.parseBoolean(x); break;
            case "open": Main.front = true; Beacon.seen(c); break;                 // the app is opened, and later put away
            case "shut": Main.front = false; break;
            case "take": Call.take(c, x); break;
            case "ok": Call.stop(c); break;
            case "page": Main.front = Boolean.parseBoolean(x); if (Call.state != Call.OFF) Note.mine(c); break;
            case "off": Rig.say("OFF " + Store.box(c).getLong("sosOff", 0)); break;
            case "net": if (Rig.net != null) Rig.net.onAvailable(null); break;
            case "tick": new Boot().onReceive(c, new Intent(Boot.TICK)); break;
            case "boot": new Boot().onReceive(c, new Intent("android.intent.action.BOOT_COMPLETED")); break;
            case "updated": new Boot().onReceive(c, new Intent("android.intent.action.MY_PACKAGE_REPLACED")); break;
            case "stir": if (Rig.motion != null) Rig.motion.onTrigger(null); else Rig.say("NOSENSOR"); break;
            case "charger": case "display": {
                boolean on = x.equals("on");
                if (what.equals("charger")) Rig.plugged = on; else Rig.screen = on;
                final BroadcastReceiver r = Rig.events; final Intent i = new Intent(what.equals("display") ? Intent.ACTION_SCREEN_ON : on ? Intent.ACTION_POWER_CONNECTED : Intent.ACTION_POWER_DISCONNECTED);
                if (r != null && (on || what.equals("charger"))) new Handler().post(() -> r.onReceive(c, i));
                break;
            }
            case "pose": { if (x.equals("none")) { Rig.pose = null; break; } String[] p = x.split(" "); Rig.pose = new float[] { Float.parseFloat(p[0]), Float.parseFloat(p[1]), Float.parseFloat(p[2]) }; break; }
            case "dnd": Rig.dnd = x.equals("on"); break;
            case "google": Rig.google = x.equals("on"); break;
            case "woken": {                                                       // Google has a line of its own to every phone. Android starts the app for it, unless somebody has stopped it in the settings
                BroadcastReceiver r = Context.ears("gr.parea.app.Push"); r.onReceive(c, new Intent("com.google.android.c2dm.intent.RECEIVE").putExtra("subtype", "wp:" + x).putExtra("google.message_id", "1")); break;
            }
            case "talk": Rig.talk = Integer.parseInt(x); break;
            case "out": Rig.outputs.clear(); for (String t : x.split(" ")) Rig.outputs.add(Integer.parseInt(t)); break;
            case "music": Rig.music = x.equals("on"); break;
            case "fullscreen": Rig.full = x.equals("on"); break;
            case "alarms": Store.box(c).edit().putString("alarms", x.replace("\\n", "\n").replace("\\t", "\t")).commit(); for (String l : Store.alarms(c)) { String[] p = l.split("\t"); Push.ask(c, p[0], p[1], true); } break;
            case "shows": Note.shows(c, x); break;
            case "seen": if (x.isEmpty()) Note.seen(c); else Note.seen(c, x); break;
            case "left": Main.front = false; Note.left(c); break;
            case "ask": Call.crash(c); break;
            case "lack": Rig.say("LACK " + Store.lack(c)); break;
            case "volume": if (!x.isEmpty()) android.media.AudioManager.alarm = Integer.parseInt(x); Rig.say("VOLUME " + android.media.AudioManager.alarm); break;
            case "compass": { if (x.equals("absent")) { Rig.noCompass = true; break; } if (x.equals("none")) { Rig.north = null; break; } String[] p = x.split(" "); Rig.north = new float[] { Float.parseFloat(p[0]), Float.parseFloat(p[1]), Float.parseFloat(p[2]) }; break; }
            case "wifi": {                                                        // in the reach of a router it knows, or out of it
                android.net.Network old = Rig.wifi; Rig.wifi = x.equals("on") ? new android.net.Network(true) : null;
                if (Rig.net != null) { if (old != null) Rig.net.onLost(old); Rig.net.onAvailable(Rig.wifi != null ? Rig.wifi : new android.net.Network(false)); }
                break;
            }
            case "quiet": Store.box(c).edit().putBoolean("quiet", Boolean.parseBoolean(x)).commit(); break;
            case "alerts": Rig.notify = Boolean.parseBoolean(x); break;
            case "deny": Rig.granted.remove(x); break;
            case "state": Rig.say("STATE call=" + Call.state + " got=" + Call.got + " wait=" + Call.waiting + " service=" + (Beacon.self != null) + " hears=" + (Beacon.self != null && Beacon.self.hears()) + " links=" + Store.links(c).size() + " sos=" + Store.sos(c)); break;
            case "base": Rig.say("BASE " + (Store.base(c) == null ? "none" : "kept")); break;
            case "gap": Rig.say("GAP " + (Store.box(c).getLong("gapTo", 0) - Store.box(c).getLong("gapFrom", 0))); break;
            case "unsent": { File f = new File(c.getFilesDir(), "unsent.txt"); Rig.say("UNSENT " + (f.exists() ? Files.readAllLines(f.toPath()).size() : 0)); break; }
            case "coarse": { String[] p = x.split(" "); double[] r = Motion.coarse(Double.parseDouble(p[0]), Double.parseDouble(p[1])); Rig.say("COARSE " + r[0] + " " + r[1]); break; }
            default: Rig.say("?? " + what);
        }
    }
}
