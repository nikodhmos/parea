package android.media;
import java.util.*;

public class RingtoneManager { public static final int TYPE_NOTIFICATION = 2; public static Ringtone getRingtone(android.content.Context c, android.net.Uri u) { Ringtone r = new Ringtone(); r.u = "" + u; return r; } public static android.net.Uri getDefaultUri(int t) { return android.net.Uri.parse("default:" + t); } }
