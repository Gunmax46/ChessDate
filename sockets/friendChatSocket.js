const { Op } = require('sequelize');
const { Message } = require('../models');
const followService = require('../services/followService');
const abusePreventionService = require('../services/abusePreventionService');
const analyticsService = require('../services/analyticsService');
const messageService = require('../services/messageService');
const playAccessService = require('../services/playAccessService');
const realtimeService = require('../services/realtimeService');
const safetyService = require('../services/safetyService');
const rateLimitService = require('../services/rateLimitService');
const realtimeMetricsService = require('../services/realtimeMetricsService');
const logger = require('../services/logger');
const { abuse } = require('../config/appConfig');

const buildRoomId = (userId, friendId) =>
  [String(userId), String(friendId)].sort().join('_');

const emitConversationRefresh = async (io, userIds = []) => {
  const seenIds = new Set();

  for (const userId of userIds) {
    const normalizedId = String(userId || '');
    if (!normalizedId || seenIds.has(normalizedId)) continue;
    seenIds.add(normalizedId);

    await messageService.emitUnreadUpdate(io, normalizedId);
    messageService.emitInboxUpdate(io, normalizedId);
  }
};

function friendChatSocket(socket, io) {
  socket.on('join_friend_chat', async (data) => {
    try {
      if (!socket.user) {
        socket.emit('error', { message: 'Please log in to use messages' });
        return;
      }

      const friendId = String(data?.friendId || '');
      const userId = String(socket.user.id);

      if (!friendId) {
        socket.emit('error', { message: 'Missing player to message' });
        return;
      }

      const joinAllowance = await rateLimitService.consume({
        key: `socket:friend-chat:join:${userId}:${socket.id}`,
        windowMs: abuse.rateLimits.socketJoinFriendChat.windowMs,
        max: abuse.rateLimits.socketJoinFriendChat.max,
      });
      if (!joinAllowance.allowed) {
        realtimeMetricsService.markFriendMessageBlocked({
          reason: 'join_rate_limited',
          userId,
        });
        socket.emit('error', {
          message: 'Too many chat join requests. Please slow down.',
        });
        return;
      }

      const canMessage = await followService.canUsersMessage(userId, friendId);
      if (!canMessage) {
        const blocked = await safetyService.areUsersBlocked(userId, friendId);
        socket.emit('error', {
          message: blocked
            ? 'This conversation is unavailable because one of you is blocked'
            : 'Like each other, follow, or receive a Premium Super Like to unlock messages',
        });
        return;
      }

      const roomId = buildRoomId(userId, friendId);
      socket.join(roomId);

      const readResult = await messageService.markConversationRead(userId, friendId);
      if (readResult.updatedCount > 0) {
        await realtimeService.emitToUsers([userId, friendId], 'friend_messages_read', {
          readerId: userId,
          friendId,
          readAt: readResult.readAt,
        });
      }

      const history = await Message.findAll({
        where: {
          [Op.or]: [
            { senderId: userId, receiverId: friendId },
            { senderId: friendId, receiverId: userId },
          ],
        },
        order: [['createdAt', 'ASC']],
        limit: 50,
      });

      socket.emit('friend_chat_history', { friendId, history });
      await emitConversationRefresh(io, [userId, friendId]);
    } catch (error) {
      logger.warn('socket.friend_chat_join_failed', {
        error: error.message,
        socketId: socket.id,
        userId: socket.user?.id || null,
      });
      socket.emit('error', { message: 'Failed to join friend chat' });
    }
  });

  socket.on('send_friend_message', async (data) => {
    try {
      if (!socket.user) {
        socket.emit('error', { message: 'Please log in to use messages' });
        return;
      }

      const friendId = String(data?.friendId || '');
      const userId = String(socket.user.id);
      const trimmedContent = data?.content?.trim();

      if (!friendId || !trimmedContent) return;

      const canMessage = await followService.canUsersMessage(userId, friendId);
      if (!canMessage) {
        const blocked = await safetyService.areUsersBlocked(userId, friendId);
        socket.emit('error', {
          message: blocked
            ? 'This conversation is unavailable because one of you is blocked'
            : 'Like each other, follow, or receive a Premium Super Like to unlock messages',
        });
        return;
      }

      const chatDecision = await playAccessService.checkChatAccess(userId, friendId);
      if (!chatDecision.allowed) {
        realtimeMetricsService.markFriendMessageBlocked({
          reason: chatDecision.reason || 'chat_access_denied',
          userId,
        });
        socket.emit('friend_message_blocked', chatDecision);
        socket.emit('error', { message: chatDecision.message });
        return;
      }

      const abuseDecision = await abusePreventionService.evaluateFriendMessage({
        senderId: userId,
        receiverId: friendId,
        content: trimmedContent,
        requestContext: {
          sourceIp: socket.handshake.address,
        },
      });
      if (!abuseDecision.allowed) {
        realtimeMetricsService.markFriendMessageBlocked({
          reason: abuseDecision.reason || 'abuse_block',
          userId,
        });
        socket.emit('friend_message_blocked', abuseDecision);
        socket.emit('error', { message: abuseDecision.message });
        return;
      }

      const roomId = buildRoomId(userId, friendId);
      const roomSockets = io.sockets.adapter.rooms.get(roomId) || new Set();
      const recipientIsViewingConversation = Array.from(roomSockets).some((roomSocketId) => {
        const roomSocket = io.sockets.sockets.get(roomSocketId);
        return String(roomSocket?.user?.id || '') === friendId;
      });

      const message = await Message.create({
        senderId: userId,
        receiverId: friendId,
        content: trimmedContent,
        isRead: recipientIsViewingConversation,
      });
      realtimeMetricsService.markFriendMessageSent({
        userId,
        receiverId: friendId,
      });

      await playAccessService.consumeChatAccess(chatDecision.user, {
        otherUserId: friendId,
      });

      await realtimeService.emitToUsers([userId, friendId], 'new_friend_message', message);
      await analyticsService.track('friend_message_sent', {
        userId,
        source: 'server',
        path: 'socket:send_friend_message',
        properties: {
          receiverId: friendId,
          isRead: recipientIsViewingConversation,
        },
      });
      if (recipientIsViewingConversation) {
        await realtimeService.emitToUsers([userId, friendId], 'friend_messages_read', {
          readerId: friendId,
          friendId: userId,
          readAt: new Date(),
        });
      }
      await emitConversationRefresh(io, [userId, friendId]);
    } catch (error) {
      logger.warn('socket.friend_message_send_failed', {
        error: error.message,
        socketId: socket.id,
        userId: socket.user?.id || null,
      });
      socket.emit('error', { message: 'Failed to send message' });
    }
  });
}

module.exports = friendChatSocket;
