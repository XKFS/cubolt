import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const electronBinary = require('electron');

const here = path.dirname(fileURLToPath(import.meta.url));
const desktopDir = path.resolve(here, '..');
const repoRoot = path.resolve(desktopDir, '../..');
const devUrl = 'http://localhost:5173';
const isWindows = process.platform === 'win32';
const npm = isWindows ? 'npm.cmd' : 'npm';

let viteProcess = null;
let electronProcess = null;
let ownsVite = false;
let shuttingDown = false;

function startVite() {
  viteProcess = spawn(npm, ['run', 'dev', '-w', '@cubolt/studio'], {
    cwd: repoRoot,
    stdio: 'inherit',
    shell: isWindows,
    detached: !isWindows,
  });

  viteProcess.on('exit', (code) => {
    if (!shuttingDown) {
      console.error(`[desktop] the studio dev server exited with code ${code ?? 0}`);
      shutdown(code ?? 1);
    }
  });
}

async function isStudioServer(url) {
  try {
    const response = await fetch(`${url}/src/main.tsx`);
    return response.ok;
  } catch {
    return false;
  }
}

async function waitForServer(url, timeoutMs = 60_000) {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    if (await isStudioServer(url)) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }

  throw new Error(`Timed out waiting for ${url}`);
}

async function buildMainProcess() {
  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['scripts/build-electron.mjs'], {
      cwd: desktopDir,
      stdio: 'inherit',
    });
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`Electron main-process build failed with code ${code ?? 0}`));
    });
    child.on('error', reject);
  });
}

function startElectron() {
  electronProcess = spawn(electronBinary, ['.'], {
    cwd: desktopDir,
    stdio: 'inherit',
    detached: !isWindows,
    env: {
      ...process.env,
      CUBOLT_DEV_SERVER_URL: devUrl,
    },
  });

  electronProcess.on('exit', (code) => {
    shutdown(code ?? 0);
  });
}

function killProcess(child) {
  if (!child || child.killed) return;

  if (isWindows) {
    spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    return;
  }

  try {
    process.kill(-child.pid, 'SIGTERM');
  } catch {
    try {
      child.kill('SIGTERM');
    } catch {
      // Already gone.
    }
  }
}

function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;

  killProcess(electronProcess);
  if (ownsVite) killProcess(viteProcess);

  setTimeout(() => process.exit(code), isWindows ? 500 : 200);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

try {
  const reuseExistingServer = await isStudioServer(devUrl);

  if (reuseExistingServer) {
    console.log(`[desktop] reusing the studio dev server at ${devUrl}`);
  } else {
    ownsVite = true;
    startVite();
  }

  await Promise.all([
    reuseExistingServer ? Promise.resolve() : waitForServer(devUrl),
    buildMainProcess(),
  ]);
  startElectron();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  shutdown(1);
}
