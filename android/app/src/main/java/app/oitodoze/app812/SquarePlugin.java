package app.oitodoze.app812;

import android.content.Intent;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;

@CapacitorPlugin(name="SquareMusic")
public class SquarePlugin extends Plugin {
    @PluginMethod public void open(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            try {
                Intent i = new Intent(getActivity(),dev.lelonio.square.ui.MainActivity.class);
                getActivity().startActivity(i);
                call.resolve();
            } catch (RuntimeException e) { call.reject("Não foi possível iniciar o Square",e); }
        });
    }

    @PluginMethod public void health(PluginCall call) {
        File[] reports = new File(getContext().getFilesDir(),"crashes").listFiles(
            (dir,name) -> name.matches("crash-[0-9]+[.]txt"));
        JSObject result = new JSObject();
        result.put("reports",reports == null ? 0 : reports.length);
        long last=0;
        if(reports!=null) for(File f:reports) last=Math.max(last,f.lastModified());
        result.put("last",last);
        android.content.SharedPreferences prefs = getContext().getSharedPreferences("player-health",0);
        org.json.JSONArray samples = new org.json.JSONArray();
        int next = prefs.getInt("next",0);
        for(int n=0; n<64; n++){
            String v=prefs.getString("sample"+((next+n)%64),null);
            if(v!=null && v.matches("[0-9]+:(playing|state|error):[0-9]+")) samples.put(v);
        }
        result.put("playback",samples);
        call.resolve(result);
    }
}
