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
import org.json.JSONArray;

@CapacitorPlugin(name = "LocalRecords")
public class LocalRecordsPlugin extends Plugin {
    private static final Set<String> COLLECTIONS = new HashSet<>(Arrays.asList(
        "kit-history", "kit-favorites", "workouts", "routines", "parks", "skills", "cinema", "videos", "repos", "prompts", "pain"));
    private SQLiteOpenHelper helper;

    private SQLiteDatabase db() {
        if (helper == null) {
            helper = new SQLiteOpenHelper(getContext().getApplicationContext(), "812-records.db", null, 2) {
                @Override public void onCreate(SQLiteDatabase db) {
                    db.execSQL("CREATE TABLE schema_version (version INTEGER NOT NULL)");
                    db.execSQL("INSERT INTO schema_version VALUES (2)");
                    db.execSQL("CREATE TABLE records (collection TEXT NOT NULL, id TEXT NOT NULL, payload TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY(collection,id))");
                    db.execSQL("CREATE INDEX records_recent ON records(collection,updated DESC,id)");
                }
                @Override public void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion) {
                    if(oldVersion<2){ db.execSQL("CREATE TABLE IF NOT EXISTS schema_version (version INTEGER NOT NULL)");db.execSQL("INSERT INTO schema_version VALUES (2)"); }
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
    @PluginMethod public synchronized void restoreTraining(PluginCall call) {
        try {
            JSONObject data = call.getObject("data");
            if (data == null || data.length() != 5) throw new IllegalArgumentException();
            SQLiteDatabase d = db();
            d.beginTransaction();
            try {
                for (String table : Arrays.asList("workouts", "routines", "parks", "skills", "pain")) {
                    JSONArray rows = data.getJSONArray(table);
                    d.delete("records","collection=?",new String[]{table});
                    for (int i = 0; i < rows.length(); i++) {
                        JSONObject row = rows.getJSONObject(i);
                        String id = row.getString("id"), payload = row.getJSONObject("payload").toString();
                        if (!id.matches("[A-Za-z0-9_.:-]{1,128}") || payload.length()>262144) throw new IllegalArgumentException();
                        ContentValues v = new ContentValues();
                        v.put("collection",table); v.put("id",id);
                        v.put("updated",row.getLong("updated")); v.put("payload",payload);
                        d.insertOrThrow("records",null,v);
                    }
                }
                d.setTransactionSuccessful();
            } finally { d.endTransaction(); }
            call.resolve();
        } catch (Exception e) { call.reject("Falha ao importar treinos","RESTORE"); }
    }

    @PluginMethod public void refreshTraining(PluginCall call) {
        try {
            JSONArray titles = call.getArray("titles");
            if (titles == null || titles.length()!=7) throw new IllegalArgumentException();
            TrainingWidget.save(getContext(),titles,call.getInt("streak",0));
            call.resolve();
        } catch (Exception e) { call.reject("Widget indisponível","WIDGET"); }
    }

    private String engine;
    private boolean trigrams;
    private void ensureIndex(SQLiteDatabase d){
        if(engine!=null)return;
        boolean v5=probe(d,"fts5","");
        String module=v5?"fts5":"fts4";
        boolean tri=v5&&probe(d,"fts5",", tokenize='trigram'");
        d.beginTransaction();
        try{
            d.execSQL("CREATE TABLE IF NOT EXISTS search_keys (id INTEGER PRIMARY KEY, ref TEXT UNIQUE NOT NULL, stamp TEXT NOT NULL)");
            d.execSQL("CREATE VIRTUAL TABLE IF NOT EXISTS search_idx USING "+module+
                (v5?"(kind UNINDEXED, ref_id UNINDEXED, title, body, tags, image UNINDEXED, updated UNINDEXED, tokenize='unicode61 remove_diacritics 2', prefix='2 3')":
                "(kind,ref_id,title,body,tags,image,updated,notindexed=kind,notindexed=ref_id,notindexed=image,notindexed=updated,tokenize=unicode61 \"remove_diacritics=1\",prefix='2,3')"));
            if(tri)d.execSQL("CREATE VIRTUAL TABLE IF NOT EXISTS search_tri USING fts5(title,tokenize='trigram')");
            d.setTransactionSuccessful();
        }finally{d.endTransaction();}
        trigrams=tri;engine=module;
        android.util.Log.i("812Search","engine="+module+" trigram="+tri);
    }
    private void dropRow(SQLiteDatabase d,long id){
        d.execSQL("DELETE FROM search_idx WHERE rowid=?",new Object[]{id});
        if(trigrams)d.execSQL("DELETE FROM search_tri WHERE rowid=?",new Object[]{id});
    }
    @PluginMethod public synchronized void indexDocuments(PluginCall call){
        try{
            SQLiteDatabase d=db();ensureIndex(d);
            JSONArray docs=call.getArray("documents");
            if(docs==null||docs.length()>600)throw new IllegalArgumentException();
            d.beginTransaction();
            try{
                if(Boolean.TRUE.equals(call.getBoolean("begin",false))){
                    d.execSQL("CREATE TABLE IF NOT EXISTS search_seen (ref TEXT PRIMARY KEY)");
                    d.execSQL("DELETE FROM search_seen");
                }
                for(int i=0;i<docs.length();i++){
                    JSONObject row=docs.getJSONObject(i);
                    String ref=row.getString("id"),stamp=row.getString("stamp");
                    d.execSQL("INSERT OR IGNORE INTO search_seen VALUES(?)",new Object[]{ref});
                    long id=-1;
                    try(Cursor c=d.rawQuery("SELECT id,stamp FROM search_keys WHERE ref=?",new String[]{ref})){
                        if(c.moveToFirst()){
                            if(stamp.equals(c.getString(1)))continue;
                            id=c.getLong(0);
                        }
                    }
                    if(id>=0)dropRow(d,id);
                    ContentValues v=new ContentValues();v.put("ref",ref);v.put("stamp",stamp);
                    id=d.insertWithOnConflict("search_keys",null,v,SQLiteDatabase.CONFLICT_REPLACE);
                    if(id<0)throw new SQLiteException("index");
                    d.execSQL("INSERT INTO search_idx(rowid,kind,ref_id,title,body,tags,image,updated) VALUES(?,?,?,?,?,?,?,?)",
                       new Object[]{id,row.getString("kind"),ref,row.getString("title"),row.optString("body"),row.optString("tags"),row.optString("image"),stamp});
                    if(trigrams)d.execSQL("INSERT INTO search_tri(rowid,title) VALUES(?,?)",new Object[]{id,row.getString("title")});
                }
                if(Boolean.TRUE.equals(call.getBoolean("end",false))){
                    String missing="SELECT id FROM search_keys WHERE ref NOT IN (SELECT ref FROM search_seen)";
                    d.execSQL("DELETE FROM search_idx WHERE rowid IN ("+missing+")");
                    if(trigrams)d.execSQL("DELETE FROM search_tri WHERE rowid IN ("+missing+")");
                    d.execSQL("DELETE FROM search_keys WHERE id IN ("+missing+")");
                }
                d.setTransactionSuccessful();
            }finally{d.endTransaction();}
            call.resolve();
        }catch(Exception e){call.reject("Falha ao atualizar índice","INDEX");}
    }
    @PluginMethod public synchronized void lookup(PluginCall call){
        try{
            SQLiteDatabase d=db();ensureIndex(d);
            String q=call.getString("query","");
            if(!q.matches("[a-z0-9 ]{1,100}"))throw new IllegalArgumentException();
            String query=q.replace(" ","* ")+"*";
            String sql=engine.equals("fts5")?
              "SELECT ref_id,snippet(search_idx,3,'[',']','…',12),highlight(search_idx,2,'[',']') FROM search_idx WHERE search_idx MATCH ? ORDER BY bm25(search_idx,0,0,10,1,3,0,0) LIMIT 60":
              "SELECT ref_id,snippet(search_idx,'[',']','…',3,12),matchinfo(search_idx,'pcx') FROM search_idx WHERE search_idx MATCH ? ORDER BY length(title) LIMIT 100";
            JSArray ids=new JSArray();
            try(Cursor c=d.rawQuery(sql,new String[]{query})){
                while(c.moveToNext())ids.put(c.getString(0));
            }
            if(ids.length()<5&&trigrams&&q.length()>=4&&!q.contains(" ")){
                StringBuilder parts=new StringBuilder();
                for(int i=0;i+3<=q.length();i++){if(i>0)parts.append(" OR ");parts.append(q.substring(i,i+3));}
                try(Cursor c=d.rawQuery("SELECT k.ref FROM search_tri JOIN search_keys k ON k.id=search_tri.rowid WHERE search_tri MATCH ? ORDER BY rank LIMIT 30",new String[]{parts.toString()})){
                    while(c.moveToNext())ids.put(c.getString(0));
                }
            }
            JSObject out=new JSObject();out.put("ids",ids);call.resolve(out);
        }catch(Exception e){call.reject("Busca local indisponível","SEARCH");}
    }
}
