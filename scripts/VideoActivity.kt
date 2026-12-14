package dev.lelonio.square.ui

import android.app.DownloadManager
import android.content.Context
import android.net.Uri
import android.os.Bundle
import android.os.Environment
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.animateContentSize
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.media3.common.*
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.*
import androidx.media3.ui.PlayerView
import coil.compose.AsyncImage
import com.adamglin.PhosphorIcons
import com.adamglin.phosphoricons.Regular
import com.adamglin.phosphoricons.regular.*
import dev.lelonio.square.SquareApplication
import dev.lelonio.square.backend.youtube.YouTubeLoginScreen
import dev.lelonio.square.backend.youtube.YouTubeStreams
import kotlinx.coroutines.*
import org.json.JSONObject
import org.schabi.newpipe.extractor.ServiceList
import org.schabi.newpipe.extractor.stream.StreamInfoItem
import org.schabi.newpipe.extractor.MediaFormat

private data class Film(val id:String,val title:String,val author:String,val image:String?,val seconds:Long) {
    fun json() = JSONObject().put("id",id).put("title",title).put("author",author)
        .put("image",image.orEmpty()).put("seconds",seconds).toString()
}
private val keyPattern=Regex("[a-zA-Z0-9_-]{11}")
private fun filmId(url:String):String? {
    val u=Uri.parse(url)
    return when(u.host) {
        "www.youtube.com","m.youtube.com","music.youtube.com","youtube.com" ->
            u.getQueryParameter("v") ?: u.lastPathSegment
        "youtu.be" -> u.lastPathSegment
        else -> null
    }?.takeIf { keyPattern.matches(it) }
}
private fun searchFilms(term:String):List<Film> {
    YouTubeStreams.ensureNewPipe()
    filmId(term)?.let { id ->
        val info=YouTubeStreams.info(id)
        return listOf(Film(id,info.name,info.uploaderName.orEmpty(),info.thumbnails.lastOrNull()?.url,info.duration))
    }
    val extractor=ServiceList.YouTube.getSearchExtractor(term)
    extractor.fetchPage()
    return extractor.initialPage.items.filterIsInstance<StreamInfoItem>().mapNotNull {
        val id=filmId(it.url) ?: return@mapNotNull null
        Film(id,it.name,it.uploaderName.orEmpty(),it.thumbnails.lastOrNull()?.url,it.duration)
    }.distinctBy { it.id }
}
private val white=Color.White
private val dim=Color(0xffb6b5c1)
private val surface=Color(0xff1a1a20)
private fun Modifier.filmGlass()=clip(CircleShape).background(Brush.linearGradient(
    listOf(Color(0xff343339),Color(0xff16151a),Color(0xff232228)))).border(1.dp,white.copy(alpha=.22f),CircleShape)

@androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)
class VideoActivity : ComponentActivity() {
    private val library by lazy { getSharedPreferences("film-library",0) }
    private val manager by lazy { getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager }
    private val app by lazy { application as SquareApplication }
    private var engine:ExoPlayer?=null
    private fun notice(message:String)=Toast.makeText(this,message,Toast.LENGTH_SHORT).show()
    override fun onCreate(savedInstanceState:Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val first=intent.getStringExtra("video")?.takeIf { keyPattern.matches(it) }
        setContent {
            MaterialTheme(colorScheme=darkColorScheme(primary=white,background=Color.Black)) {
                Box(Modifier.fillMaxSize().background(Color.Black)) { Library(first) }
            }
        }
    }
    override fun onStop(){engine?.pause();super.onStop()}

    private fun local(id:String):Uri? {
        val download=library.getLong("job."+id,-1L)
        return if(download<0) null else manager.getUriForDownloadedFile(download)
    }
    private fun queue(f:Film):String {
        val old=library.getLong("job."+f.id,-1L)
        if(old>=0) manager.query(DownloadManager.Query().setFilterById(old))?.use { cursor ->
            if(cursor.moveToFirst()) when(cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS))){
                DownloadManager.STATUS_SUCCESSFUL -> if(local(f.id)!=null) return "Já disponível offline."
                DownloadManager.STATUS_PENDING,DownloadManager.STATUS_RUNNING,DownloadManager.STATUS_PAUSED -> return "Download em andamento."
            }
        }
        val url=YouTubeStreams.info(f.id).videoStreams
            .filter { it.format==MediaFormat.MPEG_4 && it.content.startsWith("https://") }
            .maxByOrNull { it.height }?.content ?: return "Sem arquivo MP4 completo com áudio para este vídeo."
        val request=DownloadManager.Request(Uri.parse(url)).setTitle(f.title).setMimeType("video/mp4")
            .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
            .setDestinationInExternalFilesDir(this,Environment.DIRECTORY_MOVIES,f.id+"-"+System.currentTimeMillis()+".mp4")
        val job=manager.enqueue(request)
        library.edit().putLong("job."+f.id,job).putString("save."+f.id,f.json()).apply()
        return "Download iniciado. Acompanhe em Offline."
    }
    private fun saved()=library.all.filterKeys {it.startsWith("save.")}.values.mapNotNull {
        runCatching {
            val o=JSONObject(it as String)
            val id=o.getString("id")
            val job=library.getLong("job."+id,-1L)
            val status=manager.query(DownloadManager.Query().setFilterById(job))?.use { c ->
                if(c.moveToFirst()) c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS)) else null
            }
            val label=when(status) {
                DownloadManager.STATUS_SUCCESSFUL -> "Offline"
                DownloadManager.STATUS_FAILED,null -> "Falhou · tente novamente"
                else -> "Baixando…"
            }
            Film(id,o.getString("title"),label,o.optString("image"),o.optLong("seconds"))
        }.getOrNull()
    }
    @Composable private fun Library(first:String?) {
        val account=app.youtubeAccount
        val name by account.accountName.collectAsState()
        var login by remember {mutableStateOf(false)}
        var page by rememberSaveable {mutableIntStateOf(0)}
        var input by rememberSaveable {mutableStateOf("")}
        val topic=intent.getStringExtra("topic")
        var term by rememberSaveable {mutableStateOf(topic ?: "Em alta Brasil")}
        var retry by remember {mutableIntStateOf(0)}
        var busy by remember {mutableStateOf(false)}
        var titles by remember {mutableStateOf(emptyList<Film>())}
        var playing by remember { mutableStateOf(first?.let {Film(it,"YouTube","",null,0L)}) }
        var wide by remember {mutableStateOf(false)}
        val landscape=androidx.compose.ui.platform.LocalConfiguration.current.orientation==android.content.res.Configuration.ORIENTATION_LANDSCAPE
        val full=playing!=null && (wide || landscape)
        fun rotateVideo(enable:Boolean){
            wide=enable
            requestedOrientation=if(enable) android.content.pm.ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                else android.content.pm.ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
        }
        LaunchedEffect(landscape,wide,playing==null){
            if(!wide && playing==null) requestedOrientation=android.content.pm.ActivityInfo.SCREEN_ORIENTATION_FULL_USER
        }
        DisposableEffect(full){
            val bars=androidx.core.view.WindowCompat.getInsetsController(window,window.decorView)
            val types=androidx.core.view.WindowInsetsCompat.Type.systemBars()
            if(full){
                bars.systemBarsBehavior=androidx.core.view.WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                bars.hide(types)
            }
            onDispose{if(full) bars.show(types)}
        }
        var confirm by remember {mutableStateOf<Film?>(null)}
        var saving by remember {mutableStateOf(false)}
        var error by remember {mutableStateOf<String?>(null)}
        val focus=LocalFocusManager.current
        val scope=rememberCoroutineScope()
        fun find(q:String) {
            if(q.isBlank()) return
            focus.clearFocus(); input=q; term=q.trim(); page=0; retry++
        }
        LaunchedEffect(page,term,retry,name) {
            if(page==3) return@LaunchedEffect
            busy=true;error=null;titles=emptyList()
            try {
                do {
                    titles=withContext(Dispatchers.IO) {
                        when(page) {
                            1 -> saved()
                            2 -> app.youtubeBackend.listeningHistory().orEmpty().flatMap {it.second}.mapNotNull {
                                val id=it.uri.substringAfterLast(':')
                                if(!keyPattern.matches(id)) null else Film(id,it.name,it.artist,it.artworkUrl,it.durationMs/1000)
                            }.distinctBy {it.id}
                            else -> runInterruptible {
                                if(topic==null) searchFilms(term)
                                else searchFilms("$term Brasil português completo").filter{it.seconds>=720}
                            }
                        }
                    }
                    busy=false
                    if(page!=1 || titles.none {it.author=="Baixando…"}) break
                    delay(2200)
                } while(isActive)
            } catch(e:CancellationException){throw e}
            catch(e:Exception){busy=false;error="Não foi possível atualizar esta lista."}
        }
        BackHandler(!login) {
            when {full -> rotateVideo(false); playing!=null -> playing=null; page!=0 -> page=0; else -> finish()}
        }
        Column(Modifier.fillMaxSize().then(if(full) Modifier else Modifier.systemBarsPadding()).imePadding().padding(horizontal=if(full) 0.dp else 16.dp)) {
            if(!full && page!=3) {
                Row(Modifier.fillMaxWidth().padding(vertical=10.dp),verticalAlignment=Alignment.CenterVertically) {
                    IconButton(onClick={finish()},modifier=Modifier.filmGlass()) {Icon(PhosphorIcons.Regular.X,"Fechar",tint=white)}
                    Spacer(Modifier.width(10.dp))
                    Row(Modifier.weight(1f).filmGlass().padding(start=16.dp),verticalAlignment=Alignment.CenterVertically) {
                    BasicTextField(input,{input=it.take(240)},Modifier.weight(1f).padding(vertical=13.dp),singleLine=true,
                        textStyle=TextStyle(color=white,fontSize=16.sp),cursorBrush=SolidColor(white),
                        keyboardOptions=KeyboardOptions(imeAction=ImeAction.Search),keyboardActions=KeyboardActions(onSearch={find(input)}),
                        decorationBox={inner->if(input.isEmpty())Text("Buscar ou colar link",color=dim,fontSize=14.sp);inner()})
                    IconButton(onClick={find(input)}){Icon(PhosphorIcons.Regular.MagnifyingGlass,"Pesquisar",tint=white)}
                }
                }
            }
            playing?.let { f ->
                Box(if(full) Modifier.weight(1f).fillMaxWidth() else Modifier.fillMaxWidth().aspectRatio(16f/9).clip(RoundedCornerShape(18.dp))) {
                    key(f.id){if(topic!=null && page==0)EmbeddedVideo(f.id) else Viewer(f)}
                }
                if(!full) Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically){
                    Text(f.title,Modifier.weight(1f),color=white,maxLines=1,overflow=TextOverflow.Ellipsis,fontWeight=FontWeight.Bold)
                    TextButton(onClick={focus.clearFocus();rotateVideo(true)}){Text(if(full)"Reduzir" else "Ampliar")}
                    IconButton(onClick={playing=null;wide=false}){Icon(PhosphorIcons.Regular.X,"Fechar vídeo",tint=white)}
                }
            }
            if(!full){
                if(page==3) Mirror(Modifier.weight(1f).fillMaxWidth(),{page=0},{find("$it trailer oficial")})
                else {
                val list=androidx.compose.foundation.lazy.rememberLazyListState()
                LaunchedEffect(term,page,retry){list.scrollToItem(0)}
                LazyColumn(Modifier.weight(1f),state=list,verticalArrangement=Arrangement.spacedBy(14.dp)){
                    if(page==0) item {
                        LazyRow(horizontalArrangement=Arrangement.spacedBy(7.dp)) {
                            items(listOf("Música","Documentários","Tecnologia","Esportes","Jogos")) { tag ->
                                val selected=term==tag
                                Text(tag,Modifier.filmGlass().background(if(selected)white else Color.Transparent).clickable{find(tag)}.padding(horizontal=16.dp,vertical=9.dp),color=if(selected)Color.Black else white,fontSize=14.sp)
                            }
                        }
                    }
                    if(page==1 || page==2 || busy || titles.isEmpty()) item {
                        if(page==1 || page==2) Text(when(page){1->"Downloads";2->name ?: "Conta YouTube";else->term},color=white,fontWeight=FontWeight.Bold,fontSize=22.sp,maxLines=2)
                        if(page==2) {
                            Text(if(name==null)"Use a mesma conta do YouTube Music." else "Histórico do YouTube Music",color=dim)
                            if(name==null || account.expired.value) Button(onClick={login=true;playing=null}) {Text("Entrar com Google")}
                        }
                        if(busy) LinearProgressIndicator(Modifier.fillMaxWidth().padding(top=14.dp))
                        if(!busy && titles.isEmpty() && (page!=2 || name!=null)){
                            Text(error ?: when(page){1->"Os vídeos baixados ficam aqui.";2->"Nenhum vídeo no histórico.";else->"Nenhum resultado."},color=dim)
                            TextButton(onClick={retry++}){Text("Atualizar")}
                        }
                    }
                    items(titles,key={it.id}) { f ->
                        val enter=remember(f.id){Animatable(0f)}
                        LaunchedEffect(f.id){enter.animateTo(1f,tween(320))}
                        Column(Modifier.fillMaxWidth().graphicsLayer {
                            alpha=enter.value
                            translationY=(1f-enter.value)*32f
                            scaleX=.975f+.025f*enter.value
                            scaleY=scaleX
                        }.animateContentSize().clip(RoundedCornerShape(26.dp)).background(Brush.verticalGradient(listOf(Color(0xff242329),Color(0xff101014)))).border(1.dp,white.copy(alpha=.09f),RoundedCornerShape(26.dp)).clickable{focus.clearFocus();playing=f}){
                            if(playing==null) Box(Modifier.fillMaxWidth().aspectRatio(16f/9)){
                                AsyncImage(model=f.image,contentDescription=null,contentScale=ContentScale.Crop,modifier=Modifier.fillMaxSize())
                                Box(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Color.Transparent,Color.Transparent,Color.Black.copy(alpha=.64f)))))
                            }
                            Row(Modifier.padding(12.dp),verticalAlignment=Alignment.CenterVertically) {
                                if(playing!=null) AsyncImage(model=f.image,contentDescription=null,contentScale=ContentScale.Crop,modifier=Modifier.width(94.dp).height(60.dp).clip(RoundedCornerShape(12.dp)))
                                Column(Modifier.weight(1f).padding(horizontal=8.dp)){
                                    Text(f.title,color=white,maxLines=2,overflow=TextOverflow.Ellipsis,fontWeight=FontWeight.SemiBold)
                                    Text(f.author + if(f.seconds>0) " · %d:%02d".format(f.seconds/60,f.seconds%60) else "",color=dim,fontSize=13.sp,maxLines=1)
                                }
                                if(page!=1 || f.author.startsWith("Falhou")) IconButton(modifier=Modifier.filmGlass(),enabled=!saving,onClick={confirm=f}){ Icon(PhosphorIcons.Regular.Download,"Baixar",tint=white) }
                            }
                        }
                    }
                }
                }
                Row(Modifier.fillMaxWidth().padding(vertical=10.dp).filmGlass().padding(5.dp)) {
                    listOf(0 to "Explorar",3 to "Cinema",1 to "Offline",2 to "Conta").forEach { (i,label) ->
                        val fill by animateColorAsState(if(page==i) white.copy(alpha=.17f) else Color.Transparent,label="tab")
                        Column(Modifier.weight(1f).clip(CircleShape).background(fill).clickable{if(i==3) playing=null;page=i;focus.clearFocus()}.padding(vertical=6.dp),horizontalAlignment=Alignment.CenterHorizontally){
                            Icon(when(i){0->PhosphorIcons.Regular.House;3->PhosphorIcons.Regular.FilmSlate;1->PhosphorIcons.Regular.Download;else->PhosphorIcons.Regular.User},null,tint=if(page==i)white else dim)
                            Text(label,color=if(page==i)white else dim,fontSize=12.sp,fontWeight=FontWeight.SemiBold)
                        }
                    }
                }
            }
        }
        if(login) Box(Modifier.fillMaxSize().background(Color.Black)){YouTubeLoginScreen(account){login=false;retry++}}
        confirm?.let { f ->
            AlertDialog(onDismissRequest={confirm=null},title={Text("Salvar offline?")},
                text={Text("Baixe apenas conteúdo próprio ou autorizado. O arquivo completo com áudio será salvo no aplicativo.")},
                dismissButton={TextButton(onClick={confirm=null}){Text("Cancelar")}},
                confirmButton={TextButton(onClick={
                    confirm=null;saving=true
                    scope.launch {
                        try { notice(withContext(Dispatchers.IO){queue(f)});if(page==1)retry++ }
                        catch(e:CancellationException){throw e}
                        catch(e:Exception){notice("Download indisponível. Verifique o vídeo e a conexão.")}
                        finally {saving=false}
                    }
                }){Text("Baixar")}})
        }
    }

    @Composable private fun Viewer(f:Film){
        var attempt by remember {mutableIntStateOf(0)}
        var failed by remember {mutableStateOf(false)}
        if(failed){
            EmbeddedVideo(f.id)
            return
        }
        var ready by remember(attempt){mutableStateOf(false)}
        LaunchedEffect(ready,attempt){
            if(!ready){delay(8500);failed=true}
        }
        val player=remember {ExoPlayer.Builder(this).build().apply{
            setAudioAttributes(AudioAttributes.DEFAULT,true)
            addListener(object:Player.Listener{
                override fun onPlaybackStateChanged(state:Int){
                    ready=state==Player.STATE_READY || state==Player.STATE_ENDED
                }
                override fun onPlayerError(error:PlaybackException){failed=true}
            })
        }}
        DisposableEffect(player){
            engine=player
            onDispose {if(engine===player)engine=null;player.release()}
        }
        LaunchedEffect(attempt){
            try{
                val links=withContext(Dispatchers.IO) {
                    if(attempt==0) local(f.id)?.let { return@withContext listOf(it.toString()) }
                    YouTubeStreams.ensureNewPipe()
                    val info=YouTubeStreams.info(f.id)
                    val combined=info.videoStreams.filter{it.content.startsWith("https://")}.maxByOrNull{it.height}
                    val video=info.videoOnlyStreams.filter{it.height in 1..1080 && it.format==MediaFormat.MPEG_4 && it.content.startsWith("https://")}.maxByOrNull{it.height}
                    val sound=info.audioStreams.filter{it.format==MediaFormat.M4A && it.content.startsWith("https://")}.maxByOrNull{it.averageBitrate}
                    if(video!=null && sound!=null && (attempt==0 || combined==null)) listOf(video.content,sound.content)
                    else listOfNotNull(combined?.content)
                }
                if(links.isEmpty()){failed=true;return@LaunchedEffect}
                val factory=DefaultMediaSourceFactory(this@VideoActivity)
                val sources=links.map{factory.createMediaSource(MediaItem.fromUri(it))}
                player.setMediaSource(if(sources.size==1)sources.first() else MergingMediaSource(*sources.toTypedArray()))
                player.prepare();player.playWhenReady=true
            }catch(e:CancellationException){throw e}
            catch(e:Exception){failed=true}
        }
        AndroidView(factory={ctx-> PlayerView(ctx).apply{this.player=player;controllerShowTimeoutMs=1900;setShowBuffering(PlayerView.SHOW_BUFFERING_WHEN_PLAYING)}},modifier=Modifier.fillMaxSize())
    }

    @android.annotation.SuppressLint("SetJavaScriptEnabled")
    @Composable private fun EmbeddedVideo(id:String){
        if(!keyPattern.matches(id)) return
        val web=remember(id){
            android.webkit.WebView(this@VideoActivity).apply{
                setBackgroundColor(android.graphics.Color.BLACK)
                settings.javaScriptEnabled=true
                settings.domStorageEnabled=true
                settings.allowFileAccess=false
                settings.allowContentAccess=false
                settings.mediaPlaybackRequiresUserGesture=false
                webViewClient=object:android.webkit.WebViewClient(){
                    override fun shouldOverrideUrlLoading(view:android.webkit.WebView,request:android.webkit.WebResourceRequest):Boolean =
                        request.isForMainFrame || request.url.scheme!="https"
                }
                val origin="https://${this@VideoActivity.packageName}"
                val html="""<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
                    <style>*{margin:0;border:0}iframe{position:fixed;inset:0;width:100%;height:100%}</style>
                    <iframe allow="autoplay; encrypted-media; fullscreen" allowfullscreen
                    src="https://www.youtube.com/embed/$id?playsinline=1&amp;autoplay=1&amp;cc_load_policy=1&amp;cc_lang_pref=pt&amp;hl=pt-BR&amp;fs=0&amp;origin=$origin"></iframe>"""
                loadDataWithBaseURL("$origin/",html,"text/html","UTF-8",null)
            }
        }
        DisposableEffect(web){onDispose{web.stopLoading();web.destroy()}}
        AndroidView(factory={web},modifier=Modifier.fillMaxSize())
    }

    private data class Title(val name:String,val year:String,val poster:String?,val id:String?=null)

    private fun catalog(section:Int,q:String):List<Title>{
        val types=when(section){1->listOf("movie");2->listOf("series");else->listOf("movie","series")}
        val suffix=if(q.isBlank()) "" else "/search="+Uri.encode(q)
        return types.flatMap { type->
            val path="https://v3-cinemeta.strem.io/catalog/$type/top$suffix.json"
            val key="catalog45.$type"
            val raw=runCatching {
                val conn=java.net.URL(path).openConnection() as java.net.HttpURLConnection
                try{
                    conn.connectTimeout=3500;conn.readTimeout=4500
                    val data=conn.inputStream.bufferedReader().use{it.readText()}
                    val arr=JSONObject(data).getJSONArray("metas")
                    if(q.isBlank() && arr.length()>0 && data.length<500000) library.edit().putString(key,data).apply()
                    arr
                }finally{conn.disconnect()}
            }.getOrNull() ?: (if(q.isBlank()) library.getString(key,null)?.let{JSONObject(it).optJSONArray("metas")} else null)
            (0 until minOf(raw?.length()?:0,35)).mapNotNull {i->
                val o=raw?.optJSONObject(i)?:return@mapNotNull null
                val name=o.optString("name").trim()
                if(name.isEmpty()) null else Title(name,(if(type=="movie") "Filme" else "Série")+" · "+o.optString("releaseInfo"),o.optString("poster").takeIf{it.startsWith("https://")})
            }
        }.distinctBy{it.name to it.year}
    }

    @android.annotation.SuppressLint("SetJavaScriptEnabled")
    @Composable private fun Mirror(modifier:Modifier,close:()->Unit,trailers:(String)->Unit){
        var section by rememberSaveable {mutableIntStateOf(0)}
        var draft by rememberSaveable {mutableStateOf("")}
        var query by rememberSaveable {mutableStateOf("")}
        var retry by remember {mutableIntStateOf(0)}
        var watch by remember {mutableStateOf<String?>(null)}
        val focus=LocalFocusManager.current
        fun submit(text:String){focus.clearFocus();watch=null;draft=text;query=text.trim();retry++}
        Column(modifier){
            Row(Modifier.fillMaxWidth().padding(vertical=10.dp),verticalAlignment=Alignment.CenterVertically){
                Row(Modifier.weight(1f).filmGlass().padding(start=14.dp),verticalAlignment=Alignment.CenterVertically){
                    BasicTextField(draft,{draft=it.take(120)},Modifier.weight(1f).padding(vertical=12.dp),singleLine=true,
                        textStyle=TextStyle(color=white,fontSize=16.sp),cursorBrush=SolidColor(white),
                        keyboardOptions=KeyboardOptions(imeAction=ImeAction.Search),
                        keyboardActions=KeyboardActions(onSearch={submit(draft)}),
                        decorationBox={inner->if(draft.isEmpty())Text("Buscar filmes e séries",color=dim,fontSize=14.sp);inner()})
                    if(draft.isNotEmpty()) IconButton(onClick={submit("")}){Icon(PhosphorIcons.Regular.X,"Limpar",tint=white)}
                    IconButton(onClick={submit(draft)}){Icon(PhosphorIcons.Regular.MagnifyingGlass,"Buscar no Cinema",tint=white)}
                }
                TextButton(onClick=close){Text("Sair",color=white)}
            }
            Row(Modifier.fillMaxWidth().filmGlass().padding(4.dp)){
                listOf("Início","Filmes","Séries").forEachIndexed {i,text->
                    Box(Modifier.weight(1f).clip(CircleShape).background(if(i==section)white.copy(alpha=.16f) else Color.Transparent).clickable{section=i;submit("")}.padding(vertical=10.dp),contentAlignment=Alignment.Center){
                        Text(text,color=if(i==section) white else dim,fontSize=14.sp)
                    }
                }
            }
            Spacer(Modifier.height(10.dp))
            key(section,query,retry,watch){
                MirrorPage(Modifier.weight(1f).fillMaxWidth(),section,query,watch,{retry++},{watch=it},{submit(it)},trailers){
                    when{watch!=null->watch=null;query.isNotEmpty()->submit("");else->close()}
                }
            }
        }
    }

    @android.annotation.SuppressLint("SetJavaScriptEnabled")
    @Composable private fun MirrorPage(modifier:Modifier,section:Int,query:String,watch:String?,refresh:()->Unit,play:(String)->Unit,search:(String)->Unit,trailers:(String)->Unit,back:()->Unit){
        var error by remember {mutableStateOf<String?>(null)}
        var loading by remember {mutableStateOf(true)}
        var results by remember {mutableStateOf<List<Title>?>(null)}
        var alternative by remember {mutableStateOf<List<Title>?>(null)}
        var generation by remember {mutableIntStateOf(0)}
        val scope=rememberCoroutineScope()
        fun fail(reason:String){error=reason;loading=false}
        var overlay by remember {mutableStateOf<android.view.View?>(null)}
        var callback by remember {mutableStateOf<android.webkit.WebChromeClient.CustomViewCallback?>(null)}
        fun dismiss(){val old=callback;callback=null;overlay=null;old?.onCustomViewHidden()}
        val web=remember {
            android.webkit.WebView(this@VideoActivity).apply{
                setBackgroundColor(android.graphics.Color.BLACK)
                settings.javaScriptEnabled=true
                settings.domStorageEnabled=true
                settings.allowFileAccess=false
                settings.allowContentAccess=false
                settings.setSupportMultipleWindows(true)
                webViewClient=object:android.webkit.WebViewClient(){
                    override fun shouldOverrideUrlLoading(v:android.webkit.WebView,r:android.webkit.WebResourceRequest):Boolean{
                        val u=r.url
                        return u.scheme!="https" || (r.isForMainFrame && u.host !in setOf("net50.cc","userver.net50.cc","a.netfree2.cc","netmirror.app","netmirror.com"))
                    }
                    override fun onPageStarted(v:android.webkit.WebView,url:String,icon:android.graphics.Bitmap?){
                        generation++;loading=true;error=null
                    }
                    override fun onPageFinished(v:android.webkit.WebView,url:String){
                        val current=generation
                        scope.launch {
                            delay(1200)
                            if(current!=generation || error!=null) return@launch
                            val json=Uri.parse(url).path?.endsWith("/search.php")==true
                            val script=if(json) "document.body.innerText" else
                                """Boolean(document.querySelector('video,iframe,[data-post],input,button') || Array.from(document.images).some(i=>i.naturalWidth>70) || document.body.innerText.trim().length>25)"""
                            v.evaluateJavascript(script){value->
                                if(current!=generation || error!=null)return@evaluateJavascript
                                if(json){
                                    val rows=runCatching{
                                        val body=org.json.JSONTokener(value).nextValue() as String
                                        val arr=JSONObject(body).getJSONArray("searchResult")
                                        (0 until minOf(arr.length(),80)).mapNotNull{i->
                                            val item=arr.optJSONObject(i)?:return@mapNotNull null
                                            val id=item.optString("id")
                                            val name=item.optString("t")
                                            if(!id.matches(Regex("[a-zA-Z0-9_-]{1,80}")) || name.isBlank()) null
                                            else Title(name,item.optString("y"),null,id)
                                        }
                                    }.getOrNull()
                                    if(rows.isNullOrEmpty())fail(if(rows==null)"Pesquisa indisponível no NetMirror" else "Nenhum resultado no NetMirror")
                                    else {results=rows;loading=false}
                                }else if(value=="true")loading=false else fail("O NetMirror retornou uma página vazia")
                            }
                        }
                    }
                    override fun onReceivedError(v:android.webkit.WebView,r:android.webkit.WebResourceRequest,e:android.webkit.WebResourceError){
                        if(r.isForMainFrame){error="Falha de conexão com o NetMirror";loading=false}
                    }
                    override fun onReceivedHttpError(v:android.webkit.WebView,r:android.webkit.WebResourceRequest,res:android.webkit.WebResourceResponse){
                        if(r.isForMainFrame){error="NetMirror · HTTP "+res.statusCode;loading=false}
                    }
                }
                webChromeClient=object:android.webkit.WebChromeClient(){
                    override fun onShowCustomView(view:android.view.View,cb:android.webkit.WebChromeClient.CustomViewCallback){overlay=view;callback=cb}
                    override fun onHideCustomView(){overlay=null;callback=null}
                }
            }
        }
        DisposableEffect(web){onDispose{dismiss();web.stopLoading();web.webChromeClient=null;web.destroy()}}
        LaunchedEffect(web){
            val path=when{
                watch!=null->"watch/$watch"
                query.isNotBlank()->"search.php?s="+Uri.encode(query)+"&t="+System.currentTimeMillis()/1000
                else->listOf("home","movies","series")[section]+"?app=1"
            }
            web.loadUrl("https://net50.cc/mobile/$path")
        }
        LaunchedEffect(generation,loading){
            if(loading){delay(9500);if(loading){web.stopLoading();fail("O NetMirror demorou para responder")}}
        }
        LaunchedEffect(error){
            if(error!=null && watch==null) alternative=withContext(Dispatchers.IO){catalog(section,query)}
        }
        BackHandler{when{overlay!=null->dismiss();web.canGoBack() && error==null->web.goBack();else->back()}}
        Box(modifier.clip(RoundedCornerShape(20.dp))){
            AndroidView(factory={web},modifier=Modifier.fillMaxSize())
            if(loading && error==null) Column(Modifier.fillMaxSize().background(Color.Black).padding(16.dp)){
                LinearProgressIndicator(Modifier.fillMaxWidth())
                Text("Consultando o NetMirror…",Modifier.padding(top=14.dp),color=dim)
            }
            if(error!=null || results!=null) LazyColumn(Modifier.fillMaxSize().background(Color.Black),verticalArrangement=Arrangement.spacedBy(8.dp)){
                item{
                    Row(verticalAlignment=Alignment.CenterVertically){
                        Text(error ?: "NetMirror",Modifier.weight(1f),color=white,fontWeight=FontWeight.Bold)
                        TextButton(onClick=refresh){Text("Atualizar")}
                    }
                    if(watch!=null) TextButton(onClick=back){Text("Voltar aos resultados")}
                    if(query.isNotBlank()) TextButton(onClick={trailers(query)}){Text("Ver trailers no YouTube")}
                    if(error!=null && watch==null){
                        Text("Catálogo alternativo · Cinemeta",color=dim,fontSize=13.sp)
                        if(alternative==null) LinearProgressIndicator(Modifier.fillMaxWidth())
                        else if(alternative.isNullOrEmpty())Text("Sem títulos disponíveis. Confira a conexão ou tente outra busca.",color=dim)
                    }
                }
                items(results ?: alternative.orEmpty()){t->
                    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(surface).clickable{
                        if(t.id!=null)play(t.id) else search(t.name)
                    }.padding(12.dp),verticalAlignment=Alignment.CenterVertically){
                        if(t.poster!=null) AsyncImage(model=t.poster,contentDescription=null,contentScale=ContentScale.Crop,modifier=Modifier.padding(end=12.dp).width(64.dp).height(92.dp).clip(RoundedCornerShape(10.dp)))
                        Column(Modifier.weight(1f)){
                            Text(t.name,color=white,fontWeight=FontWeight.Bold)
                            Text(t.year,color=dim,fontSize=13.sp)
                            Text(if(t.id!=null)"Abrir no NetMirror" else "Buscar no NetMirror",color=white,fontSize=12.sp)
                        }
                        if(t.id==null)TextButton(onClick={trailers(t.name)}){Text("Trailer")}
                    }
                }
            }
        }
        overlay?.let {view->
            androidx.compose.ui.window.Dialog(onDismissRequest={dismiss()},properties=androidx.compose.ui.window.DialogProperties(usePlatformDefaultWidth=false)){
                AndroidView(factory={view},modifier=Modifier.fillMaxSize().background(Color.Black))
            }
        }
    }
}
