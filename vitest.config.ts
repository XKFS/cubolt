import { defineConfig } from 'vitest/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { grapesjsBabel } from './build/gjs-babel';

const repoRoot = path.dirname(fileURLToPath(import.meta.url));
const gjsSrc = path.join(repoRoot, 'vendor/grapesjs/packages/core/src');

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
  },
  test: {
    environment: 'jsdom',
    include: ['packages/**/test/**/*.test.ts', 'apps/**/test/**/*.test.ts'],
  },
});
