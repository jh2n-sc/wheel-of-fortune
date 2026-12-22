import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT_DIR = path.resolve(__dirname, '..');
const RES_DIR = path.join(ROOT_DIR, 'android/app/src/main/res');

// SHA-256 hashes of the default Capacitor template icons before replacing with the custom Wheel logo
const DEFAULT_CAPACITOR_XXXHDPI_LAUNCHER_SHA =
  '87cb2f2ffe992652bb4fa768c73719a37b5852ab17fbf8e170e888f7a42b0761';
const DEFAULT_CAPACITOR_XXXHDPI_FG_SHA =
  'bd24fd383253bf8d43f0a81f11c071d76d1d555114376dd647cd9fb38fa0a9da';
const DEFAULT_CAPACITOR_SPLASH_SHA =
  '5cf98b4451bd99b20df26f9e608a46946118be6b0ae90762f9ca1786a30c76ff';

function sha256(filePath: string): string {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function readPngDimensions(filePath: string): { width: number; height: number } {
  const buf = fs.readFileSync(filePath);
  // PNG signature: 89 50 4E 47 0D 0A 1A 0A, IHDR width at offset 16, height at offset 20 (big-endian)
  expect(buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe(
    true
  );
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

describe('Suite H: Uploaded App Logo & Android Launcher Icons', () => {
  it('H1: src/assets/images/app_logo.jpg and public/app-logo.png exist and are valid non-empty images', () => {
    const srcLogo = path.join(ROOT_DIR, 'src/assets/images/app_logo.jpg');
    expect(fs.existsSync(srcLogo), 'src/assets/images/app_logo.jpg must exist').toBe(true);
    expect(fs.statSync(srcLogo).size).toBeGreaterThan(50_000);

    const publicLogo = path.join(ROOT_DIR, 'public/app-logo.png');
    expect(fs.existsSync(publicLogo), 'public/app-logo.png must exist for favicon/PWA').toBe(true);
    const dims = readPngDimensions(publicLogo);
    expect(dims.width).toBeGreaterThanOrEqual(192);
    expect(dims.height).toBeGreaterThanOrEqual(192);
  });

  it('H2: index.html links /app-logo.png as the application icon', () => {
    const html = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8');
    expect(html).toMatch(/<link[^>]+rel="icon"[^>]+href="[^"]*app-logo\.png"/i);
  });

  it('H3: all Android density launcher icons & splash screen are replaced with the uploaded logo at exact dimensions', () => {
    const expectedDensities: Array<{ dir: string; iconPx: number; fgPx: number }> = [
      { dir: 'mipmap-mdpi', iconPx: 48, fgPx: 108 },
      { dir: 'mipmap-hdpi', iconPx: 72, fgPx: 162 },
      { dir: 'mipmap-xhdpi', iconPx: 96, fgPx: 216 },
      { dir: 'mipmap-xxhdpi', iconPx: 144, fgPx: 324 },
      { dir: 'mipmap-xxxhdpi', iconPx: 192, fgPx: 432 },
    ];

    for (const { dir, iconPx, fgPx } of expectedDensities) {
      const iconPath = path.join(RES_DIR, dir, 'ic_launcher.png');
      const roundPath = path.join(RES_DIR, dir, 'ic_launcher_round.png');
      const fgPath = path.join(RES_DIR, dir, 'ic_launcher_foreground.png');

      expect(fs.existsSync(iconPath), `${dir}/ic_launcher.png must exist`).toBe(true);
      expect(fs.existsSync(roundPath), `${dir}/ic_launcher_round.png must exist`).toBe(true);
      expect(fs.existsSync(fgPath), `${dir}/ic_launcher_foreground.png must exist`).toBe(true);

      expect(readPngDimensions(iconPath)).toEqual({ width: iconPx, height: iconPx });
      expect(readPngDimensions(roundPath)).toEqual({ width: iconPx, height: iconPx });
      expect(readPngDimensions(fgPath)).toEqual({ width: fgPx, height: fgPx });
    }

    // Confirm default Capacitor placeholder icons were genuinely replaced
    expect(sha256(path.join(RES_DIR, 'mipmap-xxxhdpi/ic_launcher.png'))).not.toBe(
      DEFAULT_CAPACITOR_XXXHDPI_LAUNCHER_SHA
    );
    expect(sha256(path.join(RES_DIR, 'mipmap-xxxhdpi/ic_launcher_foreground.png'))).not.toBe(
      DEFAULT_CAPACITOR_XXXHDPI_FG_SHA
    );
    expect(sha256(path.join(RES_DIR, 'drawable/splash.png'))).not.toBe(DEFAULT_CAPACITOR_SPLASH_SHA);

    // Adaptive icon background matches dark studio navy
    const bgXml = fs.readFileSync(
      path.join(RES_DIR, 'values/ic_launcher_background.xml'),
      'utf8'
    );
    expect(bgXml).toMatch(/#020617/i);
  });
});
