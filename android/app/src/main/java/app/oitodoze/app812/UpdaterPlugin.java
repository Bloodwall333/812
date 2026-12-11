package app.oitodoze.app812;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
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
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Arrays;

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
        Signature[] a = signers(archive), b = signers(self);
        if (a != null && a.length > 0 && b != null && b.length > 0) {
            if (!Arrays.equals(a, b)) throw new Exception("Assinatura diferente — atualização recusada");
        }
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
        Uri uri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", apk);
        Intent i = new Intent(Intent.ACTION_VIEW);
        i.setDataAndType(uri, "application/vnd.android.package-archive");
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        i.putExtra(Intent.EXTRA_NOT_UNKNOWN_SOURCE, true);
        i.putExtra(Intent.EXTRA_RETURN_RESULT, false);
        ctx.startActivity(i);
        r.put("status", "installing");
        call.resolve(r);
    }

    @PluginMethod
    public void clear(PluginCall call) {
        apkFile().delete();
        call.resolve();
    }
}
