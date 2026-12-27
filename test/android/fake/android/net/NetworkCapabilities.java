package android.net;

public final class NetworkCapabilities {
    public static final int NET_CAPABILITY_INTERNET = 12, TRANSPORT_WIFI = 1;
    private final boolean wifi;
    NetworkCapabilities(boolean w) { wifi = w; }
    public boolean hasTransport(int t) { return wifi == (t == TRANSPORT_WIFI); }
}
