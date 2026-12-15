package app.oitodoze.app812;

import android.content.Intent;
import android.app.PictureInPictureParams;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.os.Build;
import android.os.PowerManager;
import android.util.Rational;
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
import android.webkit.WebResourceError;
import android.util.Log;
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
    private boolean videoPlaying;
    private boolean sampling;
    private boolean stopped;
    private boolean resumed;
    private boolean pipAvailable(){return Build.VERSION.SDK_INT>=26&&getPackageManager().hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE);}
    private boolean inPip(){return Build.VERSION.SDK_INT>=26&&isInPictureInPictureMode();}
    private boolean interactive(){PowerManager power=(PowerManager)getSystemService(POWER_SERVICE);return power!=null&&power.isInteractive();}
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable sample = new Runnable() {
        @Override public void run() { if(!sampling)return;savePosition(false); handler.postDelayed(this, 1500); }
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
        // Keep default WebView Media Integrity configuration and genuine app identity.
        android.content.pm.PackageInfo provider=WebView.getCurrentWebViewPackage();
        Log.i("812Player","WebView="+(provider==null?"unknown":provider.packageName+" "+provider.versionName)+" Android="+Build.VERSION.SDK_INT);

        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if(!request.isForMainFrame()) return false;
                Uri url=request.getUrl();
                if(request.hasGesture()&&"app812-player".equals(url.getScheme())) {
                    String action=url.getHost();
                    if("back".equals(action)) finish();
                    else if("share".equals(action)) withCurrent(YouTubePlayerActivity.this::share);
                    else if("external".equals(action)) withCurrent(YouTubePlayerActivity.this::external);
                    else if("favorite".equals(action)) withCurrent(YouTubePlayerActivity.this::favorite);
                    else if("play".equals(action)) play(url.getQueryParameter("id"));
                    else if("pip".equals(action)) enterPip();
                    else if("link".equals(action)) link(url.getQueryParameter("url"));
                }
                return true; // No remote top-level navigation in the isolated WebView.
            }
            @Override public void onReceivedError(WebView view,WebResourceRequest request,WebResourceError error){
                if(request.isForMainFrame())Log.w("812Player","Main frame network error="+error.getErrorCode());
                super.onReceivedError(view,request,error);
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
                    .replace("__PIP_AVAILABLE__",String.valueOf(pipAvailable())).replace("__START__",String.valueOf(position)).replace("__FAVORITE__",String.valueOf(favorite)).replace("__TITLE__",TextUtils.htmlEncode(title));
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
    private void acceptState(String value){
        try{
            org.json.JSONObject state=new org.json.JSONObject(value);
            String id=state.optString("id");
            if(!id.matches("[A-Za-z0-9_-]{11}"))return;
            if(!id.equals(videoId)){
                videoId=id;lastPosition=-1;
                boolean saved=getSharedPreferences("youtube-favorites",MODE_PRIVATE).contains(id);
                if(web!=null)web.evaluateJavascript("typeof setFavorite===\'function\'&&setFavorite("+saved+")",null);
            }
            String title=state.optString("title","Vídeo do YouTube");
            videoTitle=title.length()>300?title.substring(0,300):title;
            videoPlaying=state.optBoolean("playing")&&state.optBoolean("visible")&&!stopped;
            double seconds=state.optDouble("position",Double.NaN);
            if(Double.isFinite(seconds)&&seconds>=0&&seconds<=86400&&(int)seconds!=lastPosition){
                lastPosition=(int)seconds;
                getSharedPreferences("youtube-resume",MODE_PRIVATE).edit().putInt(id,lastPosition).apply();
            }
        }catch(Exception ignored){videoPlaying=false;}
    }
    private void withCurrent(Runnable action){
        if(web==null)return;
        web.evaluateJavascript("typeof playerSnapshot==='function'?playerSnapshot():null",value->{acceptState(value);if(!isFinishing())action.run();});
    }
    private void savePosition(boolean pause){
        if(web==null)return;
        web.evaluateJavascript(pause?"typeof pauseAndSnapshot==='function'?pauseAndSnapshot():null":"typeof playerSnapshot==='function'?playerSnapshot():null",this::acceptState);
    }
    private void enterPip(){
        if(!pipAvailable()||!resumed||!interactive()||!videoPlaying||inPip()||isFinishing())return;
        // Only the visible official player, never a hidden audio service.
        try{
            if(full!=null)exitFull();
            enterPictureInPictureMode(new PictureInPictureParams.Builder().setAspectRatio(new Rational(16,9)).build());
        }catch(IllegalStateException|IllegalArgumentException ignored){}
    }
    @Override protected void onUserLeaveHint(){super.onUserLeaveHint();enterPip();}
    @Override public void onPictureInPictureModeChanged(boolean active,Configuration config){
        super.onPictureInPictureModeChanged(active,config);
        if(web!=null)web.evaluateJavascript("typeof setMiniPlayer==='function'&&setMiniPlayer("+active+")",null);
        if(!active&&!resumed)savePosition(true);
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
            videoPlaying=false;savePosition(true);startActivity(new Intent(Intent.ACTION_VIEW,uri));
        }catch(Exception ignored){Toast.makeText(this,"Não foi possível abrir o endereço.",Toast.LENGTH_SHORT).show();}
    }
    private void share(){
        videoPlaying=false;savePosition(true);
        Intent intent=new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT,"https://www.youtube.com/watch?v="+videoId);
        startActivity(Intent.createChooser(intent,"Compartilhar vídeo"));
    }
    private void external(){
        videoPlaying=false;savePosition(true);
        try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse("https://www.youtube.com/watch?v="+videoId)));}
        catch(Exception ignored){Toast.makeText(this,"YouTube indisponível.",Toast.LENGTH_SHORT).show();}
    }
    @Override protected void onResume(){super.onResume();stopped=false;resumed=true;sampling=true;if(web!=null)web.onResume();handler.removeCallbacks(sample);handler.postDelayed(sample,1000);}
    @Override protected void onPause(){
        resumed=false;
        // PiP remains visible. Locking the screen or hiding the player pauses it.
        if(!inPip()||!interactive()){sampling=false;handler.removeCallbacks(sample);savePosition(true);if(web!=null)web.onPause();}
        super.onPause();
    }
    @Override protected void onStop(){
        stopped=true;videoPlaying=false;sampling=false;handler.removeCallbacks(sample);
        savePosition(true);if(web!=null)web.onPause();
        super.onStop();
    }
    @Override protected void onDestroy(){
        sampling=false;handler.removeCallbacks(sample);
        if(full!=null)exitFull();
        if(web!=null){root.removeView(web);web.stopLoading();web.destroy();web=null;}
        super.onDestroy();
    }
}
