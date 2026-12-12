import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.oitodoze.app812',
  appName: 'Misanthropy',
  webDir: 'dist',
  backgroundColor: '#000000',
  android: {
    backgroundColor: '#000000',
    allowMixedContent: false,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    CapacitorHttp: { enabled: false },
    SystemBars: { insetsHandling: 'css', style: 'DARK', initialViewportFitValueHint: 'cover' },
    LocalNotifications: { smallIcon: 'ic_stat_812', iconColor: '#64D2FF' },
    SplashScreen: { launchShowDuration: 1500, launchAutoHide: false, backgroundColor: '#000000', showSpinner: false, androidScaleType: 'CENTER_CROP' },
  },
};

export default config;
