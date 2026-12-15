"""Build the attached Square revision as libraries, keeping the host's launcher and installer."""
from pathlib import Path
import re, tomllib, xml.etree.ElementTree as ET
root=Path('.')
app=root/'app'
java=app/'src/main/java/dev/lelonio/square'
manifest=app/'src/main/AndroidManifest.xml'
ns='{http://schemas.android.com/apk/res/android}'
ET.register_namespace('android',ns[1:-1])
tree=ET.parse(manifest)
a=tree.find('application')
a.attrib.clear()
a.set(ns+'name','dev.lelonio.square.SquareApplication')
for node in list(a):
    name=node.get(ns+'name','')
    if name=='.ui.MainActivity':
        node.set(ns+'exported','false')
        node.set(ns+'theme','@style/Theme.Square')
        for x in node.findall('intent-filter'):node.remove(x)
    if name=='androidx.core.content.FileProvider':
        node.set(ns+'name','dev.lelonio.square.ReportsProvider')
    if name.startswith('.update.'):a.remove(node)
tree.write(manifest,encoding='utf-8',xml_declaration=True)
(java/'ReportsProvider.kt').write_text('package dev.lelonio.square\nclass ReportsProvider : androidx.core.content.FileProvider()\n')
pref=java/'data/PreferencesStore.kt'
pref.write_text(pref.read_text().replace('getOrDefault(dev.lelonio.square.backend.BackendId.SPOTIFY)','getOrDefault(dev.lelonio.square.backend.BackendId.YOUTUBE_MUSIC)'))
update=java/'update/Updater.kt'
u=update.read_text()
start=u.index('    suspend fun check() {')
end=u.index('\n    }',start)
update.write_text(u[:start]+'    suspend fun check() {\n        _state.value = State.UpToDate'+u[end:])
b=app/'build.gradle.kts'
s=b.read_text()
deps=s[s.index('\ndependencies {'):].split('\n}')[0]+'\n}'
b.write_text('''plugins {
    id("com.android.library")
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
}
android {
    namespace = "dev.lelonio.square"
    compileSdk = 37
    defaultConfig {
        minSdk = 26
        consumerProguardFiles("proguard-rules.pro")
        buildConfigField("boolean","VERBOSE_LOG","false")
        buildConfigField("boolean","GLASS_FLAGS","false")
        buildConfigField("int","VERSION_CODE","81")
        buildConfigField("String","VERSION_NAME","\\"2.13.0\\"")
    }
    compileOptions {
        isCoreLibraryDesugaringEnabled = true
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlin { compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) } }
    buildFeatures { compose = true; buildConfig = true }
}
'''+deps)
# Reproduce the library dependency graph for the host, which consumes local AARs.
catalog=tomllib.loads(Path('gradle/libs.versions.toml').read_text())
deps+='\n'+Path('innertube/build.gradle.kts').read_text()
lines=[]
for line in deps.splitlines():
    m=re.match(r'\s*(?:api|implementation|coreLibraryDesugaring)\((?:platform\()?libs\.([\w.]+)\)',line)
    if not m:continue
    lib=catalog['libraries'][m[1].replace('.','-')]
    version=lib.get('version','')
    if isinstance(version,dict):version=catalog['versions'][version['ref']]
    module=lib['module'] if 'module' in lib else lib['group']+':'+lib['name']
    dep="'"+module+(':'+version if version else '')+"'"
    if 'platform(' in line:dep='platform('+dep+')'
    lines.append(('coreLibraryDesugaring ' if 'coreLibrary' in line else 'implementation ')+dep)
for raw in re.findall('implementation\\("([^"]+)"\\)',deps):lines.append("implementation '"+raw+"'")
Path('deps.gradle').write_text("dependencies {\n"+'\n'.join(dict.fromkeys(lines))+"\n}\n")
# Keep a rolling window of player states and numeric Media3 errors. Never store a URI or a title.
playback=java/'playback/PlaybackService.kt'
state='override fun onPlaybackStateChanged(playbackState: Int) {'
assert playback.read_text().count(state)==1
playback.write_text(playback.read_text().replace(state,'''override fun onPlayerError(error: androidx.media3.common.PlaybackException) {
            recordPlayerEvent("error", error.errorCode)
        }

        private fun recordPlayerEvent(kind: String, code: Int) {
            val prefs = this@PlaybackService.getSharedPreferences("player-health", 0)
            val index = prefs.getInt("next", 0)
            prefs.edit().putString("sample$index", "${System.currentTimeMillis()}:$kind:$code")
                .putInt("next", (index + 1) % 64).apply()
        }

        override fun onPlaybackStateChanged(playbackState: Int) {
            recordPlayerEvent("state", playbackState)''').replace('override fun onIsPlayingChanged(isPlaying: Boolean) = planEngineChange()', '''override fun onIsPlayingChanged(isPlaying: Boolean) {
            recordPlayerEvent("playing", if (isPlaying) 1 else 0)
            planEngineChange()
        }'''))

# Adapt the supplied Compose source, leaving identifiers, licence and protocol names intact.
def edit(rel, before, after):
    f=java/rel
    s=f.read_text()
    assert before in s,rel
    f.write_text(s.replace(before,after,1))

for f in (app/'src/main/res').glob('values*/strings.xml'):
    f.write_text(re.sub(r'(?<![/\w.])Square\b','Misanthropy',f.read_text()))
for f in (java/'ui').rglob('*.kt'):
    s=f.read_text()
    if '"Square ${BuildConfig.VERSION_NAME}' in s:
        f.write_text(s.replace('"Square ${BuildConfig.VERSION_NAME}', '"Misanthropy ${BuildConfig.VERSION_NAME}'))
f=java/'ui/components/Wordmark.kt'
s=f.read_text()
i=s.index('    Canvas(',s.index('fun SquareWordmark('))
f.write_text(s[:i]+'    SquareTitle("Misanthropy", height * 0.53f, modifier, color)'+s[s.index('\n}',i):])
edit('ui/SquareApp.kt','    Box(Modifier.fillMaxSize().background(pageGround()))','''    Box(Modifier.fillMaxSize().background(pageGround())) {
        MusicWallpaper()
    }''')
edit('ui/settings/SettingsScreen.kt','item("top") { heading(shown) }','''item("top") { heading(shown) }
        if (shown == null) item("wallpaper") { dev.lelonio.square.ui.WallpaperChoice() }''')
(java/'ui/Wallpaper.kt').write_text('''package dev.lelonio.square.ui
import androidx.compose.foundation.layout.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.platform.LocalContext
import androidx.compose.material3.*
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.ui.graphics.graphicsLayer

private val paper = mutableStateOf<String?>(null)
@Composable internal fun MusicWallpaper(){
    val context = LocalContext.current
    val prefs = remember { context.getSharedPreferences("music-paper",0) }
    val uri = paper.value ?: prefs.getString("image",null)
    if (!uri.isNullOrBlank()) coil.compose.AsyncImage(
        model=android.net.Uri.parse(uri),contentDescription=null,
        contentScale=androidx.compose.ui.layout.ContentScale.Crop,
        modifier=Modifier.fillMaxSize().graphicsLayer { alpha=0.31f })
}
@Composable fun WallpaperChoice(){
    val ctx=LocalContext.current
    val prefs=remember { ctx.getSharedPreferences("music-paper",0) }
    fun change(next:String){
        val old=prefs.getString("image",null)
        prefs.edit().putString("image",next).apply()
        paper.value=next
        if(!old.isNullOrBlank() && old!=next) runCatching {
            ctx.contentResolver.releasePersistableUriPermission(android.net.Uri.parse(old),1)
        }
    }
    val picker=rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()){ uri ->
        if(uri!=null) runCatching {
            ctx.contentResolver.takePersistableUriPermission(uri,1)
            change(uri.toString())
        }.onFailure { android.widget.Toast.makeText(ctx,"Escolha outra imagem",0).show() }
    }
    Row(Modifier.fillMaxWidth().padding(horizontal=20.dp),horizontalArrangement=Arrangement.SpaceBetween){
        TextButton(onClick={picker.launch(arrayOf("image/*"))}) { Text("Papel de parede") }
        TextButton(onClick={change("")}) { Text("Restaurar") }
    }
}
''')
# Search the two catalogues concurrently. SoundCloud is optional and never sent to YouTube's signed-in resolver.
(java/'backend/youtube/CloudAudio.kt').write_text('''package dev.lelonio.square.backend.youtube
import dev.lelonio.square.data.CatalogTrack
import org.schabi.newpipe.extractor.ServiceList
import org.schabi.newpipe.extractor.stream.StreamInfo
import org.schabi.newpipe.extractor.stream.StreamInfoItem
import org.schabi.newpipe.extractor.stream.DeliveryMethod
import kotlinx.coroutines.*

internal object CloudAudio {
    const val PREFIX = "scmusic:"
    private val cache=android.util.LruCache<String,Pair<Long,List<CatalogTrack>>>(32)
    suspend fun search(q:String):List<CatalogTrack> {
        val key=q.trim().lowercase()
        if(key.isBlank()) return emptyList()
        val now=android.os.SystemClock.elapsedRealtime()
        cache.get(key)?.let { if(now-it.first<300000L) return it.second }
        val tracks=query(q).distinctBy { it.uri }
        if(tracks.isNotEmpty()) cache.put(key,now to tracks)
        return tracks
    }
    private suspend fun query(q:String):List<CatalogTrack> = withTimeoutOrNull(3500L) {
        runInterruptible(Dispatchers.IO) {
            try {
                YouTubeStreams.ensureNewPipe()
                val search=ServiceList.SoundCloud.getSearchExtractor(q)
                search.fetchPage()
                search.initialPage.items.filterIsInstance<StreamInfoItem>().filter {
                    it.url.startsWith("https://soundcloud.com/")
                }.take(6).map {
                    CatalogTrack(uri=PREFIX+it.url,name=it.name,artist=it.uploaderName+" · SoundCloud",
                        durationMs=it.duration.coerceAtLeast(0L)*1000L, artworkUrl=it.thumbnails.lastOrNull()?.url)
                }
            } catch (e:CancellationException){throw e} catch (e:Exception){emptyList<CatalogTrack>()}
        }
    } ?: emptyList()
    fun resolve(uri:String):android.net.Uri {
        val page=uri.removePrefix(PREFIX)
        if(!page.startsWith("https://soundcloud.com/")) throw java.io.IOException("Invalid track")
        try {
            YouTubeStreams.ensureNewPipe()
            val audio=StreamInfo.getInfo(ServiceList.SoundCloud,page).audioStreams
                .filter { it.deliveryMethod==DeliveryMethod.HLS && it.content.startsWith("https://") }
                .maxByOrNull { it.averageBitrate } ?: throw java.io.IOException("No public SoundCloud HLS")
            return android.net.Uri.parse(audio.content)
        } catch(e:Exception){throw java.io.IOException("SoundCloud unavailable",e)}
    }
}
''')
yt='backend/youtube/YouTubeBackend.kt'
edit(yt,'val songs = async { searchItems(trimmed','val cloud = async { CloudAudio.search(trimmed) }\n                val songs = async { searchItems(trimmed')
edit(yt,'tracks = songs.await().filterIsInstance<SongItem>().map(::toCatalogTrack),','''tracks = run {
                        val main=songs.await().filterIsInstance<SongItem>().map(::toCatalogTrack)
                        val extra=cloud.await()
                        buildList<CatalogTrack> {
                            var j=0
                            main.forEachIndexed { i,t ->
                                add(t)
                                if(i%3==1 && j<extra.size) add(extra[j++])
                            }
                            addAll(extra.drop(j))
                        }
                    },''')
player='backend/youtube/YouTubePlayerFactory.kt'
edit(player,'        resolveAnonymously(dataSpec)','''        if (dataSpec.uri.toString().startsWith(CloudAudio.PREFIX))
            dataSpec.withUri(CloudAudio.resolve(dataSpec.uri.toString()))
        else resolveAnonymously(dataSpec)''')
edit(player,'if (!SignedInStreams.needsAccount(error))','if (dataSpec.uri.scheme == "scmusic" || !SignedInStreams.needsAccount(error))')
edit(player,'val ours = uri.startsWith(YouTubeBackend.TRACK_PREFIX)','''if(uri.startsWith(CloudAudio.PREFIX)) return base.createMediaSource(
            mediaItem.buildUpon().setMimeType("application/x-mpegURL").build())
        val ours = uri.startsWith(YouTubeBackend.TRACK_PREFIX)''')
edit('ui/SquareApp.kt','playlist.kind == MainViewModel.DetailKind.ARTIST &&\n                            !offlineNow','playlist.kind in listOf(MainViewModel.DetailKind.ARTIST, MainViewModel.DetailKind.PLAYLIST) &&\n                            !offlineNow')

# A Google URL may contain the Music origin as its continue parameter.
# A finished navigation is valid only on the actual HTTPS Music origin.
login='backend/youtube/YouTubeLoginScreen.kt'
edit(login,'import kotlinx.coroutines.launch','''import kotlinx.coroutines.launch
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withTimeoutOrNull''')
edit(login,'    var completing by remember', '''    var problem by remember { mutableStateOf<String?>(null) }
    var generation by remember { mutableStateOf(0) }
    var completing by remember''')
edit(login,'    val close: () -> Unit = {','''    androidx.compose.runtime.DisposableEffect(Unit) {
        onDispose {
            val old = webViewHolder[0]
            webViewHolder[0] = null
            old?.stopLoading()
            old?.webViewClient = WebViewClient()
            old?.webChromeClient = null
            if (completing) account.reapply()
        }
    }
    fun isMusicPage(address: String?): Boolean {
        val uri = address?.let { android.net.Uri.parse(it) } ?: return false
        return uri.scheme == "https" && uri.host == "music.youtube.com" &&
            uri.port in listOf(-1, 443) && uri.userInfo == null
    }
    val close: () -> Unit = {
        generation++''')
edit(login,'if (cookie.isBlank()) {\n            close()','''if (cookie.isBlank()) {
            problem = "O YouTube Music ainda não confirmou o acesso."''')
edit(login,'                account.save(','''                completing = false
                account.save(''')
f=java/login
s=f.read_text()
i=s.index('            YouTube.accountInfo()')
j=s.index('\n        }\n    }',i)
s=s[:i]+'''            var rejected = false
            val verified = withTimeoutOrNull(15000L) {
                val check = YouTube.accountInfo()
                coroutineContext.ensureActive()
                val message = check.exceptionOrNull()?.message.orEmpty()
                rejected = "401" in message || "403" in message
                check.getOrNull()?.name ?: if (!rejected)
                    YouTube.accounts().getOrNull()?.firstOrNull()?.name
                else null
            }
            coroutineContext.ensureActive()
            if (!verified.isNullOrBlank()) {
                keep(verified)
            } else {
                account.reapply()
                completing = false
                problem = if (rejected) "O YouTube recusou a sessão. Entre novamente pelo Google."
                    else "Não foi possível confirmar a conta. Confira a conexão e tente novamente."
            }''' + s[j:]
i=s.index('                                // Landing back')
j=s.index('                                // The page',i)
s=s[:i]+'''                                if (completing || problem != null || webViewHolder[0] !== view ||
                                    !isMusicPage(url) || !isMusicPage(view.url) || url != view.url) return
                                val navigation = generation
''' + s[j:]
f.write_text(s)
edit(login,'                                url?.let', '''                                generation++
                                url?.let''')
edit(login,'                                    val ids = runCatching', '''                                    if (generation != navigation || view !== webViewHolder[0] ||
                                        view.url != url || !isMusicPage(view.url) || completing || problem != null)
                                        return@evaluateJavascript
                                    val ids = runCatching''')
edit(login,'                        settings.javaScriptEnabled = true','''                        settings.domStorageEnabled = true
                        settings.javaScriptEnabled = true''')
edit(login,'            // The account being checked', '''            problem?.let { reason ->
                Box(Modifier.fillMaxSize().background(androidx.compose.ui.graphics.Color(0xFF101012))
                    .clickable(enabled = false) {}, contentAlignment = androidx.compose.ui.Alignment.Center) {
                    androidx.compose.foundation.layout.Column(Modifier.padding(24.dp),
                        horizontalAlignment = androidx.compose.ui.Alignment.CenterHorizontally) {
                        Text(reason, color = ink)
                        androidx.compose.material3.TextButton(onClick = {
                            generation++
                            problem = null
                            webViewHolder[0]?.loadUrl(SIGN_IN_URL)
                        }) { Text("Tentar novamente", color = ink) }
                    }
                }
            }
            // The account being checked''')
edit(login,'if (view?.canGoBack() == true) view.goBack() else complete()', '''if (problem == null && !completing && view?.canGoBack() == true) view.goBack() else close()''')
# A tab bar can change its layout while the screen remains composed.
bar='ui/glass/LiquidBottomTabs.kt'
edit(bar,'(widthPx.floatValue - 8f.dp.toPx()) / tabsCount','((widthPx.floatValue - 8f.dp.toPx()) / tabsCount).coerceAtLeast(1f)')
edit(bar,'var currentIndex by remember(selectedTabIndex)', '''val latestSelection = androidx.compose.runtime.rememberUpdatedState(onTabSelected)
        var currentIndex by remember(tabsCount)''')
edit(bar,'val dampedDragAnimation = remember(animationScope)', 'val dampedDragAnimation = remember(animationScope, tabsCount, density, isLtr)')
edit(bar,'onTabSelected(targetIndex)','latestSelection.value(targetIndex)')
edit(bar,'val interactiveHighlight = remember(animationScope)', 'val interactiveHighlight = remember(animationScope, dampedDragAnimation)')
edit(bar,'pressedScale = 78f / 56f','pressedScale = 1.21f')
edit(bar,'val velocity = dampedDragAnimation.velocity / 10f','val velocity = (dampedDragAnimation.velocity / 10f).coerceIn(-0.16f, 0.16f)')
edit('ui/SquareApp.kt','private const val TAB_SETTLE_MS = 120','private const val TAB_SETTLE_MS = 64')
edit('ui/SquareApp.kt','it * step / 16','it * step / 24')
edit('ui/SquareApp.kt','tween(180, delayMillis = TAB_SETTLE_MS + TAB_EXIT_MS / 2)','tween(150, delayMillis = TAB_SETTLE_MS)')

# Compile the private, in-app video screen against the same extractor and account.
(java/'ui/VideoActivity.kt').write_text(Path(__file__).with_name('VideoActivity.kt').read_text())
ET.SubElement(a,'activity',{ns+'name':'dev.lelonio.square.ui.VideoActivity',
    ns+'exported':'false',ns+'theme':'@style/Theme.Square',
    ns+'configChanges':'orientation|screenSize|smallestScreenSize|keyboardHidden'})
tree.write(manifest,encoding='utf-8',xml_declaration=True)

# The host owns updates. Keep credits, licenses and support in About.
settings = java / 'ui/settings/SettingsScreen.kt'
source = settings.read_text()
begin = source.index('        if (shown == SettingsPage.About) item("version")')
end = source.index('        if (shown == SettingsPage.About) groupHeading(Group.ABOUT', begin)
settings.write_text((source[:begin] + source[end:]).replace('"Misanthropy ${BuildConfig.VERSION_NAME}"', '"Misanthropy"'))

# Music styling for the pinned Compose revision. Only touch presentation files.
def restyle(component, *changes):
    path = java / 'ui' / (component + '.kt')
    source = path.read_text()
    for old, new in changes:
        if old not in source:
            raise ValueError(f'{component}: missing UI anchor {old[:80]}')
        source = source.replace(old, new, 1)
    path.write_text(source)

restyle('theme/Theme',
    ('val accent = if (darkTheme) base.liftFor(DarkBase) else base.deepenFor(LightBase)',
     '''val accent = if (darkTheme)
        androidx.compose.ui.graphics.lerp(base.liftFor(DarkBase), Color.White, 0.90f)
    else androidx.compose.ui.graphics.lerp(base.deepenFor(LightBase), Color.Black, 0.87f)'''),
    ('DarkFilm = Color.White.copy(alpha = 0.10f)', 'DarkFilm = Color.White.copy(alpha = 0.065f)'),
    ('DarkFilmStrong = Color.White.copy(alpha = 0.16f)', 'DarkFilmStrong = Color.White.copy(alpha = 0.12f)'),
    ('Ink.copy(alpha = 0.66f)', 'Ink.copy(alpha = 0.72f)'),
    ('fontSize = 27.sp,\n        lineHeight = 31.sp,', 'fontSize = 24.sp,\n        lineHeight = 29.sp,'),
    ('fontSize = 15.5.sp, fontWeight = FontWeight.Medium', 'fontSize = 15.sp, fontWeight = FontWeight.SemiBold'),
    ('fontSize = 12.sp, fontWeight = FontWeight.Normal', 'fontSize = 12.5.sp, fontWeight = FontWeight.Normal'))
restyle('theme/ArtworkColor',
    ('PageFloor = Color(0xFF0A0A0C)', 'PageFloor = Color(0xFF030304)'),
    ('lerp(accent, ground, 0.7f)', 'lerp(accent, ground, 0.91f)'),
    ('lerp(picked, ground, 0.42f)', 'lerp(picked, ground, 0.79f)'))

# Use album colour near the sleeve, fading into black behind transport controls.
restyle('SquareApp',
    ('scrimFloor = 0.22f,','scrimFloor = 0.38f,'),
    ('''columns = clipColumns,
                            )
                            // Darkened on pause''', '''columns = clipColumns,
                            )
                            Box(Modifier.fillMaxSize().background(
                                Brush.verticalGradient(
                                    0f to Color.Black.copy(alpha = 0.30f),
                                    0.40f to Color.Black.copy(alpha = 0.12f),
                                    0.76f to Color.Black.copy(alpha = 0.65f),
                                    1f to Color.Black.copy(alpha = 0.90f),
                                )
                            ))
                            // Darkened on pause'''))

restyle('components/GlassSearchBar',
    ('RoundedCornerShape(percent = 50)', 'RoundedCornerShape(18.dp)'),
    ('Color.Black.copy(alpha = 0.5f) else Color.White.copy(alpha = 0.5f)',
     'Color.Black.copy(alpha = 0.62f) else Color.White.copy(alpha = 0.67f)'),
    ('.padding(horizontal = 12.dp)', '.padding(horizontal = 16.dp)'))
restyle('components/FilterChip',
    ('val contentColor = if (ink != Color.Unspecified) ink else base.copy(alpha = 0.9f)',
     '''val contentColor = when {
        selected -> if (light) Color.White else Color.Black
        ink != Color.Unspecified -> ink
        else -> base.copy(alpha = 0.86f)
    }'''),
    ('val selectedColor = base.copy(alpha = if (light) 0.1f else 0.3f)', 'val selectedColor = base.copy(alpha = 0.94f)'),
    ('glowColor = if (selected) selectedColor else glowUnselected', 'glowColor = if (selected) base.copy(alpha = 0.12f) else glowUnselected'),
    ('fontWeight = FontWeight.Medium', 'fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium'))

# Compact landscape cards keep more music above the fold on phones.
restyle('home/HomeScreen',
    ('import androidx.compose.foundation.background','import androidx.compose.foundation.background\nimport androidx.compose.foundation.border'),
    ('val shape = RoundedCornerShape(28.dp)\n    Box(', 'val shape = RoundedCornerShape(24.dp)\n    Box('),
    ('.softShadow(shape, elevation = 26.dp, spot = 0.55f)', '''.softShadow(shape, elevation = 12.dp, spot = 0.30f)
            .border(1.dp, Color.White.copy(alpha = 0.12f), shape)'''),
    ('''Box(Modifier.matchParentSize().background(Color.Black.copy(alpha = 0.42f)))

        Column(
            Modifier
                .fillMaxWidth()
                .padding(20.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        )''', '''Box(Modifier.matchParentSize().background(Brush.horizontalGradient(
            listOf(Color.Black.copy(alpha = 0.24f), Color.Black.copy(alpha = 0.84f))
        )))
        Row(
            Modifier.fillMaxWidth().padding(16.dp),
            verticalAlignment = Alignment.CenterVertically,
        )'''),
    ('''.size(COVER_SIZE)
                    .softShadow(RoundedCornerShape(18.dp), elevation = 24.dp, spot = 0.5f),
                corner = 18.dp,
                decodeSize = COVER_SIZE,''','''.size(104.dp)
                    .softShadow(RoundedCornerShape(16.dp), elevation = 10.dp, spot = 0.32f),
                corner = 16.dp,
                decodeSize = 128.dp,'''),
    ('''            Text(
                item.title,
                style = MaterialTheme.typography.headlineLarge,
                color = Color.White,
                textAlign = TextAlign.Center,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.padding(top = 18.dp),
            )
            if (item.subtitle.isNotBlank()) {
                Text(
                    item.subtitle,
                    style = MaterialTheme.typography.bodyMedium,
                    color = Color.White.copy(alpha = 0.76f),
                    textAlign = TextAlign.Center,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.padding(top = 3.dp),
                )
            }''','''            Column(Modifier.weight(1f).padding(start = 16.dp)) {
                Text(
                    item.title,
                    style = MaterialTheme.typography.titleLarge,
                    color = Color.White,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
                if (item.subtitle.isNotBlank()) {
                    Text(
                        item.subtitle,
                        style = MaterialTheme.typography.bodyMedium,
                        color = Color.White.copy(alpha = 0.76f),
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.padding(top = 5.dp),
                    )
                }
            }'''),
    ('Text(text, style = MaterialTheme.typography.headlineLarge)', '''Text(
            text, style = MaterialTheme.typography.headlineLarge.copy(
                fontSize = 22.sp, lineHeight = 26.sp, letterSpacing = (-0.65).sp,
            ),
            maxLines = 2, overflow = TextOverflow.Ellipsis,
        )'''),
    ('.clip(RoundedCornerShape(14.dp))\n            .pressable(onClick)', '''.padding(vertical = 3.dp)
            .clip(RoundedCornerShape(17.dp))
            .background(InkDim.copy(alpha = 0.065f))
            .pressable(onClick)'''),
    ('.padding(vertical = 6.dp, horizontal = 4.dp)', '.padding(vertical = 7.dp, horizontal = 8.dp)'),
    ('corner = 10.dp,\n            decodeSize = 52.dp', 'corner = 12.dp,\n            decodeSize = 52.dp'))
restyle('home/HomeScreen', ('private val COVER_SIZE = 210.dp','private val COVER_SIZE = 104.dp'),
    ('.size(104.dp)\n                    .softShadow(RoundedCornerShape(16.dp)', '.size(COVER_SIZE)\n                    .softShadow(RoundedCornerShape(16.dp)'))

# A static record sleeve with the track initial for missing artwork.
art_file = java / 'ui/components/Artwork.kt'
art_source = art_file.read_text()
start = art_source.index('        Canvas(', art_source.index('private fun GeneratedCover('))
end = art_source.index('\n        Text(', start)
art_file.write_text(art_source[:start] + '''        Canvas(Modifier.fillMaxSize()) {
            val radius = size.minDimension * 0.45f
            val shine = 0.16f + (seed % 5) * 0.025f
            val dark = Color(0xFF101013)
            val silver = Color.White.copy(alpha = shine)
            drawRect(Color(0xFF19191C))
            drawCircle(dark, radius)
            drawCircle(Brush.sweepGradient(listOf(
                Color.Transparent, silver, Color.Transparent, Color.Transparent,
                silver, Color.Transparent, Color.Transparent,
            )), radius)
            val stroke = androidx.compose.ui.graphics.drawscope.Stroke(width = 1f)
            if (size.minDimension > 120f) {
                for (groove in 7..17) {
                    drawCircle(Color.Black.copy(alpha = 0.22f), radius * groove / 18f, style = stroke)
                }
            }
            drawCircle(Color.White.copy(alpha = 0.16f), radius, style = stroke)
            drawCircle(Color(0xFFEDECE9), radius * 0.34f)
        }
''' + art_source[end:])
restyle('components/Artwork',
    ('(sizeHint(corner)).toSp()', '(sizeHint(corner) * 0.44f).toSp()'),
    ('color = Color.White.copy(alpha = 0.20f),\n            textAlign = TextAlign.Center,',
     'color = Color(0xFF16161A),\n            textAlign = TextAlign.Center,'))

restyle('player/PlayerScreen',
    ('surfaceColor = LocalPlayerFilm.current,\n                                shape = RoundedCornerShape(50)',
     'surfaceColor = Color.White.copy(alpha = 0.075f),\n                                shape = RoundedCornerShape(22.dp)'),
    ('Modifier.padding(start = 22.dp, end = 10.dp, top = 12.dp, bottom = 12.dp)',
     'Modifier.padding(start = 16.dp, end = 8.dp, top = 12.dp, bottom = 12.dp)'),
    ('text = title,\n                style = MaterialTheme.typography.titleLarge,',
     '''text = title,
                style = MaterialTheme.typography.titleLarge.copy(
                    fontSize = 20.sp, fontWeight = FontWeight.SemiBold,
                    letterSpacing = (-0.55).sp,
                ),'''),
    ('targetValue = if (state.isPlaying) 1f else 0.88f', 'targetValue = if (state.isPlaying) 1f else 0.955f'),
    ('RoundedCornerShape(26.dp),\n                        elevation = (10 + 30 * playingLift).dp',
     'RoundedCornerShape(22.dp),\n                        elevation = (8 + 16 * playingLift).dp'),
    ('                    ),\n                corner = 26.dp,',
     '''                    )
                    .border(1.dp, Color.White.copy(alpha = 0.12f), RoundedCornerShape(22.dp)),
                corner = 22.dp,'''),
    ('size = 62.dp,', 'size = 54.dp,'),
    ('size = 62.dp,', 'size = 54.dp,'),
    ('RoundGlassButton(backdrop = backdrop, size = 76.dp, onClick = onTogglePlay)',
     'RoundGlassButton(backdrop = backdrop, size = 76.dp, face = Color(0xFFF5F5F6), onClick = onTogglePlay)'),
    ('color = LocalContentColor.current.copy(alpha = 0.5f)', 'color = Color.Black.copy(alpha = 0.56f)'),
    ('modifier = Modifier.size(34.dp),\n                        )\n                    }\n                }\n            }\n            }\n\n            RoundGlassButton(',
     '''tint = Color(0xFF101012),
                            modifier = Modifier.size(34.dp),
                        )
                    }
                }
            }
            }

            RoundGlassButton('''),
    ('''    onLongClick: (() -> Unit)? = null,
    content: @Composable () -> Unit,
) {
    LiquidButton(
        onClick = { if (enabled) onClick() },''','''    onLongClick: (() -> Unit)? = null,
    face: Color = Color.Unspecified,
    content: @Composable () -> Unit,
) {
    LiquidButton(
        surfaceColor = face,
        onClick = { if (enabled) onClick() },'''))
restyle('player/MiniPlayer',
    ('val shape = RoundedCornerShape(22.dp)', 'val shape = RoundedCornerShape(19.dp)'),
    ('elevation = 20.dp, spot = 0.26f', 'elevation = 12.dp, spot = 0.22f'),
    ('corner = 9.dp,', 'corner = 11.dp,'),
    ('style = MaterialTheme.typography.titleSmall,','style = MaterialTheme.typography.titleMedium,'),
    ('color = MaterialTheme.colorScheme.primary,','color = MiniPlayerInk,'))
restyle('player/FloatingMiniPlayer',
    ('if (isPressed) 1.04f else 1f', 'if (isPressed) 1.018f else 1f'),
    ('corner = 9.dp,', 'corner = 11.dp,'),
    ('''MaterialTheme.typography.bodyMedium,
                        MaterialTheme.typography.bodySmall,''',
     '''MaterialTheme.typography.bodyMedium.copy(fontSize = 14.sp, fontWeight = androidx.compose.ui.text.font.FontWeight.SemiBold),
                        MaterialTheme.typography.bodySmall.copy(fontWeight = androidx.compose.ui.text.font.FontWeight.Medium),'''),
    ('color = MaterialTheme.colorScheme.primary,', 'color = contentColor,'))
restyle('player/QueueList',
    ('.background(if (selected) GlassInk.copy(alpha = 0.12f) else androidx.compose.ui.graphics.Color.Transparent)',
     '.background(if (selected) GlassInk.copy(alpha = 0.13f) else androidx.compose.ui.graphics.Color.Transparent, RoundedCornerShape(16.dp))'),
    ('.padding(start = 18.dp, end = 6.dp, top = 6.dp, bottom = 6.dp)',
     '.padding(start = 16.dp, end = 8.dp, top = 8.dp, bottom = 8.dp)'))
