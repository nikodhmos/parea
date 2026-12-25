package android.app.job;

import android.content.ComponentName;

public class JobInfo {
    final int id; long every; boolean kept;
    JobInfo(int id) { this.id = id; }
    public static final class Builder {
        private final JobInfo j;
        public Builder(int id, ComponentName c) { j = new JobInfo(id); }
        public Builder setPeriodic(long ms) { j.every = ms; return this; }
        public Builder setPersisted(boolean b) { j.kept = b; return this; }
        public JobInfo build() { return j; }
    }
}
