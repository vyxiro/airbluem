// Zero-bloat Native iOS/Android Capacitor 7 Bridge (with clean Web API fallbacks).
// Adds zero bytes of npm plugin bloat to the web bundle while activating full native
// StatusBar, SplashScreen, Haptics, ScreenOrientation, and KeepAwake inside the IPA & APK.

interface CapacitorWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    getPlatform?: () => string;
    Plugins?: {
      StatusBar?: {
        setStyle?: (opts: { style: 'DARK' | 'LIGHT' | 'DEFAULT' }) => Promise<void>;
        setBackgroundColor?: (opts: { color: string }) => Promise<void>;
        setOverlaysWebView?: (opts: { overlay: boolean }) => Promise<void>;
        hide?: () => Promise<void>;
        show?: () => Promise<void>;
      };
      SplashScreen?: {
        hide?: (opts?: { fadeOutDuration?: number }) => Promise<void>;
      };
      Haptics?: {
        impact?: (opts: { style: 'LIGHT' | 'MEDIUM' | 'HEAVY' }) => Promise<void>;
      };
      ScreenOrientation?: {
        lock?: (opts: { orientation: 'landscape' | 'portrait' | 'landscape-primary' }) => Promise<void>;
        unlock?: () => Promise<void>;
      };
      KeepAwake?: {
        keepAwake?: () => Promise<void>;
        allowSleep?: () => Promise<void>;
      };
    };
  };
}

let webWakeLock: { release?: () => Promise<void> } | null = null;

function getPlugins() {
  return (window as CapacitorWindow).Capacitor?.Plugins;
}

export function isNativeApp(): boolean {
  try {
    return Boolean((window as CapacitorWindow).Capacitor?.isNativePlatform?.());
  } catch {
    return false;
  }
}

export function initNativeShell(): void {
  const plugins = getPlugins();
  if (!plugins) return;
  try {
    void plugins.StatusBar?.setOverlaysWebView?.({ overlay: true }).catch(() => {});
    void plugins.StatusBar?.setStyle?.({ style: 'DARK' }).catch(() => {});
    void plugins.StatusBar?.setBackgroundColor?.({ color: '#050507' }).catch(() => {});
    // Smoothly dismiss native splash screen right as AirBluem mounts
    window.setTimeout(() => {
      void plugins.SplashScreen?.hide?.({ fadeOutDuration: 280 }).catch(() => {});
    }, 120);
  } catch {
    // ignore native plugin errors
  }
}

export function hapticTap(style: 'light' | 'medium' = 'light'): void {
  const plugins = getPlugins();
  if (plugins?.Haptics?.impact) {
    void plugins.Haptics.impact({ style: style === 'medium' ? 'MEDIUM' : 'LIGHT' }).catch(() => {});
    return;
  }
  // Subtle Android Web fallback
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(style === 'medium' ? 16 : 8);
    }
  } catch {
    // ignore
  }
}

export async function setKeepAwake(active: boolean): Promise<void> {
  const plugins = getPlugins();
  if (plugins?.KeepAwake) {
    try {
      if (active) await plugins.KeepAwake.keepAwake?.();
      else await plugins.KeepAwake.allowSleep?.();
      return;
    } catch {
      // fall through to Web WakeLock
    }
  }
  // Standard browser Wake Lock API fallback
  try {
    const wl = (navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<{ release?: () => Promise<void> }> } }).wakeLock;
    if (active && wl && !webWakeLock) {
      webWakeLock = await wl.request('screen');
    } else if (!active && webWakeLock) {
      await webWakeLock.release?.();
      webWakeLock = null;
    }
  } catch {
    // ignore if unsupported or blocked
  }
}

export async function setPlayerFullscreenChrome(fullscreen: boolean): Promise<void> {
  const plugins = getPlugins();
  try {
    if (fullscreen) {
      await plugins?.StatusBar?.hide?.().catch(() => {});
      if (plugins?.ScreenOrientation?.lock) {
        await plugins.ScreenOrientation.lock({ orientation: 'landscape' }).catch(() => {});
      } else {
        await (screen.orientation as { lock?: (o: string) => Promise<void> } | undefined)?.lock?.('landscape').catch(() => {});
      }
    } else {
      await plugins?.StatusBar?.show?.().catch(() => {});
      await plugins?.StatusBar?.setStyle?.({ style: 'DARK' }).catch(() => {});
      if (plugins?.ScreenOrientation?.unlock) {
        await plugins.ScreenOrientation.unlock().catch(() => {});
      } else {
        (screen.orientation as { unlock?: () => void } | undefined)?.unlock?.();
      }
    }
  } catch {
    // ignore on desktop / unsupported browsers
  }
}
