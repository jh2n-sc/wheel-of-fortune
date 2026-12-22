import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Static contract tests for UI/motion standards (Wave 0-A).
 * These read source files directly and enforce architectural constraints
 * that cannot be verified through runtime component tests alone.
 *
 * Many of these will FAIL until Wave 1 production changes land (Red phase).
 */

const ROOT_DIR = path.resolve(__dirname, '..');

function readProjectFile(relativePath: string): string {
  const absolutePath = path.join(ROOT_DIR, relativePath);
  expect(
    fs.existsSync(absolutePath),
    `Expected file to exist: ${relativePath}`
  ).toBe(true);
  return fs.readFileSync(absolutePath, 'utf8');
}

const UI_COMPONENT_FILES = [
  'src/App.tsx',
  'src/components/SavedSettingsPanel.tsx',
  'src/components/CreatePanel.tsx',
  'src/components/SettingsPanel.tsx',
  'src/components/TutorialDemoPanel.tsx',
] as const;

describe('Suite W0-A3: UI/Motion Contract — src/index.css', () => {
  it('declares @custom-variant dark immediately after @import "tailwindcss"', () => {
    const css = readProjectFile('src/index.css');
    const lines = css.split('\n');

    const importIdx = lines.findIndex((l) =>
      l.trim().startsWith('@import "tailwindcss"')
    );
    expect(importIdx, '@import "tailwindcss"; must be present').toBeGreaterThanOrEqual(0);

    // The very next non-empty line must be the @custom-variant dark declaration.
    let nextIdx = importIdx + 1;
    while (nextIdx < lines.length && lines[nextIdx].trim() === '') nextIdx++;

    expect(
      lines[nextIdx]?.trim(),
      '@custom-variant dark must immediately follow @import "tailwindcss"'
    ).toBe('@custom-variant dark (&:where(.dark, .dark *));');
  });

  it('contains NO !important rules for theme inversion', () => {
    const css = readProjectFile('src/index.css');
    expect(css).not.toMatch(/!important/);
  });

  it('defines exact Emil Kowalski motion curve tokens', () => {
    const css = readProjectFile('src/index.css');

    expect(css).toContain('--ease-out: cubic-bezier(0.23, 1, 0.32, 1);');
    expect(css).toContain('--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);');
    expect(css).toContain('--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);');
  });

  it('defines better-ui surface tokens for both Light (:root) and Dark (.dark)', () => {
    const css = readProjectFile('src/index.css');

    // Light theme (:root) tokens
    const rootBlock = css.match(/:root\s*\{([\s\S]*?)\}/);
    expect(rootBlock, ':root block must exist').toBeTruthy();
    const rootContent = rootBlock![1];

    expect(rootContent).toMatch(/--shadow-border\s*:/);
    expect(rootContent).toMatch(/--shadow-border-hover\s*:/);
    expect(rootContent).toContain('--image-outline: oklch(0 0 0 / 0.1);');

    // Dark theme (.dark) tokens
    const darkBlock = css.match(/\.dark\s*\{([\s\S]*?)\}/);
    expect(darkBlock, '.dark block must exist').toBeTruthy();
    const darkContent = darkBlock![1];

    expect(darkContent).toMatch(/--shadow-border\s*:/);
    expect(darkContent).toMatch(/--shadow-border-hover\s*:/);
    expect(darkContent).toContain('--image-outline: oklch(1 0 0 / 0.1);');
  });

  it('declares prefers-reduced-motion AND data-reduced-motion handling that removes movement without disabling all feedback', () => {
    const css = readProjectFile('src/index.css');

    // Must handle the OS-level media query
    expect(css).toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)/);

    // Must handle the explicit data attribute override
    expect(css).toMatch(/data-reduced-motion=["']?true["']?/);

    // The reduced-motion block should target transforms/animations, not blanket
    // `* { animation: none; transition: none; }` which would kill all feedback.
    const reducedBlock = css.match(
      /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{([\s\S]*?)\n\}/
    );
    expect(reducedBlock, 'prefers-reduced-motion block must exist').toBeTruthy();

    const blockContent = reducedBlock![1];
    // Should neutralize transforms/animations but NOT set `transition: none` on
    // everything (which would remove opacity/color feedback entirely).
    expect(blockContent).not.toMatch(/transition\s*:\s*none\s*!?:?\s*;?\s*\}/);
  });
});

describe('Suite W0-A3: UI/Motion Contract — index.html', () => {
  it('preserves viewport-fit=cover and interactive-widget=resizes-content, never disables zoom', () => {
    const html = readProjectFile('index.html');

    expect(html).toContain('viewport-fit=cover');
    expect(html).toContain('interactive-widget=resizes-content');

    // Zoom must never be disabled (accessibility requirement)
    expect(html).not.toMatch(/user-scalable\s*=\s*no/i);
    expect(html).not.toMatch(/maximum-scale\s*=\s*1(?:\.0)?\b/i);
  });

  it('sets light theme-color to #F8FAFC and dark theme-color to #020617', () => {
    const html = readProjectFile('index.html');

    // Light theme-color meta tag
    const lightThemeColor = html.match(
      /<meta[^>]+name=["']theme-color["'][^>]+media=["']\(prefers-color-scheme:\s*light\)["'][^>]+content=["']([^"']+)["']/i
    ) ?? html.match(
      /<meta[^>]+media=["']\(prefers-color-scheme:\s*light\)["'][^>]+name=["']theme-color["'][^>]+content=["']([^"']+)["']/i
    );
    expect(lightThemeColor, 'light theme-color meta tag must exist').toBeTruthy();
    expect(lightThemeColor![1].toUpperCase()).toBe('#F8FAFC');

    // Dark theme-color meta tag
    const darkThemeColor = html.match(
      /<meta[^>]+name=["']theme-color["'][^>]+media=["']\(prefers-color-scheme:\s*dark\)["'][^>]+content=["']([^"']+)["']/i
    ) ?? html.match(
      /<meta[^>]+media=["']\(prefers-color-scheme:\s*dark\)["'][^>]+name=["']theme-color["'][^>]+content=["']([^"']+)["']/i
    );
    expect(darkThemeColor, 'dark theme-color meta tag must exist').toBeTruthy();
    expect(darkThemeColor![1].toUpperCase()).toBe('#020617');
  });

  it('uses Light-first body background (bg-slate-50) paired with dark:bg-slate-950', () => {
    const html = readProjectFile('index.html');

    const bodyMatch = html.match(/<body[^>]*class=["']([^"']+)["']/i);
    expect(bodyMatch, '<body> must have a class attribute').toBeTruthy();

    const bodyClasses = bodyMatch![1];
    expect(bodyClasses).toMatch(/\bbg-slate-50\b/);
    expect(bodyClasses).toMatch(/\bdark:bg-slate-950\b/);
  });
});

describe('Suite W0-A3: UI/Motion Contract — cross-file ZERO-tolerance checks', () => {
  it('ZERO transition-all classes across all main HTML UI files', () => {
    for (const file of UI_COMPONENT_FILES) {
      const content = readProjectFile(file);
      expect(
        content,
        `${file} must not contain "transition-all" (use explicit composite/paint properties)`
      ).not.toMatch(/\btransition-all\b/);
    }
  });

  it('ZERO blur-3xl classes across all main HTML UI files (prevents Android WebView flat-disc fallback)', () => {
    for (const file of UI_COMPONENT_FILES) {
      const content = readProjectFile(file);
      expect(
        content,
        `${file} must not contain "blur-3xl"`
      ).not.toMatch(/\bblur-3xl\b/);
    }
  });

  it('ZERO scale(0) or scale-0 entrance animations across all main HTML UI files', () => {
    for (const file of UI_COMPONENT_FILES) {
      const content = readProjectFile(file);
      expect(
        content,
        `${file} must not contain scale(0) or scale-0 entrance animations`
      ).not.toMatch(/scale\(\s*0\s*\)|\bscale-0\b/);
    }
  });

  it('ZERO bare ease-in (not ease-in-out) UI transition classes across all main HTML UI files', () => {
    for (const file of UI_COMPONENT_FILES) {
      const content = readProjectFile(file);
      // Match `ease-in` as a standalone class token, but NOT `ease-in-out` or `ease-in-out-*`
      const bareEaseIn = /\bease-in\b(?!-out)/;
      expect(
        content,
        `${file} must not contain bare "ease-in" classes (use ease-out / ease-in-out / custom curves)`
      ).not.toMatch(bareEaseIn);
    }
  });

  it('ZERO window.confirm(, window.alert(, or window.prompt( calls across all main HTML UI files', () => {
    for (const file of UI_COMPONENT_FILES) {
      const content = readProjectFile(file);
      expect(
        content,
        `${file} must not contain window.confirm( / window.alert( / window.prompt(`
      ).not.toMatch(/window\.(confirm|alert|prompt)\s*\(/);
    }
  });
});

describe('Suite W0-A3: UI/Motion Contract — TutorialDemoPanel.tsx specifics', () => {
  it('contains overscroll-contain on the scrollable rules briefing overlay', () => {
    const content = readProjectFile('src/components/TutorialDemoPanel.tsx');
    expect(
      content,
      'TutorialDemoPanel.tsx must contain "overscroll-contain" on the scrollable rules briefing overlay'
    ).toMatch(/\boverscroll-contain\b/);
  });

  it('does NOT contain CLICK HERE text or StagePointerOverlay', () => {
    const content = readProjectFile('src/components/TutorialDemoPanel.tsx');

    expect(
      content,
      'TutorialDemoPanel.tsx must not contain "CLICK HERE" hand-holding text'
    ).not.toMatch(/CLICK HERE/i);

    expect(
      content,
      'TutorialDemoPanel.tsx must not contain StagePointerOverlay'
    ).not.toMatch(/StagePointerOverlay/);
  });
});
