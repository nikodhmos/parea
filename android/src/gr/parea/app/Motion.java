package gr.parea.app;

/**
 * Decides when GPS is worth its battery, and which positions are worth sending.
 *
 * Where the phone stands, as satellites have measured it, is its base. At rest
 * that is what friends hear. What wifi says is no reason to believe that it has
 * moved, because it sometimes names a street further away; but it is a reason to
 * look, and then satellites decide. If none of them answers, wifi has to go on
 * naming the same new place for a while, and then that is the base.
 */
final class Motion {
    static final long REST = 4 * 60000L;       // this long around one spot counts as standing still
    static final long CALM = 60000L;           // a minute is enough if it has never left the spot where it stood before
    static final long BEAT = 55000L;           // while moving, never silent for longer than this
    static final long LATER = 6 * 3600000L;    // a place that wifi was wrong about is not looked into again before that
    static final long SOON = 75000L;           // wifi has to insist for this long on a place in another part of town
    static final long SURE = 3 * 60000L;       // and for this long on one just around the corner
    static final long LONG = 60 * 60000L;      // and for this long, if nothing has touched the phone and no satellite answers
    static final int FAR = 600;                // metres: where the one ends and the other begins

    /** A spot where the phone stands or stood, and what wifi says there. */
    private static final class Base {
        double lat, lon, weight;               // weight 0: only wifi knows about this one
        float acc;
        long since;
        double usualLat, usualLon;             // wifi's name for it: not quite the same as what satellites say
        int usual;
        static final int LIES = 6;
        final double[] lieLat = new double[LIES], lieLon = new double[LIES];
        final long[] lieAt = new long[LIES];
        int lies;                              // wrong places that wifi has named while the phone was here

        boolean fits(double la, double lo, float a, boolean sky) {
            double off = metres(la, lo, lat, lon);
            if (sky) return off <= Math.max(35, 20 + 1.3 * a);
            return a <= 200 && (off <= Math.max(45, 20 + 1.3 * a) || (usual >= 3 && metres(la, lo, usualLat, usualLon) <= Math.max(45, Math.min(120, 20 + a))));
        }

        /** Nothing has moved the phone: so that is what wifi says here. */
        void getUsed(double la, double lo) {
            double k = 1.0 / Math.min(++usual, 20);
            usualLat = usual == 1 ? la : usualLat + (la - usualLat) * k;
            usualLon = usual == 1 ? lo : usualLon + (lo - usualLon) * k;
        }

        /** Wifi has another name for it, not far off, and no satellite has said that the phone is there: so it means this spot. */
        void called(double la, double lo) { usualLat = la; usualLon = lo; usual = 3; }

        /** Has wifi been wrong about that place before, not long ago? */
        boolean lied(double la, double lo, float a, long now) {
            for (int i = 0; i < Math.min(lies, LIES); i++) if (now - lieAt[i] < LATER && metres(la, lo, lieLat[i], lieLon[i]) < Math.max(150, a)) return true;
            return false;
        }

        void lie(double la, double lo, long now) {
            for (int i = 0; i < Math.min(lies, LIES); i++) if (metres(la, lo, lieLat[i], lieLon[i]) < 100) { lieAt[i] = now; return; }
            int i = lies++ % LIES;
            if (lies >= 2 * LIES) lies -= LIES;
            lieLat[i] = la; lieLon[i] = lo; lieAt[i] = now;
        }

        /** A better idea of the spot, out of everything satellites say while the phone stands there. */
        void learn(double la, double lo, double w, float a) {
            double k = w / (Math.min(weight, 0.12) + w);
            lat = weight == 0 ? la : lat + (la - lat) * k;
            lon = weight == 0 ? lo : lon + (lo - lon) * k;
            acc = weight == 0 ? a : (float) (acc * 0.8 + a * 0.2);
            weight += w;
        }
    }

    boolean moving = true;                     // looks around: starts like this, to get a first good position
    boolean has;
    boolean sure;                              // the phone has not gone anywhere since that position, as far as it can tell
    boolean fresh;                             // the last one that came in said something about where the phone is
    boolean alert;                             // my own SOS is on: battery doesn't matter now
    boolean feels;                             // there is a motion sensor, which would have said if it had been picked up
    boolean touched = true;                    // it doesn't lie as it did when it last knew where it was
    boolean anchored;                          // it is still connected to the same wifi as then
    double lat, lon;                           // the position to report
    float acc;

    private Base base;                         // where it stands, or stood until satellites saw it leave (`left`)
    private boolean left;
    private Base before;                       // where satellites had it, until wifi alone said otherwise
    private Base next = new Base();            // where it may be about to settle
    private double hereLat, hereLon, here;     // the middle of everything satellites have said since it began to look, and how much that is worth
    private float hereAcc;
    private int near, away, back;              // positions in a row that agree with the base, or not, or with the one before
    private long nearAt, awayAt, backAt;
    private double spotLat, spotLon, sentLat, sentLon;
    private long spotAt, sentAt, heardAt, doubtAt, skyAt;
    private final double[] strayLat = new double[3], strayLon = new double[3];
    private int strays;                        // places in a row that wifi has named while it looked, all of them new
    private double oddLat, oddLon;             // the last place it named at rest that was not the base
    private long oddAt, oddFrom;
    private int odd;                           // how many times in a row
    boolean hunch;                             // it looks although nothing has touched it: satellites may say that it is elsewhere, wifi alone may not
    private double sayLat, sayLon, lastLat, lastLon;   // the place that wifi keeps naming just now, and its last words
    private float sayAcc;
    private int says;
    private long sayAt;

    /** A new position came in, from satellites (`sky`) or from wifi and cell towers. True if the group should hear about it. */
    boolean feed(double la, double lo, float a, boolean sky, long now) {
        fresh = true;
        if (sky) skyAt = now; else listen(la, lo, a, now);
        returned(la, lo, a, sky, now);
        if (standing()) { if (!atBase(la, lo, a, sky, now)) return fresh = false; } else if (!elsewhere(la, lo, a, sky, now)) return fresh = false;
        heardAt = now;
        if (!has) { has = true; spotLat = lat; spotLon = lon; spotAt = now; }

        double off = metres(lat, lon, spotLat, spotLon);
        if (off > Math.max(60, Math.min(acc, 150))) {
            if (!moving && off > Math.max(120, acc * 1.2)) moving = true;
            spotLat = lat; spotLon = lon; spotAt = now;
            next = new Base();
        }
        if (sky && a <= 50 && !standing()) next.learn(la, lo, 1 / Math.pow(Math.max(6, a), 2), a);
        rest(now);

        long quiet = now - sentAt;
        double moved = sentAt == 0 ? 1e9 : metres(lat, lon, sentLat, sentLon);
        return quiet >= (moving ? BEAT : 9 * 60000L) || (quiet >= 8000 && moved > Math.max(15, acc * 0.7));
    }

    private boolean standing() { return base != null && !left; }

    /** It stood somewhere. Does this still agree with that? False if it says nothing. */
    private boolean atBase(double la, double lo, float a, boolean sky, long now) {
        if (base.fits(la, lo, a, sky)) {
            if (!sky && sure && !touched && !moving) base.getUsed(la, lo);
            if (odd > 0 && sky && base.usual < 3 && metres(oddLat, oddLon, base.lat, base.lon) <= 120) base.called(oddLat, oddLon);
            else if (odd > 0) base.lie(oddLat, oddLon, oddAt);                   // so that was wrong
            odd = 0;
            if (near++ == 0) nearAt = now;
            away = strays = says = 0;
            sure = true;
            if (sky && moving) {                                                 // reported as it is, because it may be the first step
                double w = 1 / Math.pow(Math.max(6, a), 2);
                here += w; hereLat += (la - hereLat) * w / here; hereLon += (lo - hereLon) * w / here; hereAcc = a;
                lat = la; lon = lo; acc = a;
                if (base.weight == 0 && near >= 3) before = null;                // now satellites have been here as well
            } else stand();
            if (moving && !alert && near >= 3 && now - nearAt >= (sky ? CALM : base.weight > 0 ? 2 * CALM : SURE)) settle();
            return true;
        }
        if (!sky) return otherwise(la, lo, a, now);
        near = 0;
        if (away++ == 0) awayAt = now;
        if (!moving) stir(now);
        sure = true;
        lat = la; lon = lo; acc = a;
        if (away >= 3 && now - awayAt >= 8000) leave(la, lo, now);
        return true;
    }

    /** Wifi names a place that is not the base. */
    private boolean otherwise(double la, double lo, float a, long now) {
        double off = metres(la, lo, base.lat, base.lon);
        if (a > 300 && off <= 2 * a + 500) return false;                         // the next cell tower: that says nothing about the street
        if (moving) return (touched && stray(la, lo, a, now)) || insists(off, now);   // satellites are being asked already
        boolean still = sure && !touched;                                        // nothing has moved it since it knew where it was
        if (still && off <= 120 && base.usual < 3 && odd > 0) { base.called(la, lo); odd = 0; stand(); return true; }
        if (odd > 0 && metres(la, lo, oddLat, oddLon) >= Math.max(150, a)) odd = 0;
        if (odd == 0) oddFrom = now;
        oddLat = la; oddLon = lo; oddAt = now;
        boolean home = before != null && before.fits(la, lo, a, false), lie = base.lied(la, lo, a, now);
        if (++odd < (home ? 1 : still ? 6 : lie ? 2 : 1) || (still && !home && now - oddFrom < LONG)) {   // not worth a look yet
            if (!still || lie || odd != 1 || a > 100) return false;
            stir(now);                                                           // but perhaps it just lies as it did somewhere else. The sky will tell
            hunch = true;
            return false;
        }
        doubt(now);
        stir(now);
        listen(la, lo, a, now);
        return false;
    }

    // ───────── what wifi says ─────────

    /** Which place is it naming, and since when? The same guess word for word has not been measured again. */
    private void listen(double la, double lo, float a, long now) {
        if (says > 0 && la == lastLat && lo == lastLon) return;
        lastLat = la; lastLon = lo;
        if (says == 0 || metres(la, lo, sayLat, sayLon) > Math.max(40, 20 + a + sayAcc)) { says = 1; sayAt = now; sayLat = la; sayLon = lo; sayAcc = a; return; }
        double k = 1.0 / Math.min(++says, 20);
        sayLat += (la - sayLat) * k; sayLon += (lo - sayLon) * k; sayAcc += (a - sayAcc) * k;
    }

    /**
     * No satellite answers, and wifi goes on naming one place that is not the
     * base: then that is where the phone is. It takes longer around the corner,
     * where wifi is more often wrong; and longer still if nothing seems to have
     * touched the phone, if it is still connected to the same router, or if wifi
     * has been wrong about that very place before.
     */
    private boolean insists(double off, long now) {
        if (hunch && !touched) return false;
        boolean lie = base.lied(sayLat, sayLon, sayAcc, now) || (before != null && before.lied(sayLat, sayLon, sayAcc, now));
        long need = !touched || anchored || lie ? REST - 20000 : off >= FAR ? SOON : SURE;
        if (says < 4 || sayAcc > 60 || now - sayAt < need || now - skyAt < need || (off <= 120 && base.usual < 3)) return false;
        move(now);
        return true;
    }

    /** The base is where wifi says, until satellites know better. */
    private void move(long now) {
        if (standing() && base.weight > 0) before = base;
        else if (standing() && before != null) before.lie(base.lat, base.lon, now);   // the second place in a row without having been seen on the way
        base = new Base();
        left = false;
        base.lat = base.usualLat = sayLat; base.lon = base.usualLon = sayLon;
        base.usual = says;
        base.acc = Math.max(40, sayAcc);
        base.since = sayAt;
        sure = true;
        near = 1; nearAt = now;                                                  // it goes on looking for a while, in case wifi changes its mind
        away = back = strays = odd = 0;
        here = hereLat = hereLon = 0;
        stand();
        spotLat = lat; spotLon = lon; spotAt = now;
        next = new Base();
    }

    /** For how many seconds has it been at a base that only wifi knows about? 0: satellites have measured it. */
    long held(long now) { return standing() && base.weight == 0 ? Math.max(1, (now - base.since) / 1000) : 0; }

    /** Wifi alone had said that it was somewhere else, or nothing could be heard for a while. Back where satellites had it? Then it has been there all the time. */
    private void returned(double la, double lo, float a, boolean sky, long now) {
        if (before == null || left || (base != null && base.weight > 0)) return;
        if (!before.fits(la, lo, a, sky)) { if (base == null || base.fits(la, lo, a, sky)) back = 0; return; }
        if (back++ == 0) backAt = now;
        if (base != null && (back < 3 || now - backAt < (sky ? 3000 : 30000))) return;
        if (base != null) before.lie(base.lat, base.lon, now);
        base = before;
        before = null;
        near = away = odd = back = 0;
    }

    /**
     * It looks, and no satellite answers: in a bag on the bus, or behind coated
     * glass. Then one new place after another, without ever coming back, is a way
     * too. One wrong place that wifi keeps to is not.
     */
    private boolean stray(double la, double lo, float a, long now) {
        for (int i = 0; i < Math.min(strays, 3); i++) if (metres(la, lo, strayLat[i], strayLon[i]) < Math.max(80, a * 0.6)) return false;
        strayLat[strays % 3] = la;
        strayLon[strays % 3] = lo;
        if (++strays < 3 || now - skyAt < 45000) return false;
        lat = la; lon = lo; acc = a;
        sure = true;
        leave(la, lo, now);
        return true;
    }

    // ───────── on the way, and standing somewhere ─────────

    private void leave(double la, double lo, long now) {
        left = true;
        before = null;
        odd = 0;
        next = new Base();
        spotLat = la; spotLon = lo; spotAt = now;
    }

    /** On its way, or there has been no satellite yet. False if this one is too vague to say anything. */
    private boolean elsewhere(double la, double lo, float a, boolean sky, long now) {
        // A vague fix that still fits the last sharp one says "same place", not "somewhere over there".
        boolean vague = has && a > 100 && a > acc * 2 && metres(la, lo, lat, lon) < a * 1.5;
        if (!vague) { lat = la; lon = lo; acc = a; sure = true; }
        if (!sky && says >= 4 && sayAcc <= 60 && now - sayAt >= 2 * CALM && now - skyAt >= 2 * CALM) move(now);   // indoors by now, and here to stay
        return sure;
    }

    private void stand() { lat = base.lat; lon = base.lon; acc = base.acc; }

    /** Satellites can go off. */
    private void settle() {
        if (hunch && odd > 0 && standing()) base.lie(oddLat, oddLon, oddAt);     // no satellite has confirmed it: one look is enough
        moving = hunch = false;
        near = away = 0;
        if (standing() && here > 0) base.learn(hereLat, hereLon, Math.min(here, 0.12), hereAcc);
        if (!standing() && next.weight > 0) { base = next; next = new Base(); left = false; before = null; }
        if (standing()) stand();
    }

    /** Standing around for a while, or nothing found for as long? Then GPS can go off. True if that just changed. */
    boolean rest(long now) {
        if (!moving || now - spotAt < (hunch && skyAt < spotAt ? SOON : REST)) return false;
        boolean there = (feels || hunch) && holds();                             // nothing has moved it since it knew where it was, however little it can see from there
        settle();
        if (now - heardAt >= REST && !there) {                                   // it gave up looking, which is not the same as standing still
            doubt(now);
            if (standing() && base.weight > 0) before = base;
            base = null;
            left = false;
            back = 0;
        }
        return true;
    }

    /** Look around properly: at the start, or because a friend is asking. */
    void stir(long now) { if (!moving) strays = says = 0; moving = true; hunch = false; spotAt = now; near = away = 0; here = hereLat = hereLon = 0; }

    /** The phone has moved, or nobody was looking for a while: the last position may be wrong until there is a new one. */
    void doubt(long now) { if (sure || doubtAt == 0) doubtAt = now; sure = false; }

    /** Nothing has moved it from the spot that it knows about, whether or not it is looking around just now. */
    boolean holds() { return standing() && sure && away == 0; }

    /** Does it know well enough where it stands to say so without asking again? */
    boolean firm() { return holds() && !moving; }

    /** How long there has been nothing to go by. */
    long lost(long now) { return sure ? 0 : now - doubtAt; }

    void sent(long now) { sentAt = now; sentLat = lat; sentLon = lon; }

    long silence(long now) { return sentAt == 0 ? Long.MAX_VALUE : now - sentAt; }

    // ───────── over a restart ─────────

    /** Its base, and what wifi says there. Stays on the phone, for as long as it reports to somebody. null: it has none. */
    String keep() {
        if (!standing()) return null;
        StringBuilder s = new StringBuilder().append(base.lat).append(' ').append(base.lon).append(' ').append(base.acc).append(' ').append(base.weight)
                .append(' ').append(base.usualLat).append(' ').append(base.usualLon).append(' ').append(base.usual);
        for (int i = 0; i < Math.min(base.lies, Base.LIES); i++) s.append(' ').append(base.lieLat[i]).append(' ').append(base.lieLon[i]);
        return s.toString();
    }

    /** Switched off and on again. Is it still where it was? It has to look; but it knows what wifi used to say there. */
    void recall(String kept, long now) {
        try {
            String[] p = kept.split(" ");
            double[] v = new double[p.length];
            for (int i = 0; i < p.length; i++) v[i] = Double.parseDouble(p[i]);
            Base b = new Base();
            b.lat = v[0]; b.lon = v[1]; b.acc = (float) v[2]; b.weight = v[3];
            b.usualLat = v[4]; b.usualLon = v[5]; b.usual = (int) v[6];
            for (int i = 7; i + 1 < v.length; i += 2) b.lie(v[i], v[i + 1], now);
            b.since = now;
            base = b;
            left = false;
        } catch (RuntimeException e) { /* an older version, or half a line: as if there had been nothing */ }
    }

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
