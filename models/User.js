const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const bcrypt = require('bcryptjs');

const User = sequelize.define('User', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  username: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true,
    validate: {
      len: [3, 20]
    }
  },
  email: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true,
    validate: {
      isEmail: true
    }
  },
  password: {
    type: DataTypes.STRING,
    allowNull: true
  },
  googleId: {
    type: DataTypes.STRING,
    unique: true,
    allowNull: true
  },
  isMarketingConsent: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  gender: {
    type: DataTypes.ENUM('male', 'female'),
    allowNull: true
  },
  role: {
    type: DataTypes.ENUM('user', 'admin'),
    defaultValue: 'user'
  },
  accountStatus: {
    type: DataTypes.STRING,
    allowNull: false,
    defaultValue: 'active',
  },
  suspendedUntil: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  banReason: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  moderationNotes: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  lastLoginAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  failedLoginAttempts: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
  },
  lockedUntil: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  riskScore: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
  },
  riskLastUpdatedAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  credits: {
    type: DataTypes.INTEGER,
    defaultValue: 5
  },
  gamesPlayedInCredit: {
    type: DataTypes.INTEGER,
    defaultValue: 0
  },
  lastCreditRegen: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW
  },
  // Profile Info
  displayName: {
    type: DataTypes.STRING,
    allowNull: true
  },
  age: {
    type: DataTypes.INTEGER,
    allowNull: true
  },
  bio: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  interests: {
    type: DataTypes.JSONB,
    defaultValue: []
  },
  profilePhoto: {
    type: DataTypes.STRING,
    allowNull: true
  },
  isProfilePhotoVerified: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  // Location
  latitude: {
    type: DataTypes.FLOAT,
    allowNull: true
  },
  longitude: {
    type: DataTypes.FLOAT,
    allowNull: true
  },
  city: {
    type: DataTypes.STRING,
    allowNull: true
  },
  country: {
    type: DataTypes.STRING,
    allowNull: true
  },
  preferredMatchDistance: {
    type: DataTypes.INTEGER,
    defaultValue: 100 // Default 100km
  },
  matchPreferences: {
    type: DataTypes.JSONB,
    defaultValue: ['male', 'female']
  },
  lastActiveAt: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW
  },
  isLocationVisible: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true,
  },
  planTier: {
    type: DataTypes.STRING,
    allowNull: false,
    defaultValue: 'free',
  },
  planStatus: {
    type: DataTypes.STRING,
    allowNull: false,
    defaultValue: 'free',
  },
  activePlanCode: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  planStartedAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  planRenewsAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  planExpiresAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  planCancelledAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  locationUpdatedAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  anonymousBrowsingEnabled: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
  },
  superLikeBalance: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
  },
  boostedUntil: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  // Stats
  eloRating: {
    type: DataTypes.INTEGER,
    defaultValue: 1200
  },
  gamesPlayed: { type: DataTypes.INTEGER, defaultValue: 0 },
  wins: { type: DataTypes.INTEGER, defaultValue: 0 },
  losses: { type: DataTypes.INTEGER, defaultValue: 0 },
  draws: { type: DataTypes.INTEGER, defaultValue: 0 },
    totalMessages: { type: DataTypes.INTEGER, defaultValue: 0 },
    winStreak: { type: DataTypes.INTEGER, defaultValue: 0 },
  maxWinStreak: { type: DataTypes.INTEGER, defaultValue: 0 },
  // Achievements (stored as JSON array)
  achievements: {
    type: DataTypes.JSONB,
    defaultValue: []
  }
}, {
  indexes: [
    { fields: ['accountStatus'] },
    { fields: ['lockedUntil'] },
    { fields: ['riskScore'] },
    { fields: ['latitude', 'longitude'] },
    { fields: ['isLocationVisible'] },
    { fields: ['planTier'] },
    { fields: ['planStatus'] },
    { fields: ['boostedUntil'] },
  ],
  hooks: {
    beforeCreate: async (user) => {
      if (user.password) {
        const salt = await bcrypt.genSalt(10);
        user.password = await bcrypt.hash(user.password, salt);
      }
    },
    beforeUpdate: async (user) => {
      if (user.changed('password')) {
        const salt = await bcrypt.genSalt(10);
        user.password = await bcrypt.hash(user.password, salt);
      }
    }
  }
});

User.prototype.comparePassword = async function(password) {
  return await bcrypt.compare(password, this.password);
};

module.exports = User;
