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

    @PluginMethod public void officialVideo(PluginCall call) {
        String id = call.getString("id");
        if (id == null || !id.matches("[a-zA-Z0-9_-]{11}")) {
            call.reject("Vídeo inválido");
            return;
        }
        getActivity().runOnUiThread(() -> {
            try {
                Intent video = new Intent(getActivity(), YouTubePlayerActivity.class);
                video.putExtra("video", id);
                video.putExtra("title",call.getString("title"));
                getActivity().startActivity(video);
                call.resolve();
            } catch (android.content.ActivityNotFoundException | SecurityException unavailable) {
                call.reject("Não foi possível abrir o player interno");
            }
        });
    }

    @PluginMethod public void videos(PluginCall call) {
        String id = call.getString("video");
        if (id != null && !id.matches("[a-zA-Z0-9_-]{11}")) {
            call.reject("Vídeo inválido");
            return;
        }
        getActivity().runOnUiThread(() -> {
            try {
                Intent intent = new Intent(getActivity(), dev.lelonio.square.ui.VideoActivity.class);
                if (id != null) intent.putExtra("video", id);
                String topic=call.getString("topic");
                if(topic!=null && topic.length()<=160) intent.putExtra("topic",topic);
                getActivity().startActivity(intent);
                call.resolve();
            } catch (RuntimeException e) { call.reject("Não foi possível abrir Vídeos", e); }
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
