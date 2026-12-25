package android.os;

public class HandlerThread extends Thread {
    private Looper looper;
    public HandlerThread(String name) { super(name); }
    @Override public void start() { looper = new Looper(getName()); }
    public Looper getLooper() { return looper; }
    public boolean quit() { looper.quit(); return true; }
}
