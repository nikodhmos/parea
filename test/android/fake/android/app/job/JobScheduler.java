package android.app.job;

import android.os.Rig;

public class JobScheduler {
    public static final int RESULT_FAILURE = 0, RESULT_SUCCESS = 1;
    public int schedule(JobInfo j) { if (j.every < 15 * 60000L || !j.kept) throw new IllegalArgumentException("not every so often, or not over a restart"); Rig.job = true; Rig.say("JOB on"); return RESULT_SUCCESS; }
    public void cancel(int id) { if (Rig.job) Rig.say("JOB off"); Rig.job = false; }
}
