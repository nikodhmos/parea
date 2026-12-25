package android.view;
import java.util.*;

public class View { public static final int VISIBLE = 0, GONE = 8, SYSTEM_UI_FLAG_LIGHT_STATUS_BAR = 1; public OnClickListener l; public int vis; public View(android.content.Context c) { } public interface OnClickListener { void onClick(View v); } public void setOnClickListener(OnClickListener l) { this.l = l; } public void setBackgroundColor(int c) { } public void setBackground(android.graphics.drawable.Drawable d) { } public void setPadding(int a, int b, int c, int d) { } public void setVisibility(int v) { vis = v; } public void setSystemUiVisibility(int v) { } }
