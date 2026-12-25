package android.os;

import java.util.HashMap;
import java.util.Map;

public final class Bundle {
    private final Map<String, Object> all = new HashMap<>();
    public void put(String key, Object v) { all.put(key, v); }
    public CharSequence getCharSequence(String key) { return (CharSequence) all.get(key); }
}
