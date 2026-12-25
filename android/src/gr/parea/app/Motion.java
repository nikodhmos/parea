package gr.parea.app;

/** Decides when GPS is worth its battery, and which positions are worth sending. */
final class Motion {
    static final long REST = 4 * 60000L;       // this long around one spot counts as standing still
    static final long BEAT = 55000L;           // while moving, never silent for longer than this

    boolean moving = true;                     // starts awake, to get a first good position
    boolean has;
    boolean sure;                              // the phone has not gone anywhere since that position, as far as it can tell
    double lat, lon;                           // the position to report
    float acc;

    private double spotLat, spotLon, sentLat, sentLon;
    private long spotAt, sentAt, heardAt, doubtAt;

    /** A new position came in. True if the group should hear about it. */
    boolean feed(double la, double lo, float a, long now) {
        // A vague fix that still fits the last sharp one says "same place", not "somewhere over there".
        boolean vague = has && a > 100 && a > acc * 2 && metres(la, lo, lat, lon) < a * 1.5;
        if (!vague) { lat = la; lon = lo; acc = a; sure = true; }
        if (!sure) return false;                                                 // too vague to say that we are still there
        heardAt = now;
        if (!has) { has = true; spotLat = lat; spotLon = lon; spotAt = now; }

        double off = metres(lat, lon, spotLat, spotLon);
        if (off > Math.max(60, Math.min(acc, 150))) {
            if (!moving && off > Math.max(120, acc * 1.2)) moving = true;
            spotLat = lat; spotLon = lon; spotAt = now;
        }
        rest(now);

        long quiet = now - sentAt;
        double moved = sentAt == 0 ? 1e9 : metres(lat, lon, sentLat, sentLon);
        return quiet >= (moving ? BEAT : 9 * 60000L) || (quiet >= 8000 && moved > Math.max(15, acc * 0.7));
    }

    /** Standing around for a while, or nothing found for as long? Then GPS can go off. True if that just changed. */
    boolean rest(long now) {
        if (!moving || now - spotAt < REST) return false;
        moving = false;
        if (now - heardAt >= REST) doubt(now);                                   // it gave up looking, which is not the same as standing still
        return true;
    }

    /** Look around properly: at the start, or because a friend is asking. */
    void stir(long now) { moving = true; spotAt = now; }

    /** The phone has moved, or nobody was looking for a while: the last position may be wrong until there is a new one. */
    void doubt(long now) { if (sure || doubtAt == 0) doubtAt = now; sure = false; }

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
