// Capacitor Hybrid Shell configuration for AirBluem (Option B: Lite APK / Low-End TV / Lite Unsigned IPA)
const serverUrl = process.env.AIRBLUEM_SERVER_URL || process.env.AIRLUME_SERVER_URL || undefined;

const config = {
  appId: 'app.airbluem.client',
  appName: 'AirBluem',
  webDir: 'dist',
  bundledWebRuntime: false,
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
    contentInset: 'automatic',
    backgroundColor: '#050507',
    allowsLinkPreview: false,
    preferredContentMode: 'mobile',
  },
};

export default config;
