package gr.parea.app;

/** The private address of one group, and how this person shares there. */
final class Link {
    final String url, how, back;
    final long until;
    final String wish;                                     // what this person chose while there was no signal, or null when the server knows it
    final long wishUntil, wishAt;
    final boolean drive;                                   // this group may see how they drive

    /**
     * "address, tab, precise|approx|paused|hand, tab, paused until, tab, and then
     * precise|approx", and perhaps "tab, chosen at, tab, what, tab, until", and
     * after that perhaps "tab, drive".
     * Older versions stored only the address.
     */
    Link(String line) {
        String[] p = line.split("\t");
        url = p[0];
        how = p.length > 1 ? p[1] : "precise";
        until = number(p, 2);
        back = p.length > 3 ? p[3] : "precise";
        wishAt = number(p, 4);
        wish = wishAt > 0 && p.length > 5 && ("precise".equals(p[5]) || "approx".equals(p[5]) || "paused".equals(p[5])) ? p[5] : null;
        wishUntil = number(p, 6);
        drive = p.length > 7 && "drive".equals(p[7]);
    }

    private static long number(String[] p, int i) { try { return p.length > i ? Long.parseLong(p[i]) : 0; } catch (NumberFormatException e) { return 0; } }

    /** What this group may know at this moment. A timed pause ends by itself, and so does "roughly, for an hour". */
    String now(long t) { return until <= 0 || until > t ? how : "paused".equals(how) ? back : "approx".equals(how) ? "precise" : how; }
}
