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
    backgroundColor: '#000000',
  },
  ios: {
    contentInset: 'never',
    backgroundColor: '#000000',
    allowsLinkPreview: false,
    preferredContentMode: 'mobile',
    scrollEnabled: true,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 600,
      launchAutoHide: true,
      launchFadeOutDuration: 280,
      backgroundColor: '#000000',
      showSpinner: false,
      splashFullScreen: true,
      splashImmersive: true,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#000000',
      overlaysWebView: true,
    },
  },
};

export default config;
