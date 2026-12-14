package app.oitodoze.app812;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(UpdaterPlugin.class);
        registerPlugin(LocalRecordsPlugin.class);
        registerPlugin(SecretsPlugin.class);
        registerPlugin(SquarePlugin.class);
        registerPlugin(PlaybackPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // no native scrollbars / overscroll glow on the WebView (the web layer handles its own scrolling)
        android.webkit.WebView wv = getBridge() != null ? getBridge().getWebView() : null;
        if (wv != null) {
            wv.setVerticalScrollBarEnabled(false);
            wv.setHorizontalScrollBarEnabled(false);
            wv.setOverScrollMode(android.view.View.OVER_SCROLL_NEVER);
            // Respect the system font size, but cap it: beyond ~115% fixed-size glass controls break.
            float scale = getResources().getConfiguration().fontScale;
            wv.getSettings().setTextZoom(Math.round(Math.max(0.85f, Math.min(1.15f, scale)) * 100));
        }
    }
}
