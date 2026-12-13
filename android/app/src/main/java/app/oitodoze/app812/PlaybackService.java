package app.oitodoze.app812;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.support.v4.media.MediaMetadataCompat;
import android.support.v4.media.session.MediaSessionCompat;
import android.support.v4.media.session.PlaybackStateCompat;
import androidx.core.app.NotificationCompat;
import androidx.media.app.NotificationCompat.MediaStyle;

/**
 * Keeps the app alive while music plays with the screen off: a media foreground service holding a
 * CPU + Wi-Fi lock, with a MediaSession so the lock screen, headphones and the notification control it.
 * The audio itself plays in the WebView; buttons are forwarded to JS through PlaybackPlugin.
 */
public class PlaybackService extends Service {
    static final String CH = "playback";
    static PlaybackService self;
    MediaSessionCompat session;
    PowerManager.WakeLock wake;
    WifiManager.WifiLock wifi;
    String title = "", artist = "";
    Bitmap art;
    boolean playing;
    long pos, dur;

    @Override public void onCreate() {
        super.onCreate();
        self = this;
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= 26) nm.createNotificationChannel(new NotificationChannel(CH, "Música", NotificationManager.IMPORTANCE_LOW));
        session = new MediaSessionCompat(this, "Void");
        session.setCallback(new MediaSessionCompat.Callback() {
            @Override public void onPlay() { PlaybackPlugin.emit("play"); }
            @Override public void onPause() { PlaybackPlugin.emit("pause"); }
            @Override public void onSkipToNext() { PlaybackPlugin.emit("next"); }
            @Override public void onSkipToPrevious() { PlaybackPlugin.emit("prev"); }
            @Override public void onStop() { PlaybackPlugin.emit("pause"); }
            @Override public void onSeekTo(long ms) { PlaybackPlugin.emit("seek:" + ms); }
        });
        session.setActive(true);
        wake = ((PowerManager) getSystemService(Context.POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "app812:playback");
        wifi = ((WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE)).createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "app812:playback");
    }

    void update() {
        session.setMetadata(new MediaMetadataCompat.Builder()
            .putString(MediaMetadataCompat.METADATA_KEY_TITLE, title)
            .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, artist)
            .putLong(MediaMetadataCompat.METADATA_KEY_DURATION, dur)
            .putBitmap(MediaMetadataCompat.METADATA_KEY_ALBUM_ART, art).build());
        session.setPlaybackState(new PlaybackStateCompat.Builder()
            .setActions(PlaybackStateCompat.ACTION_PLAY | PlaybackStateCompat.ACTION_PAUSE | PlaybackStateCompat.ACTION_PLAY_PAUSE
                | PlaybackStateCompat.ACTION_SKIP_TO_NEXT | PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS | PlaybackStateCompat.ACTION_SEEK_TO)
            .setState(playing ? PlaybackStateCompat.STATE_PLAYING : PlaybackStateCompat.STATE_PAUSED, pos, playing ? 1f : 0f).build());
        Intent open = getPackageManager().getLaunchIntentForPackage(getPackageName());
        PendingIntent pi = PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification n = new NotificationCompat.Builder(this, CH)
            .setSmallIcon(getApplicationInfo().icon).setContentTitle(title).setContentText(artist).setLargeIcon(art)
            .setContentIntent(pi).setOngoing(playing).setSilent(true).setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .addAction(android.R.drawable.ic_media_previous, "Anterior", action(PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS))
            .addAction(playing ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play, playing ? "Pausar" : "Tocar", action(PlaybackStateCompat.ACTION_PLAY_PAUSE))
            .addAction(android.R.drawable.ic_media_next, "Próxima", action(PlaybackStateCompat.ACTION_SKIP_TO_NEXT))
            .setStyle(new MediaStyle().setMediaSession(session.getSessionToken()).setShowActionsInCompactView(0, 1, 2)).build();
        if (Build.VERSION.SDK_INT >= 29) startForeground(812, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        else startForeground(812, n);
        if (playing) { if (!wake.isHeld()) wake.acquire(6 * 60 * 60 * 1000L); if (!wifi.isHeld()) wifi.acquire(); }
        else { if (wake.isHeld()) wake.release(); if (wifi.isHeld()) wifi.release(); }
    }

    PendingIntent action(long a) {
        return androidx.media.session.MediaButtonReceiver.buildMediaButtonPendingIntent(this, a);
    }

    @Override public int onStartCommand(Intent i, int flags, int id) {
        androidx.media.session.MediaButtonReceiver.handleIntent(session, i);
        update();
        return START_NOT_STICKY;
    }

    @Override public void onDestroy() {
        self = null;
        if (wake.isHeld()) wake.release();
        if (wifi.isHeld()) wifi.release();
        session.release();
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent i) { return null; }
}
