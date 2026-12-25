package android.net;
import java.util.*;

public class ConnectivityManager { public static class NetworkCallback { public void onAvailable(Network n) { } } public void registerNetworkCallback(NetworkRequest r, NetworkCallback c) { android.os.Rig.net = c; } public void unregisterNetworkCallback(NetworkCallback c) { android.os.Rig.net = null; } }
