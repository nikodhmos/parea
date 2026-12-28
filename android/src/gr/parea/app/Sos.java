package gr.parea.app;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * A red screen, also over the lock screen. Either my own SOS, started from the
 * button on the home screen, with a countdown; or a friend's, which has just come in.
 */
public final class Sos extends Activity {
    private static volatile Sos open;
    private static final int RED = 0xffcf2e25, DARK = 0xff7d130d;

    private final Handler hand = new Handler();
    private TextView big, small;
    private Button first, second;
    private String tag, url;                               // of a friend's SOS; null for my own. The rest of it is in the intent.
    private int drawn = -1;

    /** The button on the home screen. */
    static Intent press(Context c) { return screen(c).setAction("gr.parea.app.PRESS"); }
    /** Back to an SOS of mine that is under way. */
    static Intent mine(Context c) { return screen(c).setAction("gr.parea.app.MINE"); }
    /** "I'm OK", pressed on the notice. */
    static Intent fine(Context c) { return screen(c).setAction("gr.parea.app.FINE"); }

    static Intent alarm(Context c, String title, String body, String url) {
        return screen(c).setAction("gr.parea.app.ALARM").putExtra("title", title).putExtra("body", body).putExtra("url", url);
    }

    private static Intent screen(Context c) { return new Intent(c, Sos.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP); }

    /** That friend is fine again. */
    static void close(final String tag) {
        final Sos s = open;
        if (s != null) s.hand.post(new Runnable() { @Override public void run() { if (tag.equals(s.tag)) s.finish(); } });
    }

    @SuppressWarnings("deprecation")
    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON | WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 27) {
            try {
                Activity.class.getMethod("setShowWhenLocked", boolean.class).invoke(this, true);
                Activity.class.getMethod("setTurnScreenOn", boolean.class).invoke(this, true);
            } catch (Exception e) { /* the older way above does it */ }
        }
        getWindow().setStatusBarColor(RED);
        getWindow().setNavigationBarColor(RED);
        float dp = getResources().getDisplayMetrics().density;
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setBackgroundColor(RED);
        box.setPadding((int) (28 * dp), (int) (40 * dp), (int) (28 * dp), (int) (40 * dp));
        big = text(34, true);
        small = text(18, false);
        first = button(Color.WHITE, RED, dp);
        second = button(DARK, Color.WHITE, dp);
        box.addView(big, wide(0));
        box.addView(small, wide((int) (12 * dp)));
        box.addView(first, wide((int) (36 * dp)));
        box.addView(second, wide((int) (12 * dp)));
        setContentView(box);
        first.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { firstPressed(); } });
        second.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { secondPressed(); } });
        open = this;
        take(getIntent(), saved == null);
    }

    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        take(i, true);
    }

    private void take(Intent i, boolean fresh) {
        tag = i.getStringExtra("tag");
        url = i.getStringExtra("url");
        drawn = -1;
        if (tag != null) {
            big.setText(i.getStringExtra("title"));
            small.setText(i.getStringExtra("body"));
            first.setText(R.string.see_where);
            second.setText(R.string.hush);
            second.setVisibility(View.VISIBLE);
            return;
        }
        if (fresh && "gr.parea.app.PRESS".equals(i.getAction()) && Call.state == Call.OFF) {
            if (Store.links(this).isEmpty()) { leave("/#sos"); return; }         // nobody to send it to from here
            Call.arm(this, 3);
        }
        hand.removeCallbacks(look);
        look.run();
        if (fresh && "gr.parea.app.FINE".equals(i.getAction())) fine();
    }

    /** Follows what is really happening, four times a second. */
    private final Runnable look = new Runnable() {
        @Override public void run() {
            if (tag != null) return;
            if (Call.state == Call.OFF) { finish(); return; }
            if (wants && Build.VERSION.SDK_INT < 26 && !Unlock.locked(Sos.this)) { unlocked(true); return; }
            String[] w = Note.words(Sos.this);
            if (!w[0].contentEquals(big.getText())) big.setText(w[0]);
            if (!w[1].contentEquals(small.getText())) small.setText(w[1]);
            if (drawn != Call.state) {
                drawn = Call.state;
                first.setText(drawn == Call.ON || Call.crash ? R.string.im_ok : R.string.no);
                second.setText(drawn == Call.COUNTING ? R.string.send_now : R.string.open_app);
            }
            hand.postDelayed(this, 250);
        }
    };

    private boolean wants;                                 // "I'm OK" was pressed, and the PIN pad is on the screen

    /**
     * Calling off the countdown is free: nothing has gone out yet. After that
     * "I'm OK" counts only from somebody who can open this phone, because it
     * may be in the wrong hands.
     */
    private void fine() {
        if (Call.state == Call.OFF) return;
        if (Call.state == Call.COUNTING || !Unlock.locked(this)) { Call.stop(this); finish(); return; }
        wants = true;
        if (Build.VERSION.SDK_INT >= 26) { Unlock.ask(this, this); return; }
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED);      // behind the lock, so Android asks for the PIN
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD);
        hand.postDelayed(new Runnable() { @Override public void run() { unlocked(false); } }, 30000);
    }

    /** The PIN was right, or they gave up. Then a later unlocking means nothing any more. */
    void unlocked(boolean yes) {
        if (!wants) return;
        wants = false;
        if (yes) { Call.stop(this); finish(); }
        else if (Build.VERSION.SDK_INT < 26) getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED);
    }

    private void firstPressed() {
        if (tag == null) { fine(); return; }
        Note.saw(this, getIntent());
        leave(url);
    }

    private void secondPressed() {
        if (tag != null) { Note.saw(this, getIntent()); second.setVisibility(View.GONE); return; }
        if (Call.state == Call.COUNTING) { Call.now(); return; }
        leave("");
    }

    /** To the app itself. On a locked phone Android asks for the PIN first. */
    private void leave(String where) {
        startActivity(Note.app(this, where));
        if (Build.VERSION.SDK_INT >= 26) Unlock.ask(this, null);
        finish();
    }

    @Override protected void onDestroy() {
        hand.removeCallbacksAndMessages(null);
        if (open == this) open = null;
        super.onDestroy();
    }

    private TextView text(int sp, boolean bold) {
        TextView t = new TextView(this);
        t.setTextSize(sp);
        t.setTextColor(Color.WHITE);
        t.setGravity(Gravity.CENTER);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        return t;
    }

    private Button button(int ground, int ink, float dp) {
        Button b = new Button(this);
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(ground);
        shape.setCornerRadius(18 * dp);
        b.setBackground(shape);
        b.setTextColor(ink);
        b.setTextSize(18);
        b.setAllCaps(false);
        b.setTypeface(Typeface.DEFAULT_BOLD);
        b.setMinHeight((int) (60 * dp));
        return b;
    }

    private static LinearLayout.LayoutParams wide(int above) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        p.topMargin = above;
        return p;
    }
}
