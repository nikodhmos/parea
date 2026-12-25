package android.os;

import java.util.*;

public class Handler {
    private final Looper looper;
    private final Map<Runnable, List<Object>> due = new HashMap<>();

    public Handler() { this(Looper.getMainLooper()); }
    public Handler(Looper l) { looper = l; }
    public final boolean post(Runnable r) { return looper.exec(r); }
    public final boolean postDelayed(final Runnable r, long ms) {
        if (ms <= 0) return post(r);
        synchronized (due) { due.computeIfAbsent(r, k -> new ArrayList<>()).add(Rig.after(ms, () -> looper.exec(r))); }
        return true;
    }
    public final void removeCallbacks(Runnable r) { synchronized (due) { List<Object> all = due.remove(r); if (all != null) for (Object d : all) Rig.off(d); } }
    public final void removeCallbacksAndMessages(Object o) { synchronized (due) { for (Runnable r : new ArrayList<>(due.keySet())) removeCallbacks(r); } }
}
