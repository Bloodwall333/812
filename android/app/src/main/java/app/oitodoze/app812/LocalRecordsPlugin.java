package app.oitodoze.app812;

import android.content.ContentValues;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteException;
import android.database.sqlite.SQLiteOpenHelper;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import org.json.JSONObject;

@CapacitorPlugin(name = "LocalRecords")
public class LocalRecordsPlugin extends Plugin {
    private static final Set<String> COLLECTIONS = new HashSet<>(Arrays.asList(
        "kit-history", "kit-favorites", "workouts", "routines", "parks", "skills", "cinema", "videos", "repos", "prompts", "pain"));
    private SQLiteOpenHelper helper;

    private SQLiteDatabase db() {
        if (helper == null) {
            helper = new SQLiteOpenHelper(getContext().getApplicationContext(), "812-records.db", null, 1) {
                @Override public void onCreate(SQLiteDatabase db) {
                    db.execSQL("CREATE TABLE records (collection TEXT NOT NULL, id TEXT NOT NULL, payload TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY(collection,id))");
                    db.execSQL("CREATE INDEX records_recent ON records(collection,updated DESC,id)");
                }
                @Override public void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion) {
                    throw new SQLiteException("Migração não disponível");
                }
            };
            helper.setWriteAheadLoggingEnabled(true);
        }
        return helper.getWritableDatabase();
    }

    private String collection(PluginCall call) {
        String name = call.getString("collection");
        if (!COLLECTIONS.contains(name)) throw new IllegalArgumentException();
        return name;
    }
    private String id(PluginCall call) {
        String id = call.getString("id");
        if (id == null || !id.matches("[A-Za-z0-9_.:-]{1,128}")) throw new IllegalArgumentException();
        return id;
    }
    private boolean probe(SQLiteDatabase db, String module, String options) {
        db.beginTransactionNonExclusive();
        try {
            db.execSQL("CREATE VIRTUAL TABLE temp.fts_probe USING " + module + "(body" + options + ")");
            db.execSQL("INSERT INTO temp.fts_probe(body) VALUES ('misanthropy')");
            try (Cursor c = db.rawQuery("SELECT count(*) FROM temp.fts_probe WHERE body MATCH ?", new String[]{"misanthropy"})) {
                return c.moveToFirst() && c.getInt(0) == 1;
            }
        } catch (SQLiteException e) { return false; }
        finally { try { db.execSQL("DROP TABLE IF EXISTS temp.fts_probe"); } finally { db.endTransaction(); } }
    }

    @PluginMethod public synchronized void capabilities(PluginCall call) {
        try {
            SQLiteDatabase d = db();
            JSObject result = new JSObject();
            try (Cursor c = d.rawQuery("SELECT sqlite_version()", null)) {
                if (c.moveToFirst()) result.put("version", c.getString(0));
            }
            result.put("fts5", probe(d, "fts5", ""));
            result.put("fts4", probe(d, "fts4", ""));
            result.put("trigram", probe(d, "fts5", ", tokenize='trigram'"));
            call.resolve(result);
        } catch (Exception e) { call.reject("Banco local indisponível", "DB_ERROR"); }
    }
    @PluginMethod public synchronized void put(PluginCall call) {
        try {
            String payload = call.getString("payload");
            if (payload == null || payload.length() > 262144) throw new IllegalArgumentException();
            new JSONObject(payload);
            ContentValues values = new ContentValues();
            values.put("collection", collection(call));
            values.put("id", id(call));
            values.put("payload", payload);
            values.put("updated", System.currentTimeMillis());
            if (db().insertWithOnConflict("records", null, values, SQLiteDatabase.CONFLICT_REPLACE) == -1) throw new SQLiteException("Falha ao gravar");
            call.resolve();
        } catch (Exception e) { call.reject("Não foi possível salvar o registro", "DB_WRITE"); }
    }
    @PluginMethod public synchronized void list(PluginCall call) {
        try {
            int limit = Math.max(1, Math.min(100, call.getInt("limit", 50)));
            int offset = Math.max(0, call.getInt("offset", 0));
            JSArray rows = new JSArray();
            try (Cursor c = db().query("records", new String[]{"id","payload","updated"}, "collection=?", new String[]{collection(call)}, null, null, "updated DESC,id ASC", limit + " OFFSET " + offset)) {
                while (c.moveToNext()) {
                    JSObject row = new JSObject();
                    row.put("id", c.getString(0));
                    row.put("payload", c.getString(1));
                    row.put("updated", c.getLong(2));
                    rows.put(row);
                }
            }
            JSObject result = new JSObject();
            result.put("rows", rows);
            call.resolve(result);
        } catch (Exception e) { call.reject("Não foi possível ler os registros", "DB_READ"); }
    }
    @PluginMethod public synchronized void remove(PluginCall call) {
        try {
            db().delete("records", "collection=? AND id=?", new String[]{collection(call), id(call)});
            call.resolve();
        } catch (Exception e) { call.reject("Não foi possível excluir o registro", "DB_WRITE"); }
    }
    @PluginMethod public synchronized void clear(PluginCall call) {
        try {
            db().delete("records", "collection=?", new String[]{collection(call)});
            call.resolve();
        } catch (Exception e) { call.reject("Não foi possível limpar os registros", "DB_WRITE"); }
    }
}
