import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { grapesjsBabel } from '../../build/gjs-babel';

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(rootDir, '../..');
const gjsSrc = path.join(repoRoot, 'vendor/grapesjs/packages/core/src');
const appVersion = readPackageVersion();

function readPackageVersion(): string {
  try {
    const raw = readFileSync(path.join(repoRoot, 'package.json'), 'utf8');
    const parsed = JSON.parse(raw) as { version?: string };
    return parsed.version || '0.0.0';
  } catch {
    return '0.0.0';
  }
}

// GrapesJS is consumed from source (git submodule), never from npm or a CDN.
// Every patch to GrapesJS is visible here and hot-reloads with the app.
export default defineConfig(({ command }) => ({
  // Relative asset URLs work both from a web server and from file:// inside
  // Electron. Dev keeps absolute URLs so HMR behaves normally.
  base: command === 'build' ? './' : '/',
  plugins: [grapesjsBabel(), react()],
  resolve: {
    alias: {
      grapesjs: path.join(gjsSrc, 'index.ts'),
      '@gjs': gjsSrc,
      '@cubolt/engine': path.join(repoRoot, 'packages/engine/src/index.ts'),
      '@cubolt/publish': path.join(repoRoot, 'packages/publish/src/index.ts'),
    },
  },
  define: {
    // GrapesJS replaces this at build time; from source we provide it directly.
    __GJS_VERSION__: JSON.stringify('0.23.9-source'),
    // Exposed in both the web and Electron renderer builds.
    __CUBOLT_VERSION__: JSON.stringify(appVersion),
  },
  css: {
    preprocessorOptions: {
      scss: {
        loadPaths: [path.join(repoRoot, 'node_modules')],
      },
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    fs: {
      allow: [repoRoot],
    },
  },
  build: {
    target: 'es2022',
    sourcemap: true,
  },
}));
