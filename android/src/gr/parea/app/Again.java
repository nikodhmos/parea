package gr.parea.app;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;

/**
 * A second way back, in case the alarm gets lost: Android keeps a list of jobs
 * of its own, also over a restart, and comes by about every quarter of an hour.
 */
public final class Again extends JobService {
    private static final int JOB = 7;
    private static volatile boolean set;

    @Override public boolean onStartJob(JobParameters p) { Boot.second(this); return false; }
    @Override public boolean onStopJob(JobParameters p) { return false; }

    static void arm(Context c, boolean on) {
        if (set == on && on) return;
        JobScheduler s = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (s == null) return;
        try {
            if (!on) { s.cancel(JOB); set = false; return; }
            set = s.schedule(new JobInfo.Builder(JOB, new ComponentName(c, Again.class)).setPeriodic(15 * 60000L).setPersisted(true).build()) == JobScheduler.RESULT_SUCCESS;
        } catch (RuntimeException e) { /* this Android doesn't let us: there is still the alarm */ }
    }
}
