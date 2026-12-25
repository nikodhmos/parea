package gr.parea.app;

/**
 * Decides when GPS is worth its battery, and which positions are worth sending.
 *
 * Where the phone stands, as satellites have measured it, is its base. At rest
 * that is what friends hear. What wifi says is no reason to believe that it has
 * moved, because it sometimes names a street further away; but it is a reason to
 * look, and then satellites decide.
 */
final class Motion {
    static final long REST = 4 * 60000L;       // this long around one spot counts as standing still
    static final long CALM = 60000L;           // a minute is enough if it has never left the spot where it stood before
    static final long BEAT = 55000L;           // while moving, never silent for longer than this
    static final long LATER = 6 * 3600000L;    // a place that wifi was wrong about is not looked into again before that

    boolean moving = true;                     // looks around: starts like this, to get a first good position
    boolean has;
    boolean sure;                              // the phone has not gone anywhere since that position, as far as it can tell
    boolean fresh;                             // the last one that came in said something about where the phone is
    boolean alert;                             // my own SOS is on: battery doesn't matter now
    double lat, lon;                           // the position to report
    float acc;

    private boolean based, left;               // is there a base, and have satellites seen the phone leave it?
    private double baseLat, baseLon, weight, ghostLat, ghostLon;
    private double hereLat, hereLon, here;      // the middle of everything satellites have said since it began to look, and how much that is worth
    private float baseAcc, hereAcc;
    private int near, away;                    // positions in a row that agree with the base, or not
    private long nearAt, awayAt, ghostAt;
    private double spotLat, spotLon, sentLat, sentLon;
    private long spotAt, sentAt, heardAt, doubtAt;

    /** A new position came in, from satellites (`sky`) or from wifi and cell towers. True if the group should hear about it. */
    boolean feed(double la, double lo, float a, boolean sky, long now) {
        fresh = true;
        if (based && !left) { if (!atBase(la, lo, a, sky, now)) return fresh = false; } else if (!elsewhere(la, lo, a, sky)) return fresh = false;
        heardAt = now;
        if (!has) { has = true; spotLat = lat; spotLon = lon; spotAt = now; }

        double off = metres(lat, lon, spotLat, spotLon);
        if (off > Math.max(60, Math.min(acc, 150))) {
            if (!moving && off > Math.max(120, acc * 1.2)) moving = true;
            spotLat = lat; spotLon = lon; spotAt = now;
            weight = 0;
        }
        if (sky && a <= 50 && (left || !based)) learn(la, lo, 1 / Math.pow(Math.max(6, a), 2), a);
        rest(now);

        long quiet = now - sentAt;
        double moved = sentAt == 0 ? 1e9 : metres(lat, lon, sentLat, sentLon);
        return quiet >= (moving ? BEAT : 9 * 60000L) || (quiet >= 8000 && moved > Math.max(15, acc * 0.7));
    }

    /** It stood somewhere. Does this still agree with that? False if it says nothing. */
    private boolean atBase(double la, double lo, float a, boolean sky, long now) {
        double off = metres(la, lo, baseLat, baseLon);
        if (off <= (sky ? Math.max(35, 20 + 1.3 * a) : a > 200 ? 0 : Math.max(120, a * 1.2))) {
            if (near++ == 0) nearAt = now;
            away = 0;
            sure = true;
            if (sky && moving) {                                                 // reported as it is, because it may be the first step
                double w = 1 / Math.pow(Math.max(6, a), 2);
                here += w; hereLat += (la - hereLat) * w / here; hereLon += (lo - hereLon) * w / here; hereAcc = a;
                lat = la; lon = lo; acc = a;
            } else stand();
            if (moving && !alert && near >= 3 && now - nearAt >= (sky ? CALM : 2 * CALM)) settle();
            return true;
        }
        if (!sky) {
            if (moving || a > 300) return false;                                 // satellites are being asked already
            if (now - ghostAt < LATER && metres(la, lo, ghostLat, ghostLon) < 150) return false;
            ghostLat = la; ghostLon = lo; ghostAt = now;
            doubt(now);
            stir(now);
            return false;
        }
        near = 0;
        if (away++ == 0) awayAt = now;
        if (!moving) stir(now);
        sure = true;
        lat = la; lon = lo; acc = a;
        if (away >= 3 && now - awayAt >= 8000) { left = true; weight = 0; spotLat = la; spotLon = lo; spotAt = now; }
        return true;
    }

    /** On its way, or there has been no satellite yet. False if this one is too vague to say anything. */
    private boolean elsewhere(double la, double lo, float a, boolean sky) {
        // A vague fix that still fits the last sharp one says "same place", not "somewhere over there".
        boolean vague = has && a > 100 && a > acc * 2 && metres(la, lo, lat, lon) < a * 1.5;
        if (!vague) { lat = la; lon = lo; acc = a; sure = true; }
        return sure;
    }

    /** A better idea of the spot, out of everything satellites say while the phone stands there. */
    private void learn(double la, double lo, double w, float a) {
        double k = w / (Math.min(weight, 0.12) + w);
        baseLat = weight == 0 ? la : baseLat + (la - baseLat) * k;
        baseLon = weight == 0 ? lo : baseLon + (lo - baseLon) * k;
        baseAcc = weight == 0 ? a : (float) (baseAcc * 0.8 + a * 0.2);
        weight += w;
    }

    private void stand() { lat = baseLat; lon = baseLon; acc = baseAcc; }

    /** Satellites can go off. */
    private void settle() {
        moving = false;
        near = away = 0;
        if (based && !left && here > 0) learn(hereLat, hereLon, Math.min(here, 0.12), hereAcc);
        if (weight > 0) { based = true; left = false; stand(); }
    }

    /** Standing around for a while, or nothing found for as long? Then GPS can go off. True if that just changed. */
    boolean rest(long now) {
        if (!moving || now - spotAt < REST) return false;
        settle();
        if (now - heardAt >= REST) { doubt(now); based = left = false; weight = 0; }   // it gave up looking, which is not the same as standing still
        return true;
    }

    /** Look around properly: at the start, or because a friend is asking. */
    void stir(long now) { moving = true; spotAt = now; near = away = 0; here = hereLat = hereLon = 0; }

    /** The phone has moved, or nobody was looking for a while: the last position may be wrong until there is a new one. */
    void doubt(long now) { if (sure || doubtAt == 0) doubtAt = now; sure = false; }

    /** Does it know well enough where it stands to say so without asking again? */
    boolean firm() { return based && !moving && sure; }

    /** How long there has been nothing to go by. */
    long lost(long now) { return sure ? 0 : now - doubtAt; }

    void sent(long now) { sentAt = now; sentLat = lat; sentLon = lon; }

    long silence(long now) { return sentAt == 0 ? Long.MAX_VALUE : now - sentAt; }

    /** The middle of a square of about 1 km, on the same grid as the server's. For "rough": the exact spot stays on the phone. */
    static double[] coarse(double lat, double lon) {
        double la = Math.round(lat / 0.01) * 0.01, step = 0.01 / Math.max(0.1, Math.cos(la * Math.PI / 180));
        return new double[] { Math.round(la * 1e5) / 1e5, Math.round(Math.round(lon / step) * step * 1e5) / 1e5 };
    }

    static double metres(double a, double b, double c, double d) {
        double r = Math.PI / 180, x = Math.sin((c - a) * r / 2), y = Math.sin((d - b) * r / 2);
        return 12742000 * Math.asin(Math.min(1, Math.sqrt(x * x + Math.cos(a * r) * Math.cos(c * r) * y * y)));
    }
}
