import { defineConfig } from 'vitest/config';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { grapesjsBabel } from './build/gjs-babel';

const repoRoot = path.dirname(fileURLToPath(import.meta.url));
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

export default defineConfig({
  plugins: [grapesjsBabel()],
  resolve: {
    alias: {
      grapesjs: path.join(gjsSrc, 'index.ts'),
      '@gjs': gjsSrc,
      '@cubolt/engine': path.join(repoRoot, 'packages/engine/src/index.ts'),
      '@cubolt/publish': path.join(repoRoot, 'packages/publish/src/index.ts'),
    },
  },
  define: {
    __GJS_VERSION__: JSON.stringify('0.23.9-test'),
    __CUBOLT_VERSION__: JSON.stringify(appVersion),
  },
  test: {
    environment: 'jsdom',
    include: ['packages/**/test/**/*.test.ts', 'apps/**/test/**/*.test.ts'],
  },
});
