package android.net;
import java.util.*;

public class Uri { final String s; Uri(String s) { this.s = s; } public static Uri parse(String s) { return new Uri(s); } public String toString() { return s; } public String getScheme() { int i = s.indexOf(':'); return i < 0 ? null : s.substring(0, i); } public String getHost() { return java.net.URI.create(s).getHost(); } public String getPath() { return java.net.URI.create(s).getPath(); } public String getQueryParameter(String k) { return null; } }
