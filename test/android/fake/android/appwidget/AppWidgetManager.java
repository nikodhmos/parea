package android.appwidget;
import java.util.*;

public class AppWidgetManager { public static volatile android.widget.RemoteViews last; public static AppWidgetManager getInstance(android.content.Context c) { return new AppWidgetManager(); } public void updateAppWidget(int id, android.widget.RemoteViews v) { last = v; } public void updateAppWidget(android.content.ComponentName n, android.widget.RemoteViews v) { last = v; android.os.Rig.say("WIDGET " + (v.tap.i.cls.getSimpleName())); } public boolean isRequestPinAppWidgetSupported() { return true; } public boolean requestPinAppWidget(android.content.ComponentName n, android.os.Bundle b, android.app.PendingIntent p) { android.os.Rig.say("PIN"); return true; } }
