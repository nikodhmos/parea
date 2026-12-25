package gr.parea.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.widget.RemoteViews;

/** The red SOS button for the home screen. Works with the app closed. */
public final class Widget extends AppWidgetProvider {
    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { for (int id : ids) m.updateAppWidget(id, views(c)); }

    private static RemoteViews views(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
        // Without background sharing there is nobody to send it to from here, so the app itself opens.
        Intent i = Store.links(c).isEmpty() ? Note.app(c, "/#sos") : Sos.press(c);
        v.setOnClickPendingIntent(R.id.sos, PendingIntent.getActivity(c, 7, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        return v;
    }

    /** Sharing was switched on or off, so the button does something else now. */
    static void refresh(Context c) {
        try { AppWidgetManager.getInstance(c).updateAppWidget(new ComponentName(c, Widget.class), views(c)); } catch (RuntimeException e) { /* a phone without widgets */ }
    }

    /** Can Android offer to put the button on the home screen by itself? */
    static boolean offered(Context c) {
        if (Build.VERSION.SDK_INT < 26) return false;
        try {
            return (Boolean) AppWidgetManager.class.getMethod("isRequestPinAppWidgetSupported").invoke(AppWidgetManager.getInstance(c));
        } catch (Exception e) { return false; }
    }

    static void pin(Context c) {
        try {
            AppWidgetManager.class.getMethod("requestPinAppWidget", ComponentName.class, android.os.Bundle.class, PendingIntent.class)
                    .invoke(AppWidgetManager.getInstance(c), new ComponentName(c, Widget.class), null, null);
        } catch (Exception e) { /* then it is added by hand */ }
    }
}
