package gr.parea.app;

/** The private address of one group, and how this person shares there. */
final class Link {
    final String url, how, back;
    final long until;

    /** "address, tab, precise|approx|paused|hand, tab, paused until, tab, and then precise|approx". Older versions stored only the address. */
    Link(String line) {
        String[] p = line.split("\t");
        url = p[0];
        how = p.length > 1 ? p[1] : "precise";
        long t = 0;
        try { if (p.length > 2) t = Long.parseLong(p[2]); } catch (NumberFormatException e) { /* until switched on again */ }
        until = t;
        back = p.length > 3 ? p[3] : "precise";
    }

    /** What this group may know at this moment. A timed pause ends by itself. */
    String now(long t) { return "paused".equals(how) && until > 0 && until <= t ? back : how; }
}
