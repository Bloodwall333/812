package app.oitodoze.app812;

import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/** JS side of PlaybackService: set what is playing, stop it, and receive lock-screen buttons as "button" events. */
@CapacitorPlugin(name = "Playback")
public class PlaybackPlugin extends Plugin {
    static PlaybackPlugin self;
    @Override public void load() { self = this; }

    static void emit(String b) {
        if (self == null) return;
        JSObject o = new JSObject();
        o.put("action", b);
        self.notifyListeners("button", o);
    }

    @PluginMethod
    public void update(PluginCall call) {
        final String title = call.getString("title", ""), artist = call.getString("artist", ""), artUrl = call.getString("art");
        final boolean playing = call.getBoolean("playing", false);
        final long pos = (long) (call.getDouble("position", 0.0) * 1000), dur = (long) (call.getDouble("duration", 0.0) * 1000);
        new Thread(() -> {
            Bitmap art = null;
            PlaybackService s = PlaybackService.self;
            boolean sameArt = s != null && s.art != null && title.equals(s.title);
            if (sameArt) art = s.art;
            else if (artUrl != null) {
                try {
                    HttpURLConnection c = (HttpURLConnection) new URL(artUrl).openConnection();
                    c.setConnectTimeout(6000); c.setReadTimeout(6000);
                    try (InputStream in = c.getInputStream()) { art = BitmapFactory.decodeStream(in); }
                } catch (Exception ignored) { }
            }
            final Bitmap a = art;
            getActivity().runOnUiThread(() -> {
                PlaybackService sv = PlaybackService.self;
                if (sv == null) {
                    ContextCompat.startForegroundService(getContext(), new Intent(getContext(), PlaybackService.class));
                    // the service applies the state once it exists
                    new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(() -> apply(title, artist, a, playing, pos, dur), 150);
                } else apply(title, artist, a, playing, pos, dur);
            });
        }).start();
        call.resolve();
    }

    private void apply(String t, String ar, Bitmap a, boolean p, long pos, long dur) {
        PlaybackService s = PlaybackService.self;
        if (s == null) return;
        s.title = t; s.artist = ar; s.art = a; s.playing = p; s.pos = pos; s.dur = dur;
        s.update();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        getContext().stopService(new Intent(getContext(), PlaybackService.class));
        call.resolve();
    }
}
