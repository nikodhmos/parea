package android.widget;
import java.util.*;

public class TextView extends android.view.View { CharSequence t = ""; final android.content.Context c; public TextView(android.content.Context c) { super(c); this.c = c; } public final void setText(CharSequence s) { t = s == null ? "" : s; } public final void setText(int id) { t = c.getString(id); } public CharSequence getText() { return t; } public void setTextSize(float f) { } public void setTextColor(int c) { } public void setGravity(int g) { } public void setTypeface(android.graphics.Typeface t) { } public void setAllCaps(boolean b) { } public void setMinHeight(int h) { } }
