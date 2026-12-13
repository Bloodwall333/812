package app.oitodoze.app812;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.os.Build;

/** Result of the PackageInstaller session. Shows the system confirmation when Android asks for it. */
public class InstallStatusReceiver extends BroadcastReceiver {
    @Override
    @SuppressWarnings("deprecation")
    public void onReceive(Context ctx, Intent intent) {
        int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent confirm = Build.VERSION.SDK_INT >= 33
                ? intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent.class)
                : intent.getParcelableExtra(Intent.EXTRA_INTENT);
            // From the visible activity first: a start from this receiver's context can be blocked by
            // Android's background-activity rules, which made the first tap end in an error.
            if (confirm != null && !UpdaterPlugin.showConfirm(confirm)) {
                confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                try { ctx.startActivity(confirm); } catch (Exception ignored) { }
            }
            UpdaterPlugin.emitStatus("confirm", null);
        } else if (status == PackageInstaller.STATUS_SUCCESS) {
            UpdaterPlugin.emitStatus("success", null);
        } else {
            String msg = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
            UpdaterPlugin.emitStatus(status == PackageInstaller.STATUS_FAILURE_ABORTED ? "aborted" : "failure", msg);
        }
    }
}
