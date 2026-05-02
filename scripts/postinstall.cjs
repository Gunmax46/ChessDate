const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const repoRoot = path.resolve(__dirname, '..');
const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function exists(filePath) {
  try {
    fs.accessSync(filePath);
    return true;
  } catch {
    return false;
  }
}

function runNpm(args, opts = {}) {
  const result = spawnSync(npmCmd, args, {
    cwd: repoRoot,
    stdio: 'inherit',
    env: process.env,
    ...opts,
  });

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

function ensureInstall({ name, prefixPath }) {
  const lockPath = path.join(repoRoot, prefixPath, 'package-lock.json');
  const nodeModulesPath = path.join(repoRoot, prefixPath, 'node_modules');

  if (exists(nodeModulesPath)) {
    console.log(`[postinstall] ${name}: node_modules already present, skipping install`);
    return;
  }

  console.log(`[postinstall] ${name}: installing dependencies...`);
  if (exists(lockPath)) {
    runNpm(['ci', '--prefix', prefixPath]);
  } else {
    runNpm(['install', '--prefix', prefixPath]);
  }
}

function ensureFrontendBuild() {
  const buildIndex = path.join(repoRoot, 'frontend', 'build', 'index.html');

  const isCI = !!process.env.CI;
  const isProductionInstall =
    process.env.npm_config_production === 'true' ||
    process.env.NODE_ENV === 'production';

  if (!isCI && !isProductionInstall) {
    console.log('[postinstall] frontend: skipping build (non-production install)');
    return;
  }

  if (exists(buildIndex)) {
    console.log('[postinstall] frontend: build already present, skipping build');
    return;
  }

  console.log('[postinstall] frontend: building production bundle...');
  runNpm(['run', 'build', '--prefix', 'frontend']);
}

ensureInstall({ name: 'backend', prefixPath: 'backend' });
ensureInstall({ name: 'frontend', prefixPath: 'frontend' });
ensureFrontendBuild();

