'use strict';

const { spawn } = require('child_process');
const path = require('path');
const axios = require('axios');

const scenario = String(process.argv[2] || 'quick').toLowerCase();
const mode = String(process.argv[3] || 'optimized').toLowerCase();
const rootDir = path.resolve(__dirname, '../../..');
const backendDir = path.resolve(rootDir, 'backend');
const baseUrl = process.env.LOAD_BASE_URL || 'http://127.0.0.1:4000';

const baselineOverrides = {
  NODE_ENV: 'production',
  PAYMENT_PROVIDER: 'fake',
  ALLOW_FAKE_PAYMENTS: 'true',
  SESSION_STORE: process.env.SESSION_STORE || 'memory',
  SESSION_ALLOW_MEMORY_FALLBACK_IN_PROD: 'true',
  DB_SYNC_MODE: 'migrate',
  DB_POOL_MAX: '5',
  DB_POOL_MIN: '0',
  DB_ENABLE_READ_REPLICAS: process.env.DB_ENABLE_READ_REPLICAS || 'false',
  DB_READ_REPLICA_URLS: process.env.DB_READ_REPLICA_URLS || '',
  CACHE_ENABLED: 'false',
  CACHE_DISCOVERY_ENABLED: 'false',
  FORCE_LAST_ACTIVE_WRITE_ON_DISCONNECT: 'true',
  LOG_LEVEL: process.env.LOG_LEVEL || 'error',
  LOG_SOCKET_EVENTS: 'false',
  SEND_WELCOME_EMAILS: process.env.SEND_WELCOME_EMAILS || 'false',
  MATCHMAKING_INCLUDE_QUEUE_STATS: 'true',
  MATCHMAKING_SCAN_LIMIT: '8000',
  MATCHMAKING_QUEUE_ENTRY_TTL_MS: process.env.MATCHMAKING_QUEUE_ENTRY_TTL_MS || '300000',
  MATCHMAKING_QUEUE_PRUNE_INTERVAL_MS: process.env.MATCHMAKING_QUEUE_PRUNE_INTERVAL_MS || '5000',
  RATE_LIMIT_SOCKET_CONNECTION_WINDOW_MS: process.env.RATE_LIMIT_SOCKET_CONNECTION_WINDOW_MS || '10000',
  RATE_LIMIT_SOCKET_CONNECTION_MAX: process.env.RATE_LIMIT_SOCKET_CONNECTION_MAX || '500',
  RATE_LIMIT_MESSAGE_INBOX_MAX: process.env.RATE_LIMIT_MESSAGE_INBOX_MAX || '600',
  RATE_LIMIT_DISCOVERY_READ_MAX: process.env.RATE_LIMIT_DISCOVERY_READ_MAX || '600',
  RATE_LIMIT_MATCHMAKING_JOIN_MAX: process.env.RATE_LIMIT_MATCHMAKING_JOIN_MAX || '200',
};

const optimizedOverrides = {
  NODE_ENV: 'production',
  PAYMENT_PROVIDER: 'fake',
  ALLOW_FAKE_PAYMENTS: 'true',
  SESSION_STORE: process.env.SESSION_STORE || 'redis',
  SESSION_ALLOW_MEMORY_FALLBACK_IN_PROD: process.env.SESSION_ALLOW_MEMORY_FALLBACK_IN_PROD || 'false',
  DB_SYNC_MODE: 'migrate',
  DB_POOL_MAX: process.env.DB_POOL_MAX || '25',
  DB_POOL_MIN: process.env.DB_POOL_MIN || '2',
  DB_ENABLE_READ_REPLICAS: process.env.DB_ENABLE_READ_REPLICAS || 'false',
  DB_READ_REPLICA_URLS: process.env.DB_READ_REPLICA_URLS || '',
  CACHE_ENABLED: process.env.CACHE_ENABLED || 'true',
  CACHE_DISCOVERY_ENABLED: process.env.CACHE_DISCOVERY_ENABLED || 'true',
  FORCE_LAST_ACTIVE_WRITE_ON_DISCONNECT:
    process.env.FORCE_LAST_ACTIVE_WRITE_ON_DISCONNECT || 'false',
  LOG_LEVEL: process.env.LOG_LEVEL || 'error',
  LOG_SOCKET_EVENTS: process.env.LOG_SOCKET_EVENTS || 'false',
  SEND_WELCOME_EMAILS: process.env.SEND_WELCOME_EMAILS || 'false',
  MATCHMAKING_INCLUDE_QUEUE_STATS: process.env.MATCHMAKING_INCLUDE_QUEUE_STATS || 'false',
  MATCHMAKING_SCAN_LIMIT: process.env.MATCHMAKING_SCAN_LIMIT || '300',
  MATCHMAKING_QUEUE_ENTRY_TTL_MS: process.env.MATCHMAKING_QUEUE_ENTRY_TTL_MS || '180000',
  MATCHMAKING_QUEUE_PRUNE_INTERVAL_MS:
    process.env.MATCHMAKING_QUEUE_PRUNE_INTERVAL_MS || '3000',
  RATE_LIMIT_SOCKET_CONNECTION_WINDOW_MS: process.env.RATE_LIMIT_SOCKET_CONNECTION_WINDOW_MS || '10000',
  RATE_LIMIT_SOCKET_CONNECTION_MAX: process.env.RATE_LIMIT_SOCKET_CONNECTION_MAX || '500',
  RATE_LIMIT_MESSAGE_INBOX_MAX: process.env.RATE_LIMIT_MESSAGE_INBOX_MAX || '600',
  RATE_LIMIT_DISCOVERY_READ_MAX: process.env.RATE_LIMIT_DISCOVERY_READ_MAX || '600',
  RATE_LIMIT_MATCHMAKING_JOIN_MAX: process.env.RATE_LIMIT_MATCHMAKING_JOIN_MAX || '200',
};

const waitForHealth = async () => {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    try {
      const response = await axios.get(`${baseUrl.replace(/\/+$/, '')}/health`, {
        timeout: 1500,
      });
      if (response.status === 200 && response.data?.status === 'ok') {
        return;
      }
    } catch {
      // keep retrying
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }

  throw new Error('Timed out waiting for backend /health');
};

const runLoad = async () =>
  new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [path.resolve(backendDir, 'scripts/load/runLoadTest.js'), scenario],
      {
        cwd: rootDir,
        env: {
          ...process.env,
          LOAD_BASE_URL: baseUrl,
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );

    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
      process.stdout.write(chunk);
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
      process.stderr.write(chunk);
    });

    child.on('close', (code) => {
      if (code === 0) {
        resolve({ stdout, stderr });
        return;
      }
      reject(new Error(`Load runner exited with code ${code}\n${stderr}`));
    });
  });

const run = async () => {
  const overrides = mode === 'baseline' ? baselineOverrides : optimizedOverrides;
  const backendServer = spawn(process.execPath, [path.resolve(backendDir, 'server.js')], {
    cwd: backendDir,
    env: {
      ...process.env,
      ...overrides,
      PORT: process.env.PORT || '4000',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  backendServer.stdout.on('data', (chunk) => process.stdout.write(chunk));
  backendServer.stderr.on('data', (chunk) => process.stderr.write(chunk));

  try {
    await waitForHealth();
    await runLoad();
  } finally {
    backendServer.kill('SIGTERM');
  }
};

run().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});
