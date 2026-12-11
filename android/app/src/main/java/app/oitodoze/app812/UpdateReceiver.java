package app.oitodoze.app812;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import java.io.File;

/** After a self-update: drop the downloaded APK and reopen 812 (Android allows the relaunch where background starts are permitted). */
public class UpdateReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        if (!Intent.ACTION_MY_PACKAGE_REPLACED.equals(intent.getAction())) return;
        new File(new File(ctx.getCacheDir(), "updates"), "812-update.apk").delete();
        try {
            Intent launch = ctx.getPackageManager().getLaunchIntentForPackage(ctx.getPackageName());
            if (launch != null) {
                launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                ctx.startActivity(launch);
            }
        } catch (Exception ignored) {
            // blocked by background-start limits on newer Android: the installer's "Abrir" button covers it
        }
    }
}
