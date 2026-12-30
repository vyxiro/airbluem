// Capacitor Hybrid Shell configuration for AirBluem (Exact-UI Android APK, TV APK & Native-Plugin iOS Unsigned IPA)
const serverUrl = process.env.AIRBLUEM_SERVER_URL || undefined;

const config = {
  appId: 'app.airbluem.client',
  appName: 'AirBluem',
  webDir: 'dist',
  server: serverUrl
    ? {
        url: serverUrl,
        cleartext: true,
        allowNavigation: ['*'],
      }
    : {
        androidScheme: 'https',
        iosScheme: 'capacitor',
      },
  android: {
    allowMixedContent: true,
    webContentsDebuggingEnabled: false,
    backgroundColor: '#050507',
  },
  ios: {
    contentInset: 'never',
    backgroundColor: '#050507',
    allowsLinkPreview: false,
    preferredContentMode: 'mobile',
    scrollEnabled: true,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 600,
      launchAutoHide: true,
      launchFadeOutDuration: 280,
      backgroundColor: '#050507',
      showSpinner: false,
      splashFullScreen: true,
      splashImmersive: true,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#050507',
      overlaysWebView: true,
    },
  },
};

export default config;
