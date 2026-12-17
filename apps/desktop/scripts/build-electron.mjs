import { build } from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.resolve(here, '..');

const common = {
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  external: ['electron'],
  alias: {
    '@cubolt/publish': path.resolve(appDir, '../../packages/publish/src/index.ts'),
  },
  sourcemap: true,
  logLevel: 'info',
  define: {
    'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV ?? 'production'),
  },
};

await Promise.all([
  build({
    ...common,
    entryPoints: [path.join(appDir, 'electron/main.ts')],
    outfile: path.join(appDir, 'dist/main.cjs'),
  }),
  build({
    ...common,
    entryPoints: [path.join(appDir, 'electron/preload.ts')],
    outfile: path.join(appDir, 'dist/preload.cjs'),
  }),
]);

console.log('[desktop] main and preload compiled');
