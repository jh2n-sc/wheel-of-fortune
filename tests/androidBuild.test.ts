import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const ROOT_DIR = path.resolve(__dirname, '..');
const ANDROID_DIR = path.join(ROOT_DIR, 'android');
const APK_PATH = path.join(ANDROID_DIR, 'app/build/outputs/apk/debug/app-debug.apk');

function findSourceFile(dir: string, filenamePattern: RegExp): string | null {
  if (!fs.existsSync(dir)) return null;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const found = findSourceFile(full, filenamePattern);
      if (found) return found;
    } else if (filenamePattern.test(entry.name)) {
      return full;
    }
  }
  return null;
}

describe('Suite C: Capacitor Android Project, Native Presentation & APK Artifact', () => {
  it('C1: capacitor.config.ts exists with valid appId, appName, webDir, and dark backgroundColor', () => {
    const configPath = path.join(ROOT_DIR, 'capacitor.config.ts');
    expect(fs.existsSync(configPath), 'capacitor.config.ts must exist').toBe(true);
    const content = fs.readFileSync(configPath, 'utf8');
    expect(content).toContain("appId: 'com.classroom.wheeloffortune'");
    expect(content).toMatch(/appName:\s*['"]Wheel of Fortune['"]/);
    expect(content).toMatch(/webDir:\s*['"]dist['"]/);
    expect(content).toMatch(/#020617/i);
  });

  it('C2.1: AndroidManifest.xml declares INTERNET, ACCESS_NETWORK_STATE, and configChanges on MainActivity', () => {
    const manifestPath = path.join(ANDROID_DIR, 'app/src/main/AndroidManifest.xml');
    expect(fs.existsSync(manifestPath), 'AndroidManifest.xml must exist').toBe(true);
    const manifest = fs.readFileSync(manifestPath, 'utf8');
    expect(manifest).toContain('android.permission.INTERNET');
    expect(manifest).toContain('android.permission.ACCESS_NETWORK_STATE');
    expect(manifest).toContain('android:configChanges');
    expect(manifest).toContain('screenSize');
  });

  it('C2.2: MainActivity implements DisplayManager listener and __ANDROID_PRESENTER_BRIDGE__ relay', () => {
    const javaRoot = path.join(ANDROID_DIR, 'app/src/main/java');
    const mainActivityPath = findSourceFile(javaRoot, /^MainActivity\.(java|kt)$/);
    expect(mainActivityPath, 'MainActivity source file must exist').toBeTruthy();

    const code = fs.readFileSync(mainActivityPath!, 'utf8');
    expect(code).toContain('BridgeActivity');
    expect(code).toContain('DisplayManager');
    expect(code).toContain('DISPLAY_CATEGORY_PRESENTATION');
    expect(code).toContain('__ANDROID_PRESENTER_BRIDGE__');
    expect(code).toContain('__onAndroidPresenterMessage');
    expect(code).toContain('__onAndroidDisplayChanged');
  });

  it('C2.3: TvPresentation extends android.app.Presentation and hosts a ?view=tv WebView with native bridge', () => {
    const javaRoot = path.join(ANDROID_DIR, 'app/src/main/java');
    const presentationPath = findSourceFile(javaRoot, /^TvPresentation\.(java|kt)$/);
    expect(presentationPath, 'TvPresentation source file must exist').toBeTruthy();

    const code = fs.readFileSync(presentationPath!, 'utf8');
    expect(code).toContain('Presentation');
    expect(code).toContain('WebView');
    expect(code).toContain('view=tv');
    expect(code).toContain('__ANDROID_PRESENTER_BRIDGE__');
  });

  it('C3: compiled app-debug.apk exists, bundles web dist assets, and passes aapt2 badging verification', () => {
    expect(fs.existsSync(APK_PATH), `Expected compiled APK at ${APK_PATH}`).toBe(true);
    const stat = fs.statSync(APK_PATH);
    expect(stat.size).toBeGreaterThan(500_000);

    // Inspect zip entries inside the APK
    const zipListing = execFileSync('unzip', ['-l', APK_PATH], { encoding: 'utf8' });
    expect(zipListing).toContain('AndroidManifest.xml');
    expect(zipListing).toContain('classes.dex');
    expect(zipListing).toContain('assets/public/index.html');
    expect(zipListing).toMatch(/assets\/public\/assets\/.*\.js/);
    expect(zipListing).toMatch(/assets\/public\/assets\/.*\.css/);

    // Verify APK manifest metadata with aapt2
    const sdkRoot = process.env.ANDROID_HOME || '/home/jhan/Android/Sdk';
    const aapt2Candidates = [
      path.join(sdkRoot, 'build-tools/34.0.0/aapt2'),
      path.join(sdkRoot, 'build-tools/36.0.0/aapt2'),
    ];
    const aapt2 = aapt2Candidates.find((p) => fs.existsSync(p));
    expect(aapt2, 'aapt2 tool should be installed in Android SDK build-tools').toBeTruthy();

    const badging = execFileSync(aapt2!, ['dump', 'badging', APK_PATH], { encoding: 'utf8' });
    expect(badging).toContain("package: name='com.classroom.wheeloffortune'");
    expect(badging).toContain('launchable-activity:');
    expect(badging).toMatch(/sdkVersion:'\d+'/);
    expect(badging).toMatch(/targetSdkVersion:'\d+'/);
  });
});
