import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

const resolvedAppVersion = (process.env.APP_VERSION || pkg.version).replace(/^v/i, '');
const resolvedAppBundleId = process.env.APP_BUNDLE_ID || 'com.classroom.wheeloffortune';

export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [react(), tailwindcss()],
  define: {
    __APP_VERSION__: JSON.stringify(resolvedAppVersion),
    __APP_BUNDLE_ID__: JSON.stringify(resolvedAppBundleId),
  },
  server: {
    port: 3000,
    host: '0.0.0.0',
    allowedHosts: true,
    hmr: false,
  },
  preview: {
    port: 3000,
    host: '0.0.0.0',
  },
  build: {
    rollupOptions: {
      output: {
        // Phaser alone is well over 1 MB, so leaving everything in one bundle
        // produces a single multi-megabyte chunk the browser cannot cache
        // independently. Vendor chunks let Phaser, the peer transport and the
        // icon set be cached across deploys and parsed in parallel.
        manualChunks(id) {
          if (id.includes('node_modules/phaser')) return 'phaser';
          if (id.includes('node_modules/peerjs')) return 'peerjs';
          if (id.includes('node_modules/lucide-react')) return 'icons';
          return undefined;
        },
      },
    },
  },
});
