package app.oitodoze.app812;

import android.content.Context;
import android.content.Intent;
import android.app.PendingIntent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.OutputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;

/** In-app updater: streams the release APK with progress, verifies package, version, signer and SHA-256, then hands it to the system installer. */
@CapacitorPlugin(name = "Updater")
public class UpdaterPlugin extends Plugin {
    private volatile boolean cancelled = false;
    private volatile Thread worker = null;

    private File apkFile() {
        File dir = new File(getContext().getCacheDir(), "updates");
        if (!dir.exists()) dir.mkdirs();
        return new File(dir, "812-update.apk");
    }

    @PluginMethod
    public void download(final PluginCall call) {
        final String url = call.getString("url");
        if (url == null || !url.startsWith("https://")) { call.reject("URL inválida"); return; }
        if (worker != null && worker.isAlive()) { call.reject("Download já em andamento"); return; }
        cancelled = false;
        worker = new Thread(() -> {
            File out = apkFile();
            HttpURLConnection con = null;
            try {
                String current = url;
                for (int hop = 0; ; hop++) {
                    con = (HttpURLConnection) new URL(current).openConnection();
                    con.setInstanceFollowRedirects(false);
                    con.setConnectTimeout(15000);
                    con.setReadTimeout(30000);
                    con.setRequestProperty("User-Agent", "app812-updater");
                    con.setRequestProperty("Accept", "application/octet-stream");
                    int code = con.getResponseCode();
                    if (code >= 300 && code < 400) {
                        String loc = con.getHeaderField("Location");
                        con.disconnect();
                        if (loc == null || hop > 6) throw new Exception("Redirecionamento inválido");
                        current = new URL(new URL(current), loc).toString();
                        if (!current.startsWith("https://")) throw new Exception("Redirecionamento inseguro");
                        continue;
                    }
                    if (code != 200) throw new Exception("HTTP " + code);
                    break;
                }
                long total = con.getContentLengthLong();
                MessageDigest sha = MessageDigest.getInstance("SHA-256");
                long loaded = 0, lastEmit = 0;
                try (InputStream in = con.getInputStream(); FileOutputStream fos = new FileOutputStream(out)) {
                    byte[] buf = new byte[64 * 1024];
                    int n;
                    while ((n = in.read(buf)) != -1) {
                        if (cancelled) throw new InterruptedException("cancelado");
                        fos.write(buf, 0, n);
                        sha.update(buf, 0, n);
                        loaded += n;
                        long now = System.currentTimeMillis();
                        if (now - lastEmit > 80) {
                            lastEmit = now;
                            JSObject p = new JSObject();
                            p.put("loaded", loaded);
                            p.put("total", total);
                            notifyListeners("progress", p);
                        }
                    }
                    fos.getFD().sync();
                }
                if (total > 0 && loaded != total) throw new Exception("Download incompleto");
                JSObject p = new JSObject();
                p.put("loaded", loaded);
                p.put("total", total > 0 ? total : loaded);
                notifyListeners("progress", p);

                verify(out);
                JSObject r = new JSObject();
                r.put("sha256", hex(sha.digest()));
                r.put("size", loaded);
                call.resolve(r);
            } catch (InterruptedException e) {
                out.delete();
                call.reject("cancelado", "CANCELLED");
            } catch (Exception e) {
                out.delete();
                call.reject(e.getMessage() == null ? "Falha no download" : e.getMessage());
            } finally {
                if (con != null) con.disconnect();
            }
        });
        worker.start();
    }

    /** Same package, newer version, same signing certificate as the installed app. */
    @SuppressWarnings("deprecation")
    private void verify(File apk) throws Exception {
        Context ctx = getContext();
        PackageManager pm = ctx.getPackageManager();
        int flags = Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
        PackageInfo archive = pm.getPackageArchiveInfo(apk.getAbsolutePath(), flags);
        if (archive == null) throw new Exception("APK corrompido");
        if (!ctx.getPackageName().equals(archive.packageName)) throw new Exception("Pacote diferente do 812");
        PackageInfo self = pm.getPackageInfo(ctx.getPackageName(), flags);
        long newCode = Build.VERSION.SDK_INT >= 28 ? archive.getLongVersionCode() : archive.versionCode;
        long curCode = Build.VERSION.SDK_INT >= 28 ? self.getLongVersionCode() : self.versionCode;
        if (newCode <= curCode) throw new Exception("Versão não é mais nova");
        // Strict: an APK whose signer cannot be read is refused too (before, it skipped the check).
        Signature[] a = signers(archive), b = signers(self);
        if (a == null || a.length == 0) throw new Exception("APK sem assinatura legível");
        if (b == null || b.length == 0) throw new Exception("Não foi possível ler a assinatura instalada");
        if (!sameSigner(a, b)) throw new Exception("Assinatura diferente — atualização recusada");
    }

    /** The new APK's current signer must be one the installed app already trusts (covers key rotation history). */
    private static boolean sameSigner(Signature[] incoming, Signature[] installed) {
        for (Signature s : incoming) for (Signature t : installed) if (s.equals(t)) return true;
        return false;
    }

    @SuppressWarnings("deprecation")
    private static Signature[] signers(PackageInfo info) {
        if (Build.VERSION.SDK_INT >= 28) {
            if (info.signingInfo == null) return null;
            return info.signingInfo.hasMultipleSigners() ? info.signingInfo.getApkContentsSigners() : info.signingInfo.getSigningCertificateHistory();
        }
        return info.signatures;
    }

    private static String hex(byte[] d) {
        StringBuilder sb = new StringBuilder();
        for (byte x : d) sb.append(String.format("%02x", x));
        return sb.toString();
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        cancelled = true;
        call.resolve();
    }

    @PluginMethod
    public void canInstall(PluginCall call) {
        JSObject r = new JSObject();
        r.put("value", Build.VERSION.SDK_INT < 26 || getContext().getPackageManager().canRequestPackageInstalls());
        call.resolve(r);
    }

    static volatile UpdaterPlugin instance;

    @Override
    public void load() { instance = this; }

    /** Opens the system install confirmation from the app's own activity. */
    static boolean showConfirm(Intent confirm) {
        UpdaterPlugin p = instance;
        if (p == null || p.getActivity() == null) return false;
        final android.app.Activity a = p.getActivity();
        a.runOnUiThread(() -> {
            try { a.startActivity(confirm); }
            catch (Exception e) {
                confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                try { a.getApplicationContext().startActivity(confirm); } catch (Exception ignored) { }
            }
        });
        return true;
    }

    /** Called by InstallStatusReceiver with the system installer's verdict. */
    static void emitStatus(String status, String message) {
        UpdaterPlugin p = instance;
        if (p == null) return;
        JSObject o = new JSObject();
        o.put("status", status);
        if (message != null) o.put("message", message);
        p.notifyListeners("status", o);
    }

    /**
     * Session install. On Android 12+ a self-update needs no confirmation screen
     * (USER_ACTION_NOT_REQUIRED + UPDATE_PACKAGES_WITHOUT_USER_ACTION): the app is replaced in place
     * and UpdateReceiver brings it back. Older systems show the usual confirmation.
     */
    @PluginMethod
    public void install(PluginCall call) {
        Context ctx = getContext();
        File apk = apkFile();
        if (!apk.exists()) { call.reject("Nenhum download pronto"); return; }
        JSObject r = new JSObject();
        if (Build.VERSION.SDK_INT >= 26 && !ctx.getPackageManager().canRequestPackageInstalls()) {
            Intent s = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + ctx.getPackageName()));
            s.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(s);
            r.put("status", "permission");
            call.resolve(r);
            return;
        }
        try {
            PackageInstaller pi = ctx.getPackageManager().getPackageInstaller();
            PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
            params.setAppPackageName(ctx.getPackageName());
            params.setSize(apk.length());
            if (Build.VERSION.SDK_INT >= 26) params.setInstallReason(PackageManager.INSTALL_REASON_USER);
            if (Build.VERSION.SDK_INT >= 31) params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
            int id = pi.createSession(params);
            PackageInstaller.Session session = pi.openSession(id);
            boolean committed = false;
            try {
                try (OutputStream o = session.openWrite("812.apk", 0, apk.length()); InputStream in = new FileInputStream(apk)) {
                    byte[] buf = new byte[64 * 1024];
                    int n;
                    while ((n = in.read(buf)) != -1) o.write(buf, 0, n);
                    session.fsync(o);
                }
                Intent cb = new Intent(ctx, InstallStatusReceiver.class);
                int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
                PendingIntent pending = PendingIntent.getBroadcast(ctx, id, cb, flags);
                session.commit(pending.getIntentSender());
                committed = true;
            } finally {
                // a half-written session would otherwise linger in the system installer
                if (!committed) { try { session.abandon(); } catch (Exception ignored) { } }
                session.close();
            }
            r.put("status", "installing");
            call.resolve(r);
        } catch (Exception e) {
            // last resort: classic installer screen
            try {
                Uri uri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", apk);
                Intent i = new Intent(Intent.ACTION_VIEW);
                i.setDataAndType(uri, "application/vnd.android.package-archive");
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(i);
                r.put("status", "installing");
                call.resolve(r);
            } catch (Exception e2) {
                call.reject(e2.getMessage() == null ? "Não foi possível instalar" : e2.getMessage());
            }
        }
    }

    @PluginMethod
    public void clear(PluginCall call) {
        apkFile().delete();
        call.resolve();
    }
}
