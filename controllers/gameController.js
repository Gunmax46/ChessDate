const { Op } = require('sequelize');
const { Game, User } = require('../models');
const gameManager = require('../services/gameManager');
const chessService = require('../services/chessService');

const safePlayerAttributes = [
  'id',
  'username',
  'displayName',
  'profilePhoto',
  'isProfilePhotoVerified',
  'eloRating',
];

const serializePlayer = (player) => {
  if (!player) return null;
  const raw = typeof player.toJSON === 'function' ? player.toJSON() : player;
  return {
    ...raw,
    isBot: String(raw.id || '').startsWith('bot-'),
  };
};

const serializeChatMessages = (gameState) =>
  (Array.isArray(gameState?.chatMessages) ? gameState.chatMessages : []).map((message) => ({
    playerId: message.playerId,
    playerColor:
      gameState?.userIds?.white && String(message.playerId) === String(gameState.userIds.white)
        ? 'white'
        : gameState?.userIds?.black && String(message.playerId) === String(gameState.userIds.black)
          ? 'black'
          : 'white',
    message: message.message,
    timestamp: message.timestamp,
  }));

exports.getSavedGame = async (req, res) => {
  try {
    const { gameId } = req.params;
    const viewerId = req.user.id;

    const gameRecord = await Game.findOne({
      where: {
        gameId,
        [Op.or]: [
          { whitePlayerId: viewerId },
          { blackPlayerId: viewerId },
        ],
      },
      include: [
        { model: User, as: 'whitePlayer', attributes: safePlayerAttributes },
        { model: User, as: 'blackPlayer', attributes: safePlayerAttributes },
      ],
    });

    if (!gameRecord) {
      return res.status(404).json({ message: 'Game not found' });
    }

    const gameState = gameManager.buildStoredGameState(gameRecord);
    if (!gameState) {
      return res.status(500).json({ message: 'Could not load this game right now.' });
    }

    const playerColor =
      String(gameState.userIds?.white) === String(viewerId) ? 'white' : 'black';
    const opponentColor = playerColor === 'white' ? 'black' : 'white';
    const playerProfiles = {
      white: serializePlayer(gameRecord.whitePlayer),
      black: serializePlayer(gameRecord.blackPlayer),
    };

    res.json({
      gameId: gameState.gameId,
      status: gameState.status,
      winner: gameState.winner || null,
      result: gameState.result || null,
      board: gameState.board,
      moves: Array.isArray(gameState.moves) ? gameState.moves : [],
      chatMessages: serializeChatMessages(gameState),
      gameStatus: chessService.getGameStatus(gameState.board),
      playerColor,
      opponentColor,
      userIds: gameState.userIds,
      playerProfiles,
      opponentProfile: opponentColor === 'white' ? playerProfiles.white : playerProfiles.black,
      whiteTime: gameState.whiteTime,
      blackTime: gameState.blackTime,
      lastMoveAt: gameState.lastMoveAt,
      startedAt: gameRecord.startedAt,
      endedAt: gameRecord.endedAt,
    });
  } catch (error) {
    console.error('getSavedGame error:', error);
    res.status(500).json({ message: 'Failed to load the saved game.' });
  }
};
