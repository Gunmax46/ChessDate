'use strict';

const fs = require('fs');
const path = require('path');
const axios = require('axios');
const { io } = require('socket.io-client');

const DEFAULT_PASSWORD = process.env.LOAD_TEST_PASSWORD || 'LoadTestPass123!';
const USERNAME_PREFIX = process.env.LOAD_USER_PREFIX || 'load';
const LOCATION_CITY = process.env.LOAD_LOCATION_CITY || 'Bengaluru';
const LOCATION_COUNTRY = process.env.LOAD_LOCATION_COUNTRY || 'India';
const LOCATION_LAT = Number(process.env.LOAD_LOCATION_LAT || 12.9716);
const LOCATION_LNG = Number(process.env.LOAD_LOCATION_LNG || 77.5946);

const scenarioProfiles = {
  quick: {
    targetConnections: 500,
    durationSeconds: 60,
    socketBatchSize: 50,
    socketBatchDelayMs: 120,
    httpWorkers: 8,
    httpDelayMs: 80,
    matchmakingJoinCount: 150,
    messageRatePerSecond: 5,
  },
  medium: {
    targetConnections: 2000,
    durationSeconds: 180,
    socketBatchSize: 100,
    socketBatchDelayMs: 150,
    httpWorkers: 20,
    httpDelayMs: 70,
    matchmakingJoinCount: 500,
    messageRatePerSecond: 8,
  },
  full: {
    targetConnections: 8000,
    durationSeconds: 20 * 60,
    socketBatchSize: 150,
    socketBatchDelayMs: 175,
    httpWorkers: 40,
    httpDelayMs: 65,
    matchmakingJoinCount: 2000,
    messageRatePerSecond: 15,
  },
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const toInt = (value, fallback) => {
  const parsed = Number.parseInt(String(value ?? ''), 10);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const parseScenarioArgs = () => {
  const scenarioName = String(process.argv[2] || process.env.LOAD_SCENARIO || 'quick').toLowerCase();
  const profile = scenarioProfiles[scenarioName] || scenarioProfiles.quick;
  const targetConnections = toInt(process.env.LOAD_TARGET_CONNECTIONS, profile.targetConnections);
  const userPoolSize = toInt(process.env.LOAD_USER_POOL_SIZE, targetConnections);
  const setupConcurrency = toInt(
    process.env.LOAD_SETUP_CONCURRENCY,
    Math.min(60, Math.max(12, Math.floor(userPoolSize / 150))),
  );

  return {
    name: scenarioName,
    ...profile,
    targetConnections,
    userPoolSize,
    setupConcurrency,
    durationSeconds: toInt(process.env.LOAD_DURATION_SECONDS, profile.durationSeconds),
    httpWorkers: toInt(process.env.LOAD_HTTP_WORKERS, profile.httpWorkers),
    httpDelayMs: toInt(process.env.LOAD_HTTP_DELAY_MS, profile.httpDelayMs),
    matchmakingJoinCount: toInt(
      process.env.LOAD_MATCHMAKING_JOIN_COUNT,
      profile.matchmakingJoinCount,
    ),
    socketBatchSize: toInt(process.env.LOAD_SOCKET_BATCH_SIZE, profile.socketBatchSize),
    socketBatchDelayMs: toInt(
      process.env.LOAD_SOCKET_BATCH_DELAY_MS,
      profile.socketBatchDelayMs,
    ),
    messageRatePerSecond: toInt(
      process.env.LOAD_MESSAGE_RATE_PER_SECOND,
      profile.messageRatePerSecond,
    ),
  };
};

const percentile = (values, p) => {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[index];
};

const createApiClient = (baseUrl, headers = {}) =>
  axios.create({
    baseURL: `${baseUrl}/api`,
    timeout: 20_000,
    headers,
    validateStatus: () => true,
  });

const createAuthClient = (baseUrl, headers = {}) =>
  axios.create({
    baseURL: `${baseUrl}/api/auth`,
    timeout: 20_000,
    headers,
    validateStatus: () => true,
  });

const createForwardedFor = (index) => {
  const i = Math.max(0, Number(index) || 0);
  const second = (Math.floor(i / (254 * 254)) % 200) + 20;
  const third = (Math.floor(i / 254) % 254) + 1;
  const fourth = (i % 254) + 1;
  return `11.${second}.${third}.${fourth}`;
};

const increaseCounter = (map, key) => {
  const normalized = String(key || 'unknown');
  map[normalized] = (map[normalized] || 0) + 1;
};

const runWithConcurrency = async (items, concurrency, worker) => {
  const resolvedConcurrency = Math.max(1, Math.min(items.length || 1, concurrency));
  let cursor = 0;
  const results = new Array(items.length);

  const workers = Array.from({ length: resolvedConcurrency }).map(async () => {
    while (cursor < items.length) {
      const current = cursor;
      cursor += 1;
      results[current] = await worker(items[current], current);
    }
  });

  await Promise.all(workers);
  return results;
};

const ensureUser = async ({ baseUrl, tag, gender, forwardedFor }) => {
  const headers = { 'x-forwarded-for': forwardedFor };
  const authClient = createAuthClient(baseUrl, headers);
  const username = `${USERNAME_PREFIX}_${tag}`;
  const email = `${USERNAME_PREFIX}.${tag}@chessdate.local`;

  const loginResponse = await authClient.post('/login', {
    email,
    password: DEFAULT_PASSWORD,
  });

  let authPayload = loginResponse.status === 200 ? loginResponse.data : null;
  if (!authPayload) {
    const registerResponse = await authClient.post('/register', {
      username,
      email,
      password: DEFAULT_PASSWORD,
      gender,
    });

    if (registerResponse.status !== 201) {
      throw new Error(
        `Failed to create/load user ${tag}: ${registerResponse.status} ${JSON.stringify(registerResponse.data)}`,
      );
    }
    authPayload = registerResponse.data;
  }

  const token = authPayload.token;
  if (!token) {
    throw new Error(`Missing token for user ${tag}`);
  }

  const authedClient = axios.create({
    baseURL: `${baseUrl}/api`,
    timeout: 20_000,
    headers: {
      Authorization: `Bearer ${token}`,
      ...headers,
    },
    validateStatus: () => true,
  });

  const locationResponse = await authedClient.post('/user/location', {
    latitude: LOCATION_LAT,
    longitude: LOCATION_LNG,
    city: LOCATION_CITY,
    country: LOCATION_COUNTRY,
  });
  if (![200, 400].includes(locationResponse.status)) {
    throw new Error(`Location update failed for ${tag}: ${locationResponse.status}`);
  }

  const me = await authClient.get('/me', {
    headers: { Authorization: `Bearer ${token}`, ...headers },
  });

  if (me.status !== 200 || !me.data?.id) {
    throw new Error(`Unable to fetch profile for load user ${tag}`);
  }

  return {
    id: me.data.id,
    token,
    email,
    username,
    gender,
    forwardedFor,
    client: authedClient,
    baseClient: createApiClient(baseUrl, headers),
  };
};

const ensureUserPool = async ({ baseUrl, size, setupConcurrency }) => {
  const indexes = Array.from({ length: size }).map((_, index) => index);
  let completed = 0;
  const progressStep = Math.max(50, Math.floor(size / 10));

  const users = await runWithConcurrency(indexes, setupConcurrency, async (index) => {
    const tag = `u${String(index + 1).padStart(5, '0')}`;
    const gender = index % 2 === 0 ? 'male' : 'female';
    const forwardedFor = createForwardedFor(index);
    const user = await ensureUser({ baseUrl, tag, gender, forwardedFor });
    completed += 1;
    if (completed % progressStep === 0 || completed === size) {
      console.log(JSON.stringify({
        event: 'load_user_pool_progress',
        completed,
        total: size,
      }));
    }
    return user;
  });

  return users;
};

const ensureMessagingRelationship = async (userA, userB) => {
  const followRequest = await userA.client.post('/follow/request', { followingId: userB.id });
  if (![200, 400].includes(followRequest.status)) {
    throw new Error(`Follow request failed: ${followRequest.status}`);
  }

  const acceptResponse = await userB.client.post('/follow/accept', { followerId: userA.id });
  if (![200, 400].includes(acceptResponse.status)) {
    throw new Error(`Follow accept failed: ${acceptResponse.status}`);
  }
};

const connectSocket = ({ baseUrl, token, forwardedFor }) =>
  new Promise((resolve) => {
    const socket = io(baseUrl, {
      transports: ['websocket'],
      reconnection: false,
      timeout: 12_000,
      forceNew: true,
      auth: { token },
      extraHeaders: forwardedFor ? { 'x-forwarded-for': forwardedFor } : undefined,
    });

    const onConnect = () => {
      cleanup();
      resolve({ socket, connected: true });
    };

    const onError = (error) => {
      cleanup();
      resolve({ socket: null, connected: false, error: error?.message || 'connect_error' });
    };

    const cleanup = () => {
      socket.off('connect', onConnect);
      socket.off('connect_error', onError);
    };

    socket.once('connect', onConnect);
    socket.once('connect_error', onError);
  });

const runHttpWorkers = async ({
  workers,
  delayMs,
  endAt,
  users,
  metrics,
}) => {
  const endpointFactories = [
    () => '/messages/unread-count',
    () => '/messages/inbox',
    () => '/user/profile',
    () => '/user/leaderboard?online=true',
    () => `/user/search?q=${encodeURIComponent(USERNAME_PREFIX)}`,
  ];

  const tasks = Array.from({ length: workers }).map(async () => {
    while (Date.now() < endAt) {
      const endpoint = endpointFactories[Math.floor(Math.random() * endpointFactories.length)]();
      const user = users[Math.floor(Math.random() * users.length)];
      const started = Date.now();
      try {
        const response = await user.client.get(endpoint);
        const latency = Date.now() - started;
        metrics.http.latencies.push(latency);
        metrics.http.total += 1;
        increaseCounter(metrics.http.statusCounts, response.status || 'unknown');
        if (response.status >= 400) {
          metrics.http.errors += 1;
        }
      } catch {
        const latency = Date.now() - started;
        metrics.http.latencies.push(latency);
        metrics.http.total += 1;
        metrics.http.errors += 1;
        increaseCounter(metrics.http.statusCounts, 'network_error');
      }

      await sleep(delayMs);
    }
  });

  await Promise.all(tasks);
};

const runPrivateMessagingScenario = async ({
  baseUrl,
  userA,
  userB,
  endAt,
  messageRatePerSecond,
  metrics,
}) => {
  const [aConn, bConn] = await Promise.all([
    connectSocket({ baseUrl, token: userA.token, forwardedFor: userA.forwardedFor }),
    connectSocket({ baseUrl, token: userB.token, forwardedFor: userB.forwardedFor }),
  ]);

  if (!aConn.connected || !bConn.connected) {
    metrics.messaging.errors += 1;
    if (aConn.socket) aConn.socket.disconnect();
    if (bConn.socket) bConn.socket.disconnect();
    return;
  }

  const socketA = aConn.socket;
  const socketB = bConn.socket;

  socketA.on('friend_message_blocked', () => {
    metrics.messaging.blocked += 1;
  });
  socketB.on('friend_message_blocked', () => {
    metrics.messaging.blocked += 1;
  });

  socketA.emit('join_friend_chat', { friendId: userB.id });
  socketB.emit('join_friend_chat', { friendId: userA.id });

  const intervalMs = Math.max(50, Math.floor(1000 / Math.max(1, messageRatePerSecond)));
  while (Date.now() < endAt) {
    socketA.emit('send_friend_message', {
      friendId: userB.id,
      content: `load-msg-a-${Date.now()}`,
    });
    socketB.emit('send_friend_message', {
      friendId: userA.id,
      content: `load-msg-b-${Date.now()}`,
    });
    metrics.messaging.sent += 2;
    await sleep(intervalMs);
  }

  socketA.disconnect();
  socketB.disconnect();
};

const sampleHealth = async ({ baseUrl, endAt, metrics }) => {
  const client = axios.create({
    baseURL: baseUrl,
    timeout: 10_000,
    validateStatus: () => true,
  });

  while (Date.now() < endAt) {
    try {
      const response = await client.get('/health');
      if (response.status === 200 && response.data) {
        metrics.health.samples.push({
          at: new Date().toISOString(),
          requestActive: response.data.metrics?.activeRequests || 0,
          socketActive: response.data.realtime?.activeSockets || 0,
          socketPeak: response.data.realtime?.peakSockets || 0,
          queueDepth: response.data.queueDepth || 0,
          memoryRssBytes: response.data.runtime?.memory?.rssBytes || 0,
          dbPoolWaiting: response.data.databasePool?.waiting || 0,
          matchmakingBackpressureSoft:
            response.data.realtime?.totals?.matchmakingBackpressureSoft || 0,
          matchmakingBackpressureHard:
            response.data.realtime?.totals?.matchmakingBackpressureHard || 0,
          matchmakingAdaptiveScanUpdates:
            response.data.realtime?.totals?.matchmakingAdaptiveScanUpdates || 0,
        });
      } else {
        metrics.health.errors += 1;
      }
    } catch {
      metrics.health.errors += 1;
    }

    await sleep(5000);
  }
};

const run = async () => {
  const baseUrl = (process.env.LOAD_BASE_URL || 'http://127.0.0.1:4000').replace(/\/+$/, '');
  const scenario = parseScenarioArgs();
  const scriptStartedAt = Date.now();

  const metrics = {
    scenario: {
      ...scenario,
      baseUrl,
    },
    users: {
      poolSize: scenario.userPoolSize,
      setupConcurrency: scenario.setupConcurrency,
    },
    sockets: {
      attempted: 0,
      connected: 0,
      connectErrors: 0,
      disconnected: 0,
      activePeakLocal: 0,
      matchmakingJoinAttempts: 0,
      matchmakingCancels: 0,
      connectErrorReasons: {},
    },
    http: {
      total: 0,
      errors: 0,
      latencies: [],
      statusCounts: {},
    },
    messaging: {
      sent: 0,
      blocked: 0,
      errors: 0,
    },
    health: {
      errors: 0,
      samples: [],
    },
    process: {
      peakRssBytes: 0,
      peakHeapUsedBytes: 0,
    },
    notes: [],
  };

  const users = await ensureUserPool({
    baseUrl,
    size: scenario.userPoolSize,
    setupConcurrency: scenario.setupConcurrency,
  });
  if (!users.length) {
    throw new Error('Load test user pool is empty.');
  }

  const userA = users.find((user) => user.gender === 'male') || users[0];
  const userB = users.find((user) => user.gender === 'female' && user.id !== userA.id) || users[1];
  if (!userB) {
    throw new Error('Need at least two users for private messaging scenario.');
  }

  await ensureMessagingRelationship(userA, userB);

  const sockets = [];
  const loadStartedAt = Date.now();
  const endAt = loadStartedAt + scenario.durationSeconds * 1000;

  const memorySampler = setInterval(() => {
    const memory = process.memoryUsage();
    metrics.process.peakRssBytes = Math.max(metrics.process.peakRssBytes, memory.rss);
    metrics.process.peakHeapUsedBytes = Math.max(metrics.process.peakHeapUsedBytes, memory.heapUsed);
  }, 1000);

  const healthTask = sampleHealth({ baseUrl, endAt, metrics });

  while (Date.now() < endAt && metrics.sockets.attempted < scenario.targetConnections) {
    const batch = Math.min(
      scenario.socketBatchSize,
      scenario.targetConnections - metrics.sockets.attempted,
    );
    const batchStart = metrics.sockets.attempted;

    const connectResults = await Promise.all(
      Array.from({ length: batch }).map((_, offset) => {
        const targetUser = users[(batchStart + offset) % users.length];
        return connectSocket({
          baseUrl,
          token: targetUser.token,
          forwardedFor: targetUser.forwardedFor,
        });
      }),
    );

    connectResults.forEach((result) => {
      metrics.sockets.attempted += 1;
      if (result.connected && result.socket) {
        metrics.sockets.connected += 1;
        sockets.push(result.socket);
        metrics.sockets.activePeakLocal = Math.max(
          metrics.sockets.activePeakLocal,
          sockets.length,
        );
        result.socket.on('disconnect', () => {
          metrics.sockets.disconnected += 1;
        });
      } else {
        metrics.sockets.connectErrors += 1;
        increaseCounter(metrics.sockets.connectErrorReasons, result.error || 'unknown');
        if (result.socket) {
          try {
            result.socket.disconnect();
          } catch {
            // Ignore socket teardown errors during failed connects
          }
        }
      }
    });

    await sleep(scenario.socketBatchDelayMs);
  }

  if (metrics.sockets.connected < scenario.targetConnections) {
    metrics.notes.push(
      `Reached ${metrics.sockets.connected}/${scenario.targetConnections} socket connections`,
    );
  }

  const joinCount = Math.min(scenario.matchmakingJoinCount, sockets.length);
  for (let i = 0; i < joinCount; i += 1) {
    const socket = sockets[i];
    const preferredGender = i % 2 === 0 ? 'female' : 'male';
    socket.emit('select_gender', { preferredGender });
    metrics.sockets.matchmakingJoinAttempts += 1;
  }

  await sleep(750);

  for (let i = 0; i < joinCount; i += 1) {
    const socket = sockets[i];
    socket.emit('cancel_matchmaking');
    metrics.sockets.matchmakingCancels += 1;
  }

  await Promise.all([
    runHttpWorkers({
      workers: scenario.httpWorkers,
      delayMs: scenario.httpDelayMs,
      endAt,
      users,
      metrics,
    }),
    runPrivateMessagingScenario({
      baseUrl,
      userA,
      userB,
      endAt,
      messageRatePerSecond: scenario.messageRatePerSecond,
      metrics,
    }),
  ]);

  sockets.forEach((socket) => {
    try {
      socket.disconnect();
    } catch {
      // Ignore disconnect errors during teardown
    }
  });

  clearInterval(memorySampler);
  await healthTask;

  const finishedAt = Date.now();
  const setupDurationMs = Math.max(0, loadStartedAt - scriptStartedAt);
  const loadDurationMs = Math.max(1, finishedAt - loadStartedAt);
  const totalDurationMs = Math.max(1, finishedAt - scriptStartedAt);
  const httpErrorRate = metrics.http.total > 0
    ? (metrics.http.errors / metrics.http.total) * 100
    : 0;
  const socketConnectSuccessRate = metrics.sockets.attempted > 0
    ? (metrics.sockets.connected / metrics.sockets.attempted) * 100
    : 0;

  const summary = {
    scenario: metrics.scenario,
    startedAt: new Date(scriptStartedAt).toISOString(),
    finishedAt: new Date(finishedAt).toISOString(),
    timing: {
      setupDurationSeconds: Math.round(setupDurationMs / 1000),
      loadDurationSeconds: Math.round(loadDurationMs / 1000),
      totalDurationSeconds: Math.round(totalDurationMs / 1000),
    },
    users: metrics.users,
    socket: {
      attempted: metrics.sockets.attempted,
      connected: metrics.sockets.connected,
      connectErrors: metrics.sockets.connectErrors,
      disconnected: metrics.sockets.disconnected,
      connectSuccessRatePct: Number(socketConnectSuccessRate.toFixed(2)),
      activePeakLocal: metrics.sockets.activePeakLocal,
      matchmakingJoinAttempts: metrics.sockets.matchmakingJoinAttempts,
      matchmakingCancels: metrics.sockets.matchmakingCancels,
      connectErrorReasons: metrics.sockets.connectErrorReasons,
    },
    http: {
      totalRequests: metrics.http.total,
      errors: metrics.http.errors,
      errorRatePct: Number(httpErrorRate.toFixed(2)),
      statusCounts: metrics.http.statusCounts,
      latencyMs: {
        p50: percentile(metrics.http.latencies, 50),
        p95: percentile(metrics.http.latencies, 95),
        p99: percentile(metrics.http.latencies, 99),
      },
    },
    messaging: {
      sent: metrics.messaging.sent,
      blocked: metrics.messaging.blocked,
      errors: metrics.messaging.errors,
    },
    health: {
      errors: metrics.health.errors,
      samples: metrics.health.samples,
      peakSocketActiveFromServer: metrics.health.samples.reduce(
        (max, sample) => Math.max(max, sample.socketActive || 0),
        0,
      ),
      peakDbPoolWaiting: metrics.health.samples.reduce(
        (max, sample) => Math.max(max, sample.dbPoolWaiting || 0),
        0,
      ),
      peakQueueDepth: metrics.health.samples.reduce(
        (max, sample) => Math.max(max, sample.queueDepth || 0),
        0,
      ),
      peakMatchmakingBackpressureSoft: metrics.health.samples.reduce(
        (max, sample) => Math.max(max, sample.matchmakingBackpressureSoft || 0),
        0,
      ),
      peakMatchmakingBackpressureHard: metrics.health.samples.reduce(
        (max, sample) => Math.max(max, sample.matchmakingBackpressureHard || 0),
        0,
      ),
      peakServerRssBytes: metrics.health.samples.reduce(
        (max, sample) => Math.max(max, sample.memoryRssBytes || 0),
        0,
      ),
    },
    loadGenerator: {
      peakRssBytes: metrics.process.peakRssBytes,
      peakHeapUsedBytes: metrics.process.peakHeapUsedBytes,
    },
    notes: metrics.notes,
  };

  const outputDir = path.resolve(__dirname, '../../load-results');
  fs.mkdirSync(outputDir, { recursive: true });
  const outputPath = path.join(
    outputDir,
    `${new Date().toISOString().replace(/[:.]/g, '-')}-${scenario.name}.json`,
  );
  fs.writeFileSync(outputPath, JSON.stringify(summary, null, 2));

  console.log(JSON.stringify({
    ok: true,
    outputPath,
    summary,
  }, null, 2));
};

run().catch((error) => {
  console.error('load_test_failed', error);
  process.exit(1);
});
