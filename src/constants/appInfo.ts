export const APP_NAME = 'Wheel of Fortune';

export const APP_SUBTITLE = 'Classroom Edition';

export const APP_VERSION: string =
  typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0';

export const APP_BUNDLE_ID: string =
  typeof __APP_BUNDLE_ID__ !== 'undefined' ? __APP_BUNDLE_ID__ : 'com.classroom.wheeloffortune';

export const APP_DESCRIPTION =
  'Interactive Wheel of Fortune game show designed for classrooms with offline saved games, dual-screen TV hosting, and playful animations.';

/**
 * Detects whether the app is running inside the Capacitor Android shell
 * (native platform or the Android presenter bridge) versus a browser tab.
 */
export function detectRuntimePlatform(): 'Android App' | 'Web App' {
  if (typeof window === 'undefined') return 'Web App';

  const host = window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean };
    __ANDROID_PRESENTER_BRIDGE__?: unknown;
  };

  const isCapacitorNative = Boolean(host.Capacitor?.isNativePlatform?.());
  const isAndroidBridge = Boolean(host.__ANDROID_PRESENTER_BRIDGE__);

  return isCapacitorNative || isAndroidBridge ? 'Android App' : 'Web App';
}
