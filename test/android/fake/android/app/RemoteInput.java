package android.app;

/** What somebody types into a notice comes back in the intent. */
public final class RemoteInput {
    public static final class Builder { public Builder(String key) { } public Builder setLabel(CharSequence t) { return this; } public RemoteInput build() { return new RemoteInput(); } }
    public static android.os.Bundle getResultsFromIntent(android.content.Intent i) { Object t = i.extras.get("typed"); if (t == null) return null; android.os.Bundle b = new android.os.Bundle(); b.put("text", t); return b; }
}
