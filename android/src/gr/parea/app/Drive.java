package gr.parea.app;

/**
 * How a car is driven, as far as the phone in it can tell: from the speed that
 * satellites measure once a second, and from how hard the phone is shaken. It
 * can't tell who is at the wheel. While the trip lasts nothing of this leaves
 * the phone; afterwards only the sums do, and only if its owner wants that.
 */
final class Drive {
    static final float GO = 6.5f;              // metres a second. Nobody runs that fast, so it may be a car
    static final float CAR = 11;               // and nobody cycles this fast in town: only then it was one
    static final long OVER = 4 * 60000L;       // the engine is off, or that is a long jam: the trip ends where they stopped
    static final float FAST = 130 / 3.6f;      // the limit on motorways
    static final float BRAKE = -3.5f, JUMP = 3f;   // metres per second, every second: a cup of coffee doesn't survive it
    static final float HIT = 4 * 9.81f;        // four times its own weight: neither a pothole nor a speed bump does that to a phone that lies in a car

    boolean on;                                // something that may be a car is on its way

    private long began, slow, heard, first, last, wall;
    private double metres, fast, hand;
    private float top;
    private int brakes, jumps;
    private long brakeAt, jumpAt;
    private final float[] v = new float[12];   // the last speeds, and when they were measured
    private final long[] at = new long[12];
    private int n;
    private long hitAt, stillFrom;
    private float hitSpeed;

    private float speed(int back) { return n > back ? v[(n - 1 - back) % v.length] : -1; }
    private long when(int back) { return n > back ? at[(n - 1 - back) % at.length] : 0; }

    /** What satellites say. `held`: the phone is in somebody's hand and in use. True when a trip has just begun. */
    boolean fix(float speed, float acc, boolean held, long up, long clock) {
        if (speed < 0 || acc > 30 || up <= last) return false;
        if (!on) {
            if (speed < GO) { first = 0; return false; }
            if (first == 0 || up - first > 60000) { first = up; wall = clock; return false; }
            on = true;
            began = first;
            metres = fast = hand = top = 0;
            brakes = jumps = n = 0;
            slow = brakeAt = jumpAt = hitAt = stillFrom = 0;
            keep(speed, up);
            return true;
        }
        float was = speed(0);
        double dt = Math.min(15, (up - last) / 1000.0);
        metres += (was + speed) / 2 * dt;
        if (Math.abs(speed - was) <= 8 * Math.max(1, dt)) top = Math.max(top, speed);
        if (speed >= FAST && was >= FAST) fast += dt;
        if (held && speed >= GO) hand += dt;
        keep(speed, up);
        pull(up);
        if (speed >= 1.5f) slow = 0; else if (slow == 0) slow = up;
        if (speed >= 2) stillFrom = 0; else if (stillFrom == 0) stillFrom = up;
        return false;
    }

    private void keep(float speed, long up) { v[n % v.length] = speed; at[n % at.length] = up; n++; last = heard = up; }

    /** Two seconds in which it goes only one way: a single number that is wrong doesn't count. */
    private void pull(long up) {
        long gap = up - when(2);
        if (n < 3 || gap < 1600 || gap > 3200) return;
        float a = speed(2), b = speed(1), c = speed(0), pull = (c - a) * 1000 / gap;
        if (pull <= BRAKE && a > b && b > c && a >= GO) { if (up - brakeAt > 6000) brakes++; brakeAt = up; }
        if (pull >= JUMP && a < b && b < c) { if (up - jumpAt > 6000) jumps++; jumpAt = up; }
    }

    /** The phone has felt this much, gravity included, in metres per second squared. */
    void jolt(float g, long up) {
        if (!on || g < HIT || hitAt > 0) return;
        for (int i = 0; i < Math.min(n, v.length) && up - when(i) < 4000; i++) hitSpeed = Math.max(i == 0 ? 0 : hitSpeed, speed(i));
        if (hitSpeed >= CAR) hitAt = up;
    }

    /**
     * A hard hit at speed. Five seconds later the car is slower by 30 km/h, within
     * twenty it stands still, and it stays like that for ten: that may have been
     * a crash. A car whose phone has only fallen down drives on. True once.
     */
    boolean crashed(long up) {
        if (hitAt == 0) return false;
        if (up - hitAt >= 5000 && up - hitAt < 7000 && speed(0) > hitSpeed - 8) { hitAt = 0; return false; }
        if (stillFrom > 0 && stillFrom - hitAt < 20000 && up - stillFrom >= 10000 && up - last < 5000) { hitAt = 0; return true; }
        if (up - hitAt > 35000 || (stillFrom == 0 && up - hitAt > 20000)) hitAt = 0;
        return false;
    }

    /** The trip in one line, once it is over: null as long as it isn't, "" if it wasn't one by car. */
    String over(long up) {
        if (!on || (up - heard < OVER && (slow == 0 || up - slow < OVER))) return null;
        on = false;
        first = hitAt = 0;
        long end = slow > 0 ? slow : heard;
        if (top < CAR || metres < 500) return "";
        return "{\"_type\":\"drive\",\"from\":" + wall + ",\"min\":" + Math.round((end - began) / 60000.0) + ",\"km\":" + Math.round(metres / 10) / 100.0 + ",\"top\":" + Math.round(top * 3.6)
                + ",\"fast\":" + Math.round(fast) + ",\"hand\":" + Math.round(hand) + ",\"brakes\":" + brakes + ",\"jumps\":" + jumps + "}";
    }
}
