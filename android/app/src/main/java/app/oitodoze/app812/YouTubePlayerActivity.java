package app.oitodoze.app812;

import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.TextUtils;
import android.view.View;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import androidx.activity.OnBackPressedCallback;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

/** Isolated official iframe player. No Capacitor bridge or JavaScript interfaces are exposed. */
public final class YouTubePlayerActivity extends AppCompatActivity {
    private FrameLayout root;
    private WebView web;
    private View full;
    private WebChromeClient.CustomViewCallback fullCallback;
    private String videoId;
    private String videoTitle;
    private int lastPosition=-1;
    private int originalOrientation;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable sample = new Runnable() {
        @Override public void run() { savePosition(false); handler.postDelayed(this, 5000); }
    };

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        videoId = getIntent().getStringExtra("video");
        if (videoId == null || !videoId.matches("[A-Za-z0-9_-]{11}")) { finish(); return; }
        originalOrientation = getRequestedOrientation();
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        setContentView(root);
        ViewCompat.setOnApplyWindowInsetsListener(root, (view,insets) -> {
            androidx.core.graphics.Insets safe = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            if(full==null) view.setPadding(safe.left,safe.top,safe.right,safe.bottom);
            else view.setPadding(0,0,0,0);
            return insets;
        });
        getOnBackPressedDispatcher().addCallback(this,new OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() { if(full!=null) exitFull(); else finish(); }
        });
        web = new WebView(this);
        web.setBackgroundColor(Color.BLACK);
        WebSettings settings=web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setMediaPlaybackRequiresUserGesture(true);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if(!request.isForMainFrame()) return false;
                Uri url=request.getUrl();
                if(request.hasGesture()&&"app812-player".equals(url.getScheme())) {
                    String action=url.getHost();
                    if("back".equals(action)) finish();
                    else if("share".equals(action)) share();
                    else if("external".equals(action)) external();
                    else if("favorite".equals(action)) favorite();
                    else if("play".equals(action)) play(url.getQueryParameter("id"));
                    else if("link".equals(action)) link(url.getQueryParameter("url"));
                }
                return true; // No remote top-level navigation in the isolated WebView.
            }
            @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                root.removeView(view);
                view.destroy();
                web=null;
                Toast.makeText(YouTubePlayerActivity.this,"O player foi encerrado. Tente novamente.",Toast.LENGTH_SHORT).show();
                finish();
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public void onShowCustomView(View view,CustomViewCallback callback) {
                if(full!=null){callback.onCustomViewHidden();return;}
                full=view;fullCallback=callback;
                web.setVisibility(View.GONE);
                root.addView(view,new FrameLayout.LayoutParams(-1,-1));
                root.setPadding(0,0,0,0);
                setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
                WindowInsetsControllerCompat bars=WindowCompat.getInsetsController(getWindow(),root);
                bars.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                bars.hide(WindowInsetsCompat.Type.systemBars());
            }
            @Override public void onHideCustomView(){exitFull();}
        });
        root.addView(web,new FrameLayout.LayoutParams(-1,-1));
        try(InputStream stream=getAssets().open("youtube/player.html");ByteArrayOutputStream out=new ByteArrayOutputStream()){
            byte[] buffer=new byte[4096];int n;
            while((n=stream.read(buffer))!=-1)out.write(buffer,0,n);
            String title=getIntent().getStringExtra("title");
            if(title==null||title.trim().isEmpty())title="Vídeo do YouTube";
            if(title.length()>300)title=title.substring(0,300);
            videoTitle=title;
            int position=Math.max(0,getSharedPreferences("youtube-resume",MODE_PRIVATE).getInt(videoId,0));
            lastPosition=position;
            boolean favorite=getSharedPreferences("youtube-favorites",MODE_PRIVATE).contains(videoId);
            String html=new String(out.toByteArray(),StandardCharsets.UTF_8).replace("__VIDEO_ID__",videoId)
                    .replace("__START__",String.valueOf(position)).replace("__FAVORITE__",String.valueOf(favorite)).replace("__TITLE__",TextUtils.htmlEncode(title));
            // The app identifier as HTTPS base URL supplies the official YouTube Referer.
            web.loadDataWithBaseURL("https://"+getPackageName()+"/",html,"text/html","UTF-8",null);
        }catch(Exception unavailable){
            Toast.makeText(this,"Não foi possível abrir o player.",Toast.LENGTH_SHORT).show();finish();
        }
    }
    private void exitFull(){
        if(full==null)return;
        View old=full;full=null;
        root.removeView(old);
        if(web!=null)web.setVisibility(View.VISIBLE);
        setRequestedOrientation(originalOrientation);
        WindowCompat.getInsetsController(getWindow(),root).show(WindowInsetsCompat.Type.systemBars());
        ViewCompat.requestApplyInsets(root);
        WebChromeClient.CustomViewCallback callback=fullCallback;fullCallback=null;
        if(callback!=null)callback.onCustomViewHidden();
    }
    private void savePosition(boolean pause){
        if(web==null||videoId==null)return;
        web.evaluateJavascript(pause?"typeof pauseAndPosition==='function'?pauseAndPosition():null":"typeof currentPosition==='function'?currentPosition():null",value->{
            try{
                double seconds=Double.parseDouble(value);
                if(Double.isFinite(seconds)&&seconds>=0&&seconds<=86400&&(int)seconds!=lastPosition){lastPosition=(int)seconds;getSharedPreferences("youtube-resume",MODE_PRIVATE).edit().putInt(videoId,lastPosition).apply();}
            }catch(Exception ignored){}
        });
    }
    private void favorite(){
        android.content.SharedPreferences prefs=getSharedPreferences("youtube-favorites",MODE_PRIVATE);
        boolean saved=prefs.contains(videoId);
        if(saved)prefs.edit().remove(videoId).apply();
        else{
            if(prefs.getAll().size()>=200){Toast.makeText(this,"A lista atingiu 200 vídeos.",Toast.LENGTH_SHORT).show();return;}
            prefs.edit().putString(videoId,videoTitle==null?"Vídeo":videoTitle).apply();
        }
        if(web!=null)web.evaluateJavascript("typeof setFavorite==='function'&&setFavorite("+(!saved)+")",null);
    }
    private void play(String id){
        if(id==null||!id.matches("[A-Za-z0-9_-]{11}")||id.equals(videoId))return;
        Intent next=new Intent(this,YouTubePlayerActivity.class).putExtra("video",id);
        startActivity(next);finish();
    }
    private void link(String raw){
        if(raw==null||raw.length()>4096)return;
        try{
            Uri uri=Uri.parse(raw);
            if(!"https".equals(uri.getScheme())||uri.getHost()==null||uri.getUserInfo()!=null)return;
            // Ordinary external links require a deliberate tap. YouTube video links use play().
            startActivity(new Intent(Intent.ACTION_VIEW,uri));
        }catch(Exception ignored){Toast.makeText(this,"Não foi possível abrir o endereço.",Toast.LENGTH_SHORT).show();}
    }
    private void share(){
        Intent intent=new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT,"https://www.youtube.com/watch?v="+videoId);
        startActivity(Intent.createChooser(intent,"Compartilhar vídeo"));
    }
    private void external(){
        try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse("https://www.youtube.com/watch?v="+videoId)));}
        catch(Exception ignored){Toast.makeText(this,"YouTube indisponível.",Toast.LENGTH_SHORT).show();}
    }
    @Override protected void onResume(){super.onResume();if(web!=null)web.onResume();handler.removeCallbacks(sample);handler.postDelayed(sample,5000);}
    @Override protected void onPause(){
        handler.removeCallbacks(sample);
        // YouTube disallows hidden/background playback; pause on lock or when leaving the player.
        savePosition(true);
        if(web!=null)web.onPause();
        super.onPause();
    }
    @Override protected void onDestroy(){
        handler.removeCallbacks(sample);
        if(full!=null)exitFull();
        if(web!=null){root.removeView(web);web.stopLoading();web.destroy();web=null;}
        super.onDestroy();
    }
}
