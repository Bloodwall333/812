package app.oitodoze.app812;

import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.AtomicFile;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

@CapacitorPlugin(name = "Secrets")
public class SecretsPlugin extends Plugin {
    private static final String ALIAS = "misanthropy.local.vault.v1";
    private static final int MAX = 65536;

    private String name(PluginCall call) {
        String name = call.getString("name");
        if (name == null || !name.matches("[A-Za-z0-9_-]{1,96}")) throw new IllegalArgumentException();
        return name;
    }
    private AtomicFile file(String name) throws Exception {
        File dir = new File(getContext().getNoBackupFilesDir(), "vault-v1");
        if (!dir.isDirectory() && !dir.mkdirs()) throw new java.io.IOException();
        return new AtomicFile(new File(dir, name + ".enc"));
    }
    private SecretKey key(boolean create) throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        if (store.containsAlias(ALIAS)) return (SecretKey)store.getKey(ALIAS, null);
        if (!create) throw new java.security.KeyStoreException();
        KeyGenerator gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        gen.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setKeySize(256).setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setRandomizedEncryptionRequired(true).build());
        return gen.generateKey();
    }
    private byte[] aad(String name) { return ("812:vault:1:" + name).getBytes(StandardCharsets.UTF_8); }

    @PluginMethod public synchronized void set(PluginCall call) {
        byte[] plain = null;
        FileOutputStream out = null;
        AtomicFile target = null;
        try {
            String name = name(call);
            String value = call.getString("value");
            if (value == null || value.length() > MAX) throw new IllegalArgumentException();
            plain = value.getBytes(StandardCharsets.UTF_8);
            if (plain.length > MAX) throw new IllegalArgumentException();
            target = file(name);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, key(true));
            cipher.updateAAD(aad(name));
            byte[] encrypted = cipher.doFinal(plain);
            byte[] iv = cipher.getIV();
            if (iv.length != 12) throw new java.security.GeneralSecurityException();
            byte[] record = ByteBuffer.allocate(1 + 12 + encrypted.length).put((byte)1).put(iv).put(encrypted).array();
            out = target.startWrite();
            out.write(record);
            target.finishWrite(out);
            out = null;
            call.resolve();
        } catch (Exception e) {
            if (out != null && target != null) target.failWrite(out);
            call.reject("Não foi possível guardar no cofre", "VAULT_WRITE");
        } finally { if (plain != null) java.util.Arrays.fill(plain, (byte)0); }
    }

    @PluginMethod public synchronized void get(PluginCall call) {
        byte[] plain = null;
        try {
            String name = name(call);
            AtomicFile target = file(name);
            JSObject result = new JSObject();
            if (!target.getBaseFile().exists() && !new File(target.getBaseFile().getPath() + ".bak").exists()) {
                result.put("found", false);
                call.resolve(result);
                return;
            }
            byte[] record = target.readFully();
            if (record.length < 29 || record.length > MAX + 29 || record[0] != 1) throw new java.security.GeneralSecurityException();
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, key(false), new GCMParameterSpec(128, record, 1, 12));
            cipher.updateAAD(aad(name));
            plain = cipher.doFinal(record, 13, record.length - 13);
            result.put("found", true);
            result.put("value", new String(plain, StandardCharsets.UTF_8));
            call.resolve(result);
        } catch (Exception e) { call.reject("Cofre indisponível ou registro inválido", "VAULT_READ"); }
        finally { if (plain != null) java.util.Arrays.fill(plain, (byte)0); }
    }

    @PluginMethod public synchronized void remove(PluginCall call) {
        try {
            file(name(call)).delete();
            call.resolve();
        } catch (Exception e) { call.reject("Não foi possível excluir do cofre", "VAULT_WRITE"); }
    }
}
