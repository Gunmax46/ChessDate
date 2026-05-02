const sequelize = require('../config/database');
const User = require('./User');
const Game = require('./Game');
const SystemSettings = require('./SystemSettings');
const Follow = require('./Follow');
const Message = require('./Message');
const UserSafetyAction = require('./UserSafetyAction');
const UserReport = require('./UserReport');
const SavedPlayer = require('./SavedPlayer');
const PaymentProfile = require('./PaymentProfile');
const UserSubscription = require('./UserSubscription');
const PaymentOrder = require('./PaymentOrder');
const PaymentEvent = require('./PaymentEvent');
const UsageCounter = require('./UsageCounter');
const UserLike = require('./UserLike');
const ProfileBoost = require('./ProfileBoost');
const AuditLog = require('./AuditLog');
const AnalyticsEvent = require('./AnalyticsEvent');

// Define relationships
User.hasMany(Game, { foreignKey: 'whitePlayerId', as: 'whiteGames' });
User.hasMany(Game, { foreignKey: 'blackPlayerId', as: 'blackGames' });
Game.belongsTo(User, { foreignKey: 'whitePlayerId', as: 'whitePlayer' });
Game.belongsTo(User, { foreignKey: 'blackPlayerId', as: 'blackPlayer' });
Game.belongsTo(User, { foreignKey: 'winnerId', as: 'winner' });

// Follow relationships
User.hasMany(Follow, { foreignKey: 'followerId', as: 'following' });
User.hasMany(Follow, { foreignKey: 'followingId', as: 'followers' });
Follow.belongsTo(User, { foreignKey: 'followerId', as: 'follower' });
Follow.belongsTo(User, { foreignKey: 'followingId', as: 'followed' });

// Message relationships
User.hasMany(Message, { foreignKey: 'senderId', as: 'sentMessages' });
User.hasMany(Message, { foreignKey: 'receiverId', as: 'receivedMessages' });
Message.belongsTo(User, { foreignKey: 'senderId', as: 'sender' });
Message.belongsTo(User, { foreignKey: 'receiverId', as: 'receiver' });

// Safety relationships
User.hasMany(UserSafetyAction, { foreignKey: 'userId', as: 'safetyActions' });
User.hasMany(UserSafetyAction, { foreignKey: 'targetUserId', as: 'safetyTargetActions' });
UserSafetyAction.belongsTo(User, { foreignKey: 'userId', as: 'user' });
UserSafetyAction.belongsTo(User, { foreignKey: 'targetUserId', as: 'targetUser' });

// Reports
User.hasMany(UserReport, { foreignKey: 'reporterId', as: 'reportsCreated' });
User.hasMany(UserReport, { foreignKey: 'targetUserId', as: 'reportsReceived' });
UserReport.belongsTo(User, { foreignKey: 'reporterId', as: 'reporter' });
UserReport.belongsTo(User, { foreignKey: 'targetUserId', as: 'reportedUser' });
UserReport.belongsTo(User, { foreignKey: 'reviewedByUserId', as: 'reviewedByUser' });

// Saved players
User.hasMany(SavedPlayer, { foreignKey: 'userId', as: 'savedPlayers' });
User.hasMany(SavedPlayer, { foreignKey: 'targetUserId', as: 'savedByPlayers' });
SavedPlayer.belongsTo(User, { foreignKey: 'userId', as: 'user' });
SavedPlayer.belongsTo(User, { foreignKey: 'targetUserId', as: 'targetUser' });

// Billing and entitlement relationships
User.hasMany(PaymentProfile, { foreignKey: 'userId', as: 'paymentProfiles' });
PaymentProfile.belongsTo(User, { foreignKey: 'userId', as: 'user' });

User.hasMany(UserSubscription, { foreignKey: 'userId', as: 'subscriptions' });
UserSubscription.belongsTo(User, { foreignKey: 'userId', as: 'user' });

User.hasMany(PaymentOrder, { foreignKey: 'userId', as: 'paymentOrders' });
PaymentOrder.belongsTo(User, { foreignKey: 'userId', as: 'user' });

PaymentOrder.hasMany(PaymentEvent, { foreignKey: 'paymentOrderId', as: 'events' });
PaymentEvent.belongsTo(PaymentOrder, { foreignKey: 'paymentOrderId', as: 'paymentOrder' });

User.hasMany(UsageCounter, { foreignKey: 'userId', as: 'usageCounters' });
UsageCounter.belongsTo(User, { foreignKey: 'userId', as: 'user' });

User.hasMany(UserLike, { foreignKey: 'likerId', as: 'likesSent' });
User.hasMany(UserLike, { foreignKey: 'likedUserId', as: 'likesReceived' });
UserLike.belongsTo(User, { foreignKey: 'likerId', as: 'liker' });
UserLike.belongsTo(User, { foreignKey: 'likedUserId', as: 'likedUser' });

User.hasMany(ProfileBoost, { foreignKey: 'userId', as: 'profileBoosts' });
ProfileBoost.belongsTo(User, { foreignKey: 'userId', as: 'user' });
ProfileBoost.belongsTo(PaymentOrder, { foreignKey: 'paymentOrderId', as: 'paymentOrder' });

User.hasMany(AuditLog, { foreignKey: 'actorUserId', as: 'auditActions' });
User.hasMany(AuditLog, { foreignKey: 'targetUserId', as: 'auditTargets' });
AuditLog.belongsTo(User, { foreignKey: 'actorUserId', as: 'actorUser' });
AuditLog.belongsTo(User, { foreignKey: 'targetUserId', as: 'targetUser' });

User.hasMany(AnalyticsEvent, { foreignKey: 'userId', as: 'analyticsEvents' });
AnalyticsEvent.belongsTo(User, { foreignKey: 'userId', as: 'user' });

const db = {
  sequelize,
  User,
  Game,
  SystemSettings,
  Follow,
  Message,
  UserSafetyAction,
  UserReport,
  SavedPlayer,
  PaymentProfile,
  UserSubscription,
  PaymentOrder,
  PaymentEvent,
  UsageCounter,
  UserLike,
  ProfileBoost,
  AuditLog,
  AnalyticsEvent,
};

module.exports = db;
