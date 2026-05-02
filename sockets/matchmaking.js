'use strict';

const { User } = require('../models');
const aiService = require('../services/aiService');
const botService = require('../services/BotService');
const entitlementService = require('../services/entitlementService');
const gameManager = require('../services/gameManager');
const matchmakingService = require('../services/matchmakingService');
const playAccessService = require('../services/playAccessService');
const rateLimitService = require('../services/rateLimitService');
const realtimeMetricsService = require('../services/realtimeMetricsService');
const logger = require('../services/logger');
const { abuse, realtime } = require('../config/appConfig');

const publicPlayerAttributes = [
  'id',
  'username',
  'displayName',
  'profilePhoto',
  'isProfilePhotoVerified',
  'lastActiveAt',
  'country',
  'eloRating',
];

const normalizePreferredGender = (value) => {
  const normalized = String(value || 'any').toLowerCase();
  return ['male', 'female', 'any'].includes(normalized) ? normalized : null;
};

const normalizeSelfGender = (value) => {
  const normalized = String(value || '').toLowerCase();
  return ['male', 'female'].includes(normalized) ? normalized : null;
};

const emitMatchBlock = (socket, payload) => {
  if (!socket) return;
  socket.emit('matchmaking_blocked', payload);
  socket.emit('error', { message: payload.message });
};

const getSafeQueueStats = async () => {
  if (!realtime.includeQueueStats) {
    return null;
  }

  try {
    return await matchmakingService.getQueueStats();
  } catch (error) {
    logger.warn('socket.matchmaking_queue_stats_failed', { error: error.message });
    return { male: 0, female: 0, total: 0 };
  }
};

const startWaitingForMatch = async (socket, io, preferredGender, user, options = {}) => {
  const botPreference =
    preferredGender === 'any'
      ? user.gender === 'male'
        ? 'female'
        : 'male'
      : preferredGender;

  botService.startFallbackTimer(socket.id, socket, io, botPreference);

  const payload = {
    message: 'Waiting for an opponent...',
  };

  if (options?.admission) {
    payload.admission = {
      level: options.admission.level || 'normal',
      reason: options.admission.reason || 'normal',
      retryAfterMs: Number(options.admission.retryAfterMs || 0),
      queueDepth: Number(
        options.queueDepthAfter ?? options.admission.queueDepth ?? 0,
      ),
      dbPoolWaiting: Number(
        options.dbPoolWaiting ?? options.admission.dbPoolWaiting ?? 0,
      ),
    };

    if (payload.admission.level === 'soft') {
      socket.emit('matchmaking_backpressure', {
        level: payload.admission.level,
        reason: payload.admission.reason,
        retryAfterMs: payload.admission.retryAfterMs,
        queueDepth: payload.admission.queueDepth,
        dbPoolWaiting: payload.admission.dbPoolWaiting,
      });
    }
  }

  const queueStats = await getSafeQueueStats();
  if (queueStats) {
    payload.queuePosition = queueStats;
  }

  socket.emit('waiting_for_match', payload);
};

const getBotPreferenceForQueuePlayer = (player) => {
  const preferredGender = normalizePreferredGender(player?.preferredGender);

  if (preferredGender === 'male' || preferredGender === 'female') {
    return preferredGender;
  }

  if (preferredGender === 'any') {
    return player?.selfGender === 'male' ? 'female' : 'male';
  }

  const preferences = Array.isArray(player?.matchPreferences) ? player.matchPreferences : [];

  if (preferences.length === 1 && ['male', 'female'].includes(preferences[0])) {
    return preferences[0];
  }

  if (preferences.includes('male') && !preferences.includes('female')) {
    return 'male';
  }

  if (preferences.includes('female') && !preferences.includes('male')) {
    return 'female';
  }

  return player?.selfGender === 'male' ? 'female' : 'male';
};

const requeueWaitingPlayer = async (io, player) => {
  await matchmakingService.requeuePlayer(player);

  const queuedSocket = io.sockets.sockets.get(player.socketId);
  if (!queuedSocket) {
    return;
  }

  botService.startFallbackTimer(
    player.socketId,
    queuedSocket,
    io,
    getBotPreferenceForQueuePlayer(player)
  );

  queuedSocket.emit('waiting_for_match', {
    message: 'Waiting for an opponent...',
    queuePosition: await getSafeQueueStats(),
  });
};

function matchmakingSocket(socket, io) {
  let joinInFlight = false;
  let cancelInFlight = false;
  let lastJoinAt = 0;

  const loadPlayerProfile = async (userId) => {
    if (!userId || String(userId).startsWith('bot-')) {
      return null;
    }

    try {
      const user = await User.findByPk(userId, {
        attributes: publicPlayerAttributes,
      });

      return user ? user.toJSON() : null;
    } catch (error) {
      logger.warn('socket.matchmaking_profile_load_failed', {
        error: error.message,
        userId,
      });
      return null;
    }
  };

  socket.on('select_gender', async (data) => {
    try {
      const preferredGender = normalizePreferredGender(data?.preferredGender ?? data?.gender);
      realtimeMetricsService.markMatchmakingJoin({
        socketId: socket.id,
        preferredGender,
        userId: socket.user?.id || null,
      });

      if (!socket.user) {
        logger.warn('socket.matchmaking_missing_user', { socketId: socket.id });
        socket.emit('error', { message: 'Please sign in to play' });
        return;
      }

      if (!preferredGender) {
        logger.warn('socket.matchmaking_invalid_preference', { socketId: socket.id });
        socket.emit('error', { message: 'Invalid matchmaking preference' });
        return;
      }

      if (joinInFlight) {
        socket.emit('error', {
          message: 'Matchmaking join is already in progress. Please wait.',
        });
        return;
      }

      const now = Date.now();
      const joinCooldownMs = Math.max(0, Number(realtime.matchmakingJoinCooldownMs || 750));
      if (now - lastJoinAt < joinCooldownMs) {
        const retryAfterMs = Math.max(50, joinCooldownMs - (now - lastJoinAt));
        socket.emit('matchmaking_backpressure', {
          level: 'soft',
          reason: 'join_cooldown',
          retryAfterMs,
          queueDepth: null,
          dbPoolWaiting: null,
        });
        socket.emit('error', {
          message: `Please wait ${Math.ceil(retryAfterMs / 100) / 10}s before joining again.`,
          retryAfterMs,
        });
        return;
      }

      joinInFlight = true;
      lastJoinAt = now;

      const joinLimit = await rateLimitService.consume({
        key: `socket:matchmaking:join:${socket.user.id}:${socket.id}`,
        windowMs: abuse.rateLimits.matchmakingJoin.windowMs,
        max: abuse.rateLimits.matchmakingJoin.max,
      });
      if (!joinLimit.allowed) {
        realtimeMetricsService.markMatchmakingRateLimited({
          socketId: socket.id,
          userId: socket.user.id,
          source: joinLimit.source,
        });
        socket.emit('error', {
          message: 'Too many matchmaking join attempts. Please slow down.',
        });
        return;
      }

      const user = await playAccessService.getFreshUser(socket.user.id);
      if (!user) {
        logger.warn('socket.matchmaking_user_not_found', {
          userId: socket.user.id,
          socketId: socket.id,
        });
        socket.emit('error', { message: 'User not found' });
        return;
      }

      const selfGender = normalizeSelfGender(user.gender);
      if (!selfGender) {
        emitMatchBlock(socket, {
          allowed: false,
          reason: 'profile_gender_required',
          message: 'Set your profile gender before joining matchmaking.',
        });
        return;
      }

      const locationDecision = playAccessService.getLocationDecision(user);
      if (!locationDecision.allowed) {
        logger.info('socket.matchmaking_blocked_location', {
          userId: user.id,
          socketId: socket.id,
        });
        emitMatchBlock(socket, locationDecision);
        return;
      }

      let match = null;
      let queueMeta = null;

      try {
        queueMeta = await matchmakingService.addToQueue(
          socket.id,
          preferredGender,
          {
            userId: user.id,
            selfGender,
            eloRating: user.eloRating,
            latitude: user.latitude,
            longitude: user.longitude,
            preferredDistance: user.preferredMatchDistance,
            priorityScore: entitlementService.getMatchmakingPriorityScore(user),
            planTier: user.planTier,
            boostActive:
              Boolean(user.boostedUntil) &&
              new Date(user.boostedUntil).getTime() > Date.now(),
          },
          { includeMeta: true },
        );
        match = queueMeta?.match || null;
        logger.debug('socket.matchmaking_queue_result', {
          userId: user.id,
          socketId: socket.id,
          matched: Boolean(match),
          admissionLevel: queueMeta?.admission?.level || 'normal',
          queueDepth: queueMeta?.queueDepthAfter ?? null,
          dbPoolWaiting: queueMeta?.dbPoolWaiting ?? null,
        });
      } catch (queueError) {
        if (queueError?.code === 'MATCHMAKING_QUEUE_OVERLOADED') {
          const overloadPayload = {
            message: 'Matchmaking is temporarily busy. Please retry shortly.',
            reason: queueError.reason || 'queue_hard_limit',
            level: queueError.level || 'hard',
            retryAfterMs: Number(
              queueError.retryAfterMs || realtime.matchmakingOverloadRetryMs || 1500,
            ),
            queueDepth: Number(queueError.queueDepth || 0),
          };
          logger.warn('socket.matchmaking_overloaded', {
            socketId: socket.id,
            userId: user.id,
            ...overloadPayload,
          });
          socket.emit('matchmaking_overloaded', overloadPayload);
          socket.emit('error', {
            message: overloadPayload.message,
            retryAfterMs: overloadPayload.retryAfterMs,
          });
          return;
        }

        logger.error('socket.matchmaking_queue_failed', {
          error: queueError.message,
          userId: user.id,
          socketId: socket.id,
        });
        await startWaitingForMatch(socket, io, preferredGender, user);
        return;
      }

      if (match) {
        const whiteDecision = await playAccessService.checkMatchAccess(
          match.players.white.userId,
          match.players.black.userId
        );
        const blackDecision = await playAccessService.checkMatchAccess(
          match.players.black.userId,
          match.players.white.userId
        );

        if (!whiteDecision.allowed || !blackDecision.allowed) {
          const whiteSocket = io.sockets.sockets.get(match.players.white.socketId);
          const blackSocket = io.sockets.sockets.get(match.players.black.socketId);

          if (!whiteDecision.allowed) {
            emitMatchBlock(whiteSocket, whiteDecision);
          }
          if (!blackDecision.allowed) {
            emitMatchBlock(blackSocket, blackDecision);
          }

          if (whiteDecision.allowed) {
            await requeueWaitingPlayer(io, match.players.white);
          }
          if (blackDecision.allowed) {
            await requeueWaitingPlayer(io, match.players.black);
          }
          return;
        }

        const whiteSocketId = match.players.white.socketId;
        const blackSocketId = match.players.black.socketId;
        const whiteSocket = io.sockets.sockets.get(whiteSocketId);
        const blackSocket = io.sockets.sockets.get(blackSocketId);

        if (!whiteSocket || !blackSocket) {
          if (whiteSocket) {
            await requeueWaitingPlayer(io, match.players.white);
          }

          if (blackSocket) {
            await requeueWaitingPlayer(io, match.players.black);
          }
          return;
        }

        botService.cancelFallbackTimer(match.players.white.socketId);
        botService.cancelFallbackTimer(match.players.black.socketId);

        const [whiteAccess, blackAccess] = await Promise.all([
          playAccessService.consumeMatchAccess(whiteDecision.user, match.players.black.userId),
          playAccessService.consumeMatchAccess(blackDecision.user, match.players.white.userId),
        ]);

        const gameState = await gameManager.createGame(match.gameId, match.players);
        const pickUpLine = await aiService.generateChessPickUpLine();
        const [whiteProfile, blackProfile] = await Promise.all([
          loadPlayerProfile(match.players.white.userId),
          loadPlayerProfile(match.players.black.userId),
        ]);

        if (whiteSocket) whiteSocket.join(match.gameId);
        if (blackSocket) blackSocket.join(match.gameId);

        const commonPayload = {
          gameId: match.gameId,
          board: gameState.board,
          pickUpLine,
          players: {
            white: whiteSocketId,
            black: blackSocketId,
          },
          userIds: {
            white: match.players.white.userId,
            black: match.players.black.userId,
          },
          playerProfiles: {
            white: whiteProfile,
            black: blackProfile,
          },
          whiteTime: gameState.whiteTime,
          blackTime: gameState.blackTime,
          lastMoveAt: gameState.lastMoveAt,
        };

        io.to(whiteSocketId).emit('game_start', {
          ...commonPayload,
          playerColor: 'white',
          opponentColor: 'black',
          opponentProfile: blackProfile,
          remainingNewPairings:
            typeof whiteAccess?.remaining === 'number' ? whiteAccess.remaining : null,
        });

        io.to(blackSocketId).emit('game_start', {
          ...commonPayload,
          playerColor: 'black',
          opponentColor: 'white',
          opponentProfile: whiteProfile,
          remainingNewPairings:
            typeof blackAccess?.remaining === 'number' ? blackAccess.remaining : null,
        });
      } else {
        await startWaitingForMatch(socket, io, preferredGender, user, queueMeta);
      }
    } catch (error) {
      logger.error('socket.matchmaking_select_gender_failed', {
        error: error.message,
        socketId: socket.id,
        userId: socket.user?.id || null,
      });
      socket.emit('error', { message: 'Failed to join matchmaking' });
    } finally {
      joinInFlight = false;
    }
  });

  socket.on('cancel_matchmaking', async () => {
    if (cancelInFlight) {
      socket.emit('error', {
        message: 'Matchmaking cancel is already in progress. Please wait.',
      });
      return;
    }

    cancelInFlight = true;
    try {
      realtimeMetricsService.markMatchmakingCancel({
        socketId: socket.id,
        userId: socket.user?.id || null,
      });
      if (socket.user?.id) {
        const cancelLimit = await rateLimitService.consume({
          key: `socket:matchmaking:cancel:${socket.user.id}:${socket.id}`,
          windowMs: abuse.rateLimits.matchmakingCancel.windowMs,
          max: abuse.rateLimits.matchmakingCancel.max,
        });
        if (!cancelLimit.allowed) {
          socket.emit('error', {
            message: 'Too many matchmaking cancel requests. Please slow down.',
          });
          return;
        }
      }

      botService.cancelFallbackTimer(socket.id);
      await matchmakingService.removeFromQueue(socket.id);
      socket.emit('matchmaking_cancelled', { message: 'Matchmaking cancelled' });
    } catch (error) {
      logger.warn('socket.matchmaking_cancel_failed', {
        error: error.message,
        socketId: socket.id,
      });
      socket.emit('error', { message: 'Failed to cancel matchmaking' });
    } finally {
      cancelInFlight = false;
    }
  });

  socket.on('get_queue_stats', async () => {
    try {
      const stats = await matchmakingService.getQueueStats();
      socket.emit('queue_stats', stats);
    } catch (error) {
      logger.warn('socket.matchmaking_get_queue_stats_failed', {
        error: error.message,
        socketId: socket.id,
      });
      socket.emit('error', { message: 'Failed to get queue stats' });
    }
  });
}

module.exports = matchmakingSocket;
