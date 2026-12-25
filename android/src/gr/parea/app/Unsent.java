package gr.parea.app;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.OutputStreamWriter;
import java.io.Writer;
import java.util.ArrayDeque;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;

/**
 * Positions that could not be sent, kept in a file until there is a connection,
 * so they survive a reboot too. Each one carries the time it was measured. Used
 * from one thread only.
 */
final class Unsent {
    private static final int MOST = 3000;                  // per group; about a day on the road
    private static final int BATCH = 100;

    private final File file;
    private final Map<String, ArrayDeque<String>> all = new HashMap<String, ArrayDeque<String>>();

    Unsent(File file) {
        this.file = file;
        try {
            BufferedReader in = new BufferedReader(new InputStreamReader(new FileInputStream(file), "UTF-8"));
            for (String s; (s = in.readLine()) != null; ) {
                int tab = s.indexOf('\t');
                if (tab > 0 && s.endsWith("}")) queue(s.substring(0, tab)).add(s.substring(tab + 1));   // a line cut short by a crash is skipped
            }
            in.close();
        } catch (IOException e) { /* nothing was waiting */ }
    }

    private ArrayDeque<String> queue(String link) {
        ArrayDeque<String> q = all.get(link);
        if (q == null) all.put(link, q = new ArrayDeque<String>());
        return q;
    }

    boolean has(String link) { ArrayDeque<String> q = all.get(link); return q != null && !q.isEmpty(); }

    int size(String link) { return has(link) ? all.get(link).size() : 0; }

    void add(String link, String json) {
        ArrayDeque<String> q = queue(link);
        q.add(json);
        if (q.size() > MOST) { while (q.size() > MOST - 200) q.poll(); save(); }
        else write(link + "\t" + json + "\n", true);
    }

    /** The oldest ones, as a JSON list. */
    String oldest(String link) {
        StringBuilder s = new StringBuilder("[");
        int n = 0;
        for (Iterator<String> i = queue(link).iterator(); i.hasNext() && n < BATCH; n++) s.append(n > 0 ? "," : "").append(i.next());
        return s.append(']').toString();
    }

    void sent(String link) {
        ArrayDeque<String> q = queue(link);
        for (int n = 0; n < BATCH && !q.isEmpty(); n++) q.poll();
        save();
    }

    void forget(String link) { if (all.remove(link) != null) save(); }

    private void save() {
        StringBuilder s = new StringBuilder();
        for (Map.Entry<String, ArrayDeque<String>> e : all.entrySet()) for (String json : e.getValue()) s.append(e.getKey()).append('\t').append(json).append('\n');
        if (s.length() == 0) { file.delete(); return; }
        write(s.toString(), false);
    }

    private void write(String text, boolean append) {
        try {
            Writer out = new OutputStreamWriter(new FileOutputStream(file, append), "UTF-8");
            out.write(text);
            out.close();
        } catch (IOException e) { /* no space: they stay in memory */ }
    }
}
