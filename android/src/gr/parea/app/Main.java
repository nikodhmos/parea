package gr.parea.app;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.DialogInterface;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.View;
import android.view.WindowManager;
import android.webkit.DownloadListener;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.IOException;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONException;
import org.json.JSONObject;

/** The screen: the same app as in the browser, plus what only a phone app can do. */
public final class Main extends Activity {
    private static final String START = "file:///android_asset/start.html";
    private static final String DEMO = "https://app.parea.invalid/";            // never leaves the phone, see fromInside()
    private static final int LOCATION = 1, ALWAYS = 2, ALERTS = 3, PICK = 4;

    /** Our own page is on the screen, so it shows an SOS by itself. */
    static volatile boolean front;

    private WebView web;
    private volatile boolean trusted;                                           // is our own server's page showing?
    private boolean resumed, beginAfter, blank;                                 // blank: the page is gone, and comes back when somebody looks
    private ValueCallback<Uri[]> picking;
    private GeolocationPermissions.Callback asking;
    private String askingFor;

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        window();
        Note.channels(this);
        route(getIntent(), true);
    }

    /** An empty page, ready to show something. */
    private void window() {
        web = new WebView(this);
        web.setBackgroundColor(getResources().getColor(R.color.ground, getTheme()));
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setGeolocationEnabled(true);
        s.setAllowFileAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);                           // the SOS sound
        web.addJavascriptInterface(new Bridge(), "Native");
        web.setWebViewClient(new Pages());
        web.setWebChromeClient(new Extras());
        web.setDownloadListener(new DownloadListener() {                        // a new version of this app: the browser fetches it
            @Override public void onDownloadStart(String url, String agent, String disposition, String type, long size) { outside(url); }
        });
        // What draws the page is a process of its own, and a big one. While nobody looks Android may have its memory back:
        // the part that shares the position needs none of it, and is less likely to be stopped then.
        if (Build.VERSION.SDK_INT >= 26) try { WebView.class.getMethod("setRendererPriorityPolicy", int.class, boolean.class).invoke(web, 1, true); } catch (Exception e) { /* it keeps its memory */ }
    }

    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        route(i, false);
    }

    @Override protected void onResume() {
        super.onResume();
        web.onResume();
        resumed = true;
        if (blank) { blank = false; route(new Intent(), true); }
        front = trusted;
        if (Call.state != Call.OFF) Note.mine(this);
        Beacon.seen(this);
        changed();
    }

    @Override protected void onPause() {
        resumed = front = false;
        Note.left(this);
        if (Call.state != Call.OFF) Note.mine(this);
        web.onPause();
        super.onPause();
    }

    @Override protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }

    @Override public void onBackPressed() {
        web.evaluateJavascript("!!(window.nativeBack && nativeBack())", new ValueCallback<String>() {
            @Override public void onReceiveValue(String handled) { if (!"true".equals(handled)) moveTaskToBack(true); }
        });
    }

    private void changed() { web.evaluateJavascript("window.nativeChanged && nativeChanged()", null); }

    // ───────── where to go ─────────

    private void route(Intent i, boolean fresh) {
        Note.saw(this, i);                                                      // opened from a friend's SOS
        String server = Store.server(this), open = i.getStringExtra("open");
        Uri u = i.getData();
        if (u != null && "parea".equals(u.getScheme())) {                       // "Open in the app" on the web page
            if (fresh) web.loadUrl(server == null ? START : server + "/");
            visit(u.getQueryParameter("u"));
        } else if (server != null && open != null && open.startsWith("/#")) web.loadUrl(server + open);
        else if (fresh) web.loadUrl(server == null ? START : server + "/");
    }

    /** Opens an invite or sign-in link. A server this phone has never used needs a yes first. */
    private void visit(String text) {
        Matcher m = text == null ? null : Pattern.compile("(https://[A-Za-z0-9.-]+(?::\\d+)?)(/#?[A-Za-z0-9_=&-]*)?").matcher(text);
        if (m == null || !m.find()) return;
        final String server = m.group(1), url = server + (m.group(2) == null ? "/" : m.group(2));
        if (server.equals(Store.server(this))) { web.loadUrl(url); return; }
        new AlertDialog.Builder(this).setTitle(getString(R.string.connect, Uri.parse(server).getHost())).setMessage(R.string.connect_why)
                .setNegativeButton(R.string.no, null)
                .setPositiveButton(R.string.yes, new DialogInterface.OnClickListener() {
                    @Override public void onClick(DialogInterface d, int which) {
                        stopService(new Intent(Main.this, Beacon.class));
                        Store.links(Main.this, "");
                        Store.box(Main.this).edit().putString("server", server).putLong("sos", 0).putString("sosTo", "").putString("sosOn", "").putString("ending", "").apply();
                        web.clearHistory();
                        web.loadUrl(url);
                    }
                }).show();
    }

    private boolean ours(String url) {
        String server = Store.server(this);
        return url != null && server != null && (url.equals(server) || url.startsWith(server + "/"));
    }

    private void outside(String url) {
        try {
            Uri u = Uri.parse(url);
            startActivity(new Intent("tel".equals(u.getScheme()) ? Intent.ACTION_DIAL : Intent.ACTION_VIEW, u).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (ActivityNotFoundException e) { /* no app for it */ }
    }

    private final class Pages extends WebViewClient {
        /**
         * Android has taken the page's memory back, or the page has crashed. Without
         * an answer the whole app would be stopped along with it, and with the app
         * the position that friends see.
         */
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail why) {
            if (v != web) return true;
            trusted = front = false;
            if (picking != null) { picking.onReceiveValue(null); picking = null; }
            asking = null;
            window();                                                           // the old one is not on the screen any more
            v.destroy();
            if (resumed) route(new Intent(), true); else blank = true;
            return true;
        }

        @Override public boolean shouldOverrideUrlLoading(WebView v, String url) {
            if (ours(url) || url.startsWith(DEMO) || url.startsWith("file:///android_asset/")) return false;
            if (url.startsWith("https://") || url.startsWith("tel:")) outside(url);
            return true;
        }

        @Override public void onPageStarted(WebView v, String url, android.graphics.Bitmap icon) { trusted = ours(url); front = resumed && trusted; }

        @Override public void onReceivedError(WebView v, int code, String why, String url) {
            if (ours(url)) v.loadUrl(START + "#offline");
        }

        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            return "app.parea.invalid".equals(u.getHost()) ? fromInside(u.getPath()) : null;
        }
    }

    /** The demo runs from a copy of the app inside this APK, without any server. */
    private WebResourceResponse fromInside(String path) {
        String name = path == null || path.equals("/") ? "index.html" : path.substring(1), type = "application/octet-stream";
        String[][] types = { { ".html", "text/html" }, { ".js", "text/javascript" }, { ".css", "text/css" }, { ".png", "image/png" }, { ".woff2", "font/woff2" }, { ".webmanifest", "application/manifest+json" } };
        for (String[] t : types) if (name.endsWith(t[0])) type = t[1];
        try {
            return new WebResourceResponse(type, type.startsWith("text") ? "utf-8" : null, getAssets().open("web/" + name));
        } catch (IOException e) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", null, null);
        }
    }

    private final class Extras extends WebChromeClient {
        @Override public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback answer) {
            if (!ours(origin)) { answer.invoke(origin, false, false); return; }
            if (Store.location(Main.this)) { answer.invoke(origin, true, false); return; }
            asking = answer;
            askingFor = origin;
            askLocation();
        }

        @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> answer, FileChooserParams what) {
            if (picking != null) picking.onReceiveValue(null);
            picking = answer;
            // Android's own photo picker needs no permission; older phones get the file chooser.
            Intent photos = new Intent("android.provider.action.PICK_IMAGES").setType("image/*");
            Intent files = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*");
            for (Intent i : Build.VERSION.SDK_INT >= 33 ? new Intent[] { photos, files } : new Intent[] { files }) {
                try {
                    startActivityForResult(i, PICK);
                    return true;
                } catch (ActivityNotFoundException e) { /* the next one */ }
            }
            picking = null;
            return false;
        }
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        if (request == PICK && picking != null) {
            picking.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            picking = null;
        }
    }

    // ───────── permissions ─────────

    private void askLocation() {
        requestPermissions(new String[] { Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION }, LOCATION);
    }

    private void appSettings() {
        startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())));
    }

    @Override public void onRequestPermissionsResult(int request, String[] names, int[] answers) {
        if (request == LOCATION) {
            boolean yes = Store.location(this);
            if (asking != null) { asking.invoke(askingFor, yes, false); asking = null; }
            else if (!Store.exact(this) && names.length > 0 && !shouldShowRequestPermissionRationale(names[0])) appSettings();   // refused for good earlier
            if (yes && beginAfter) Beacon.start(this);
            beginAfter = false;
        } else if (request == ALWAYS && !Store.always(this) && names.length > 0 && !shouldShowRequestPermissionRationale(names[0])) appSettings();
        else if (request == ALERTS && !Store.alerts(this) && names.length > 0 && !shouldShowRequestPermissionRationale(names[0])) appSettings();
        changed();
    }

    // ───────── what the page may ask for ─────────

    private final class Bridge {
        @JavascriptInterface public String state() {
            Context c = Main.this;
            try {
                Beacon b = Beacon.self;
                return new JSONObject().put("v", 7).put("crash", Store.crash(c)).put("full", Store.full(c)).put("dnd", Siren.unwanted(c)).put("app", code()).put("mock", Beacon.faked()).put("on", b != null).put("line", b != null && b.hears()).put("maker", Build.MANUFACTURER).put("pin", Widget.offered(c))
                        .put("loc", Store.always(c) ? "always" : Store.location(c) ? "while" : "none").put("exact", Store.exact(c))
                        .put("battery", Store.unlimited(c)).put("limited", Store.limited(c)).put("alerts", Store.alerts(c)).put("server", Store.server(c) != null)
                        .put("gapFrom", Store.box(c).getLong("gapFrom", 0)).put("gapTo", Store.box(c).getLong("gapTo", 0))
                        .put("sosOff", Store.box(c).getLong("sosOff", 0)).toString();
            } catch (JSONException e) { return "{}"; }
        }

        /** The version of this app, for the page to compare with the newest one. */
        private int code() {
            try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionCode; } catch (android.content.pm.PackageManager.NameNotFoundException e) { return 0; }
        }

        /** From the start screen: a pasted invite, "demo", or "retry". */
        @JavascriptInterface public void connect(final String text) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    if ("demo".equals(text)) web.loadUrl(DEMO + "#demo");
                    else if ("start".equals(text)) web.loadUrl(START);
                    else if ("retry".equals(text)) { if (Store.server(Main.this) != null) web.loadUrl(Store.server(Main.this) + "/"); }
                    else visit(text);
                }
            });
        }

        /** Only links to the server in use are kept. Each may be followed by how to share there; see Link. */
        private String good(String lines) {
            StringBuilder s = new StringBuilder();
            String base = Store.server(Main.this) + "/ot/";
            for (String l : lines.split("\n")) if (l.startsWith(base) && l.length() < 400) s.append(l).append('\n');
            return s.toString();
        }

        /** Start reporting in the background, one private link per group. */
        @JavascriptInterface public void begin(String lines) {
            if (!trusted) return;
            String good = good(lines);
            if (good.length() == 0) return;
            Store.links(Main.this, good);
            Widget.refresh(Main.this);
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    if (Store.location(Main.this)) Beacon.start(Main.this);
                    else { beginAfter = true; askLocation(); }
                }
            });
        }

        /** Exact, rough, paused or by hand: something changed in one of the groups. */
        @JavascriptInterface public void modes(String lines) {
            if (!trusted || Store.links(Main.this).isEmpty()) return;
            String good = good(lines);
            if (good.length() == 0) return;
            Store.links(Main.this, good);
            Beacon b = Beacon.self;
            if (b != null) b.sync();
        }

        /** Groups that hear nothing of this phone, but may still ring here for an SOS: one private link per line, a tab, and the server's key. */
        @JavascriptInterface public void alarms(String lines) {
            if (!trusted) return;
            String good = good(lines);
            Store.box(Main.this).edit().putString("alarms", good).apply();
            for (String l : good.split("\n")) { String[] p = l.split("\t"); if (p.length == 2) Push.ask(Main.this, p[0], p[1], true); }
        }

        @JavascriptInterface public void end() {
            if (!trusted) return;
            Store.links(Main.this, "");
            Widget.refresh(Main.this);
            stopService(new Intent(Main.this, Beacon.class));
        }

        /** SOS was pressed in the page: from here on the phone sees to it, also if the app is closed. Or "I'm OK". */
        @JavascriptInterface public void sos(String url, boolean on) {
            if (!trusted) return;
            if (!on) { Call.stop(Main.this); return; }
            for (Link l : Store.links(Main.this)) if (l.url.equals(url)) Call.take(Main.this, url);
        }

        /** No sound from this phone when its owner sends an SOS. */
        @JavascriptInterface public void quiet(boolean on) { if (trusted) Store.box(Main.this).edit().putBoolean("quiet", on).apply(); }

        /** A friend's SOS while this page is open: as loud as with the app closed. */
        @JavascriptInterface public void ring(boolean once) { if (trusted) Siren.ring(Main.this, once, once ? 20000 : 5 * 60000); }
        /** The same for so long. If the phone has heard of that SOS by itself, it sounds already, and this changes nothing. */
        @JavascriptInterface public void sound(int ms) { if (trusted) Siren.ring(Main.this, false, Math.min(ms, 5 * 60000)); }
        /** The page fills the screen with this one. */
        @JavascriptInterface public void shows(String tag) { if (trusted && tag.startsWith("sos-")) Note.shows(Main.this, tag); }
        /** Closed there: this one has been seen. Another one goes on. */
        @JavascriptInterface public void saw(String tag) { if (trusted) Note.seen(Main.this, tag); }
        @JavascriptInterface public void hush() { if (trusted) Note.seen(Main.this); }
        /** Whoever was looking for this phone has found it. */
        @JavascriptInterface public void found() { if (trusted) Note.found(Main.this); }

        /** A conversation is open on the screen: its notice may go. */
        @JavascriptInterface public void read(String tag) { if (trusted && tag.startsWith("chat-")) Note.read(Main.this, tag); }

        /** Watch out for a crash while this phone is in a car, or don't. */
        @JavascriptInterface public void crash(boolean on) {
            if (!trusted) return;
            Store.box(Main.this).edit().putBoolean("crash", on).commit();
            Beacon b = Beacon.self;
            if (b != null) b.sync();
        }

        /** Offer to put the red button on the home screen. */
        @JavascriptInterface public void pin() {
            runOnUiThread(new Runnable() { @Override public void run() { Widget.pin(Main.this); } });
        }

        @JavascriptInterface public void ask(final String what) {
            if (!trusted) return;
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    try {
                        if ("location".equals(what)) askLocation();
                        else if ("always".equals(what)) {
                            if (!Store.location(Main.this)) askLocation();
                            else if (Build.VERSION.SDK_INT >= 29) requestPermissions(new String[] { "android.permission.ACCESS_BACKGROUND_LOCATION" }, ALWAYS);
                        } else if ("alerts".equals(what)) {
                            if (Build.VERSION.SDK_INT >= 33 && !Store.alerts(Main.this)) requestPermissions(new String[] { "android.permission.POST_NOTIFICATIONS" }, ALERTS);
                            else if (Build.VERSION.SDK_INT >= 26) startActivity(new Intent("android.settings.APP_NOTIFICATION_SETTINGS").putExtra("android.provider.extra.APP_PACKAGE", getPackageName()));
                            else appSettings();
                        } else if ("full".equals(what)) startActivity(new Intent("android.settings.MANAGE_APP_USE_FULL_SCREEN_INTENT", Uri.parse("package:" + getPackageName())));
                        else if ("dnd".equals(what)) startActivity(new Intent("android.settings.ZEN_MODE_SETTINGS"));
                        else if ("app".equals(what)) appSettings();
                        else if ("battery".equals(what)) startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName())));
                    } catch (ActivityNotFoundException e) { appSettings(); }
                }
            });
        }

        @JavascriptInterface public void share(String text) {
            startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), null));
        }

        @JavascriptInterface public void copy(final String text) {
            runOnUiThread(new Runnable() {
                @Override public void run() { ((ClipboardManager) getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("Parea", text)); }
            });
        }

        /** Keep the bar with the clock in step with the app's own light or dark setting. */
        @JavascriptInterface public void theme(final boolean dark) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    getWindow().setStatusBarColor(dark ? 0xff1b1f25 : 0xffeff1f0);
                    getWindow().getDecorView().setSystemUiVisibility(dark ? 0 : View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
                }
            });
        }

        @JavascriptInterface public void awake(final boolean on) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                }
            });
        }
    }
}
