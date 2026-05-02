'use strict';

const { User } = require('../models');
const aiService = require('../services/aiService');
const botService = require('../services/BotService');
const gameManager = require('../services/gameManager');
const matchmakingService = require('../services/matchmakingService');
const playAccessService = require('../services/playAccessService');
const presenceService = require('../services/presenceService');
const safetyService = require('../services/safetyService');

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

const CHALLENGE_TTL_MS = 60_000;
const pendingChallenges = new Map();

const createChallengeId = () =>
  `challenge_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

const loadPlayerProfile = async (userId) => {
  if (!userId || String(userId).startsWith('bot-')) return null;
  const user = await User.findByPk(userId, { attributes: publicPlayerAttributes });
  return user ? user.toJSON() : null;
};

function challengeSocket(socket, io) {
  socket.on('challenge_player', async (data) => {
    try {
      if (!socket.user) {
        socket.emit('error', { message: 'Please sign in to challenge players' });
        return;
      }

      const opponentId = String(data?.opponentId || '').trim();
      if (!opponentId) {
        socket.emit('error', { message: 'Missing opponentId' });
        return;
      }

      if (String(socket.user.id) === opponentId) {
        socket.emit('error', { message: 'You cannot challenge yourself' });
        return;
      }

      const blocked = await safetyService.areUsersBlocked(socket.user.id, opponentId);
      if (blocked) {
        socket.emit('challenge_failed', { message: 'You cannot challenge this player' });
        return;
      }

      const opponentSocketIds = presenceService.getSocketIds(opponentId);
      if (!opponentSocketIds.length) {
        socket.emit('challenge_failed', { message: 'Player is offline' });
        return;
      }

      const [challengerDecision, opponentDecision] = await Promise.all([
        playAccessService.checkMatchAccess(socket.user.id, opponentId),
        playAccessService.checkMatchAccess(opponentId, socket.user.id),
      ]);

      if (!challengerDecision.allowed) {
        socket.emit('challenge_failed', {
          reason: challengerDecision.reason,
          message: challengerDecision.message,
        });
        return;
      }

      if (!opponentDecision.allowed) {
        socket.emit('challenge_failed', {
          reason: opponentDecision.reason,
          message: 'This player cannot accept challenges right now.',
        });
        return;
      }

      const challengeId = createChallengeId();
      const record = {
        challengeId,
        fromUserId: String(socket.user.id),
        fromSocketId: socket.id,
        toUserId: opponentId,
        createdAt: Date.now(),
      };

      pendingChallenges.set(challengeId, record);
      setTimeout(() => pendingChallenges.delete(challengeId), CHALLENGE_TTL_MS);

      const challengerProfile = await loadPlayerProfile(socket.user.id);

      opponentSocketIds.forEach((socketId) => {
        io.to(socketId).emit('challenge_received', {
          challengeId,
          challenger: challengerProfile,
        });
      });

      socket.emit('challenge_sent', {
        challengeId,
        opponentId,
      });
    } catch (error) {
      console.error('challenge_player error:', error);
      socket.emit('challenge_failed', { message: 'Failed to send challenge' });
    }
  });

  socket.on('challenge_response', async (data) => {
    try {
      if (!socket.user) return;

      const challengeId = String(data?.challengeId || '').trim();
      const accepted = Boolean(data?.accepted);

      const record = pendingChallenges.get(challengeId);
      if (!record) {
        socket.emit('challenge_failed', { message: 'Challenge expired' });
        return;
      }

      if (String(socket.user.id) !== String(record.toUserId)) {
        socket.emit('error', { message: 'Not authorized to respond to this challenge' });
        return;
      }

      pendingChallenges.delete(challengeId);

      const challengerSocket = io.sockets.sockets.get(record.fromSocketId);
      if (!challengerSocket) {
        socket.emit('challenge_failed', { message: 'Challenger went offline' });
        return;
      }

      if (!accepted) {
        io.to(record.fromSocketId).emit('challenge_rejected', {
          challengeId,
          opponentId: record.toUserId,
        });
        return;
      }

      const [challengerDecision, opponentDecision] = await Promise.all([
        playAccessService.checkMatchAccess(record.fromUserId, record.toUserId),
        playAccessService.checkMatchAccess(record.toUserId, record.fromUserId),
      ]);

      if (!challengerDecision.allowed) {
        io.to(record.fromSocketId).emit('challenge_failed', {
          reason: challengerDecision.reason,
          message: challengerDecision.message,
        });
        socket.emit('challenge_failed', {
          message: 'Challenge could not start because the challenger is no longer eligible.',
        });
        return;
      }

      if (!opponentDecision.allowed) {
        socket.emit('challenge_failed', {
          reason: opponentDecision.reason,
          message: opponentDecision.message,
        });
        io.to(record.fromSocketId).emit('challenge_failed', {
          message: 'Challenge could not start because the opponent is no longer eligible.',
        });
        return;
      }

      await Promise.all([
        matchmakingService.removeFromQueue(record.fromSocketId),
        matchmakingService.removeFromQueue(socket.id),
      ]);

      botService.cancelFallbackTimer(record.fromSocketId);
      botService.cancelFallbackTimer(socket.id);

      await Promise.all([
        playAccessService.consumeMatchAccess(challengerDecision.user, record.toUserId),
        playAccessService.consumeMatchAccess(opponentDecision.user, record.fromUserId),
      ]);

      const gameId = matchmakingService.generateGameId();
      const challengerUserId = String(record.fromUserId);
      const opponentUserId = String(record.toUserId);

      const challengerGoesWhite = Math.random() < 0.5;
      const players = challengerGoesWhite
        ? {
            white: { socketId: record.fromSocketId, userId: challengerUserId },
            black: { socketId: socket.id, userId: opponentUserId },
          }
        : {
            white: { socketId: socket.id, userId: opponentUserId },
            black: { socketId: record.fromSocketId, userId: challengerUserId },
          };

      const gameState = await gameManager.createGame(gameId, players);
      const pickUpLine = await aiService.generateChessPickUpLine();

      const [whiteProfile, blackProfile] = await Promise.all([
        loadPlayerProfile(players.white.userId),
        loadPlayerProfile(players.black.userId),
      ]);

      const whiteSocket = io.sockets.sockets.get(players.white.socketId);
      const blackSocket = io.sockets.sockets.get(players.black.socketId);
      if (whiteSocket) whiteSocket.join(gameId);
      if (blackSocket) blackSocket.join(gameId);

      const commonPayload = {
        gameId,
        board: gameState.board,
        pickUpLine,
        players: {
          white: players.white.socketId,
          black: players.black.socketId,
        },
        userIds: {
          white: players.white.userId,
          black: players.black.userId,
        },
        playerProfiles: {
          white: whiteProfile,
          black: blackProfile,
        },
        whiteTime: gameState.whiteTime,
        blackTime: gameState.blackTime,
        lastMoveAt: gameState.lastMoveAt,
      };

      io.to(players.white.socketId).emit('game_start', {
        ...commonPayload,
        playerColor: 'white',
        opponentColor: 'black',
        opponentProfile: blackProfile,
      });

      io.to(players.black.socketId).emit('game_start', {
        ...commonPayload,
        playerColor: 'black',
        opponentColor: 'white',
        opponentProfile: whiteProfile,
      });

      io.to(record.fromSocketId).emit('challenge_accepted', { challengeId, gameId });
      io.to(socket.id).emit('challenge_accepted', { challengeId, gameId });
    } catch (error) {
      console.error('challenge_response error:', error);
      socket.emit('challenge_failed', { message: 'Failed to respond to challenge' });
    }
  });
}

module.exports = challengeSocket;
