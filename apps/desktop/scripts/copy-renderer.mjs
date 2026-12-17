import { cp, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.resolve(here, '..');
const source = path.resolve(appDir, '../../apps/studio/dist');
const target = path.join(appDir, 'renderer');

await rm(target, { recursive: true, force: true });

try {
  await cp(source, target, { recursive: true });
} catch (error) {
  if (error && error.code === 'ENOENT') {
    throw new Error('apps/studio/dist is missing. Run the studio build before packaging the desktop app.');
  }
  throw error;
}

console.log(`[desktop] renderer copied to ${path.relative(appDir, target)}`);
