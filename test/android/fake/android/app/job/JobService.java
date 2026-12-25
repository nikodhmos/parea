package android.app.job;

public abstract class JobService extends android.app.Service {
    public final android.os.IBinder onBind(android.content.Intent i) { return null; }
    public abstract boolean onStartJob(JobParameters p);
    public abstract boolean onStopJob(JobParameters p);
}
