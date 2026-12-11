package app.oitodoze.app812;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import java.io.File;

/**
 * After a self-update Android kills the old process and delivers MY_PACKAGE_REPLACED to the new one.
 * 1) direct relaunch (allowed on older Android);  2) an alarm-clock PendingIntent one second later,
 * which the system may start from the background on newer Android. If both are blocked, the icon opens it.
 */
public class UpdateReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        if (!Intent.ACTION_MY_PACKAGE_REPLACED.equals(intent.getAction())) return;
        new File(new File(ctx.getCacheDir(), "updates"), "812-update.apk").delete();
        Intent launch = ctx.getPackageManager().getLaunchIntentForPackage(ctx.getPackageName());
        if (launch == null) return;
        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        try { ctx.startActivity(launch); } catch (Exception ignored) { }
        try {
            AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            if (Build.VERSION.SDK_INT >= 31 && !am.canScheduleExactAlarms()) return;
            PendingIntent pi = PendingIntent.getActivity(ctx, 812, launch,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            am.setAlarmClock(new AlarmManager.AlarmClockInfo(System.currentTimeMillis() + 900, pi), pi);
        } catch (Exception ignored) { }
    }
}
