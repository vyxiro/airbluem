// Capacitor Hybrid Shell configuration for Airlume (Option B: Lite APK / Low-End TV / Lite Unsigned IPA)
// Run `npx cap add android && npx cap add ios` once, then `npm run cap:sync`.
const serverUrl = process.env.AIRLUME_SERVER_URL || undefined;

const config = {
  appId: 'app.airlume.client',
  appName: 'Airlume',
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
    backgroundColor: '#000000',
  },
  ios: {
    contentInset: 'automatic',
    backgroundColor: '#000000',
    allowsLinkPreview: false,
    preferredContentMode: 'mobile',
  },
};

export default config;
