# Add project specific ProGuard rules here.
# You can control the set of applied configuration files using the
# proguardFiles setting in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# If your project uses WebView with JS, uncomment the following
# and specify the fully qualified class name to the JavaScript interface
# class:
#-keepclassmembers class fqcn.of.javascript.interface.for.webview {
#   public *;
#}

# Uncomment this to preserve the line number information for
# debugging stack traces.
#-keepattributes SourceFile,LineNumberTable

# If you keep the line number information, uncomment this to
# hide the original source file name.
#-renamesourcefileattribute SourceFile

# 812 native plugins
-keep class app.oitodoze.app812.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin public class * { *; }

# Manifest entry points verified against the final APK.
-keepnames class dev.lelonio.square.SquareApplication
-keepnames class dev.lelonio.square.ui.MainActivity
-keepnames class dev.lelonio.square.playback.PlaybackService

# Room resolves WorkDatabase_Impl by name during WorkManager's startup provider.
-keep class androidx.work.impl.WorkDatabase { *; }
-keep class androidx.work.impl.WorkDatabase_Impl { *; }
-keep class androidx.work.impl.WorkDatabase_Impl$* { *; }
-keep class * extends androidx.room.RoomDatabase { *; }
-keepnames class dev.lelonio.square.ui.VideoActivity

-keep class com.termux.terminal.JNI { *; }
-keepnames class app.oitodoze.app812.ConsoleActivity
