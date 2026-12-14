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
