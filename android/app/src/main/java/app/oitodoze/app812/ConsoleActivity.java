package app.oitodoze.app812;

import android.app.Activity;
import android.content.*;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.view.*;
import android.view.inputmethod.InputMethodManager;
import android.widget.*;
import com.termux.terminal.*;
import com.termux.view.*;
import java.io.File;
import java.io.InputStream;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;

public class ConsoleActivity extends Activity implements TerminalSessionClient, TerminalViewClient {
    TerminalView terminal;
    TerminalSession session;
    ImageView picture;
    LinearLayout panel;
    TextView status;
    int size=14;
    final ExecutorService images=Executors.newSingleThreadExecutor();
    int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
    TextView button(LinearLayout row,String text,Runnable action){
        TextView b=new TextView(this);
        b.setText(text);b.setTextColor(Color.WHITE);b.setTextSize(13);b.setGravity(Gravity.CENTER);
        GradientDrawable bg=new GradientDrawable();bg.setColor(0xbb202027);bg.setCornerRadius(dp(24));bg.setStroke(1,0x44ffffff);
        b.setBackground(bg);
        LinearLayout.LayoutParams params=new LinearLayout.LayoutParams(0,dp(44),1);
        params.setMargins(dp(2),dp(3),dp(2),dp(3));row.addView(b,params);
        b.setOnClickListener(v->action.run());return b;
    }
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        FrameLayout root=new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        picture=new ImageView(this);picture.setScaleType(ImageView.ScaleType.CENTER_CROP);
        picture.setAlpha(.36f);root.addView(picture,-1,-1);
        panel=new LinearLayout(this);panel.setOrientation(LinearLayout.VERTICAL);
        root.addView(panel,-1,-1);setContentView(root);
        panel.setOnApplyWindowInsetsListener((v,i)->{
            v.setPadding(dp(10),i.getSystemWindowInsetTop()+dp(6),dp(10),i.getSystemWindowInsetBottom()+dp(4));return i;});
        LinearLayout top=new LinearLayout(this);panel.addView(top,-1,-2);
        button(top,"Voltar",this::finish);
        button(top,"Wallpaper",()->startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("image/*").addCategory(Intent.CATEGORY_OPENABLE),1));
        button(top,"Remover",()->{save(null);picture.setImageDrawable(null);});
        status=new TextView(this);status.setTextColor(Color.WHITE);status.setTextSize(16);
        status.setGravity(Gravity.CENTER);panel.addView(status,-1,-2);
        status.setText("Termux  /  Shell Android\n\nOs comandos têm acesso aos dados e permissões do Misanthropy. Execute apenas comandos de confiança.\n\nSem ambiente pkg. Voltar encerra a sessão.");
        status.setPadding(dp(8),dp(24),dp(8),dp(24));
        LinearLayout start=new LinearLayout(this);panel.addView(start,-1,-2);
        button(start,"Iniciar sessão",()->{panel.removeView(start);launch();});
        String uri=getPreferences(0).getString("wall",null);if(uri!=null)load(Uri.parse(uri));
    }
    void save(Uri uri){
        String old=getPreferences(0).getString("wall",null);
        getPreferences(0).edit().putString("wall",uri==null?null:uri.toString()).apply();
        if(old!=null && !Uri.parse(old).equals(uri))try{getContentResolver().releasePersistableUriPermission(Uri.parse(old),1);}catch(SecurityException ignored){}
    }
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        if(result!=RESULT_OK || data==null || data.getData()==null)return;
        Uri u=data.getData();
        try{getContentResolver().takePersistableUriPermission(u,1);save(u);load(u);}
        catch(SecurityException e){Toast.makeText(this,"Escolha uma imagem local",Toast.LENGTH_SHORT).show();}
    }
    void load(Uri uri){
        images.execute(()->{
            try{
                BitmapFactory.Options o=new BitmapFactory.Options();o.inJustDecodeBounds=true;
                try(InputStream in=getContentResolver().openInputStream(uri)){BitmapFactory.decodeStream(in,null,o);}
                o.inJustDecodeBounds=false;o.inSampleSize=1;
                while(Math.max(o.outWidth,o.outHeight)/o.inSampleSize>2048)o.inSampleSize*=2;
                try(InputStream in=getContentResolver().openInputStream(uri)){
                    Bitmap b=BitmapFactory.decodeStream(in,null,o);
                    runOnUiThread(()->{if(!isDestroyed() && uri.toString().equals(getPreferences(0).getString("wall",null)))picture.setImageBitmap(b);});
                }
            }catch(Exception ignored){}
        });
    }
    void launch(){
        status.setText("Termux   /   Android sh");status.setPadding(0,dp(8),0,dp(8));
        terminal=new TerminalView(this,null);terminal.setTerminalViewClient(this);
        terminal.setTextSize(dp(size));terminal.setFocusableInTouchMode(true);
        panel.addView(terminal,new LinearLayout.LayoutParams(-1,0,1));
        File home=new File(getFilesDir(),"console");home.mkdirs();
        String[] env={"HOME="+home,"TMPDIR="+getCacheDir(),"PATH=/system/bin:/system/xbin","TERM=xterm-256color","LANG=C.UTF-8","ANDROID_ROOT=/system","ANDROID_DATA=/data"};
        session=new TerminalSession("/system/bin/sh",home.toString(),new String[]{"sh","-i"},env,3000,this);
        terminal.attachSession(session);
        LinearLayout keys=new LinearLayout(this);panel.addView(keys,-1,-2);
        String[] labels={"Esc","Tab","Ctrl C","↑","↓","←","→"};
        String[] seq={"\033","\t","\003","\033[A","\033[B","\033[D","\033[C"};
        for(int i=0;i<labels.length;i++){String code=seq[i];button(keys,labels[i],()->session.write(code));}
        terminal.post(()->onSingleTapUp(null));
    }
    @Override protected void onDestroy(){if(session!=null)session.finishIfRunning();images.shutdownNow();super.onDestroy();}
    @Override public void onTextChanged(TerminalSession changedSession){terminal.onScreenUpdated();}
    @Override public void onTitleChanged(TerminalSession changedSession){}
    @Override public void onSessionFinished(TerminalSession finishedSession){status.setText("Sessão encerrada");}
    @Override public void onCopyTextToClipboard(TerminalSession session, String text){getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("Terminal",text));}
    @Override public void onPasteTextFromClipboard(TerminalSession session){ClipData clip=getSystemService(ClipboardManager.class).getPrimaryClip();if(clip!=null && session.getEmulator()!=null)session.getEmulator().paste(clip.getItemAt(0).coerceToText(this).toString());}
    @Override public void onBell(TerminalSession session){}
    @Override public void onColorsChanged(TerminalSession session){terminal.invalidate();}
    @Override public void onTerminalCursorStateChange(boolean state){}
    @Override public void setTerminalShellPid(TerminalSession session, int pid){}
    @Override public Integer getTerminalCursorStyle(){return null;}
    @Override public void logError(String tag, String message){android.util.Log.e("Console",tag);}
    @Override public void logWarn(String tag, String message){}
    @Override public void logInfo(String tag, String message){}
    @Override public void logDebug(String tag, String message){}
    @Override public void logVerbose(String tag, String message){}
    @Override public void logStackTraceWithMessage(String tag, String message, Exception e){}
    @Override public void logStackTrace(String tag, Exception e){}
    @Override public boolean hasLogLevelDebug(){return false;}
    @Override public boolean hasLogLevelVerbose(){return false;}
    @Override public float onScale(float scale){size=Math.max(10,Math.min(26,Math.round(size*scale)));terminal.setTextSize(dp(size));return 1f;}
    @Override public void onSingleTapUp(MotionEvent e){terminal.requestFocus();getSystemService(InputMethodManager.class).showSoftInput(terminal,0);}
    @Override public boolean shouldBackButtonBeMappedToEscape(){return false;}
    @Override public boolean shouldEnforceCharBasedInput(){return false;}
    @Override public boolean shouldUseCtrlSpaceWorkaround(){return false;}
    @Override public boolean isTerminalViewSelected(){return true;}
    @Override public void copyModeChanged(boolean copyMode){}
    @Override public boolean onKeyDown(int keyCode, KeyEvent e, TerminalSession session){return false;}
    @Override public boolean onKeyUp(int keyCode, KeyEvent e){return keyCode==KeyEvent.KEYCODE_BACK && super.onKeyUp(keyCode,e);}
    @Override public boolean onLongPress(MotionEvent event){return false;}
    @Override public boolean readControlKey(){return false;}
    @Override public boolean readAltKey(){return false;}
    @Override public boolean readShiftKey(){return false;}
    @Override public boolean readFnKey(){return false;}
    @Override public boolean onCodePoint(int codePoint, boolean ctrlDown, TerminalSession session){return false;}
    @Override public void onEmulatorSet(){}
}
