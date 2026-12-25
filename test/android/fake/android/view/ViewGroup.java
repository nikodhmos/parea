package android.view;
import java.util.*;

public class ViewGroup extends View { public final List<View> kids = new ArrayList<>(); public ViewGroup(android.content.Context c) { super(c); } public void addView(View v, LayoutParams p) { kids.add(v); } public static class LayoutParams { public static final int MATCH_PARENT = -1, WRAP_CONTENT = -2; } public static class MarginLayoutParams extends LayoutParams { public int topMargin; } }
