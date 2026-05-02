const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const UserLike = sequelize.define(
  'UserLike',
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    likerId: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'Users',
        key: 'id',
      },
    },
    likedUserId: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'Users',
        key: 'id',
      },
    },
    type: {
      type: DataTypes.STRING,
      allowNull: false,
      defaultValue: 'like',
    },
    status: {
      type: DataTypes.STRING,
      allowNull: false,
      defaultValue: 'active',
    },
    matchedAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    seenAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    metadata: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: {},
    },
  },
  {
    indexes: [
      {
        unique: true,
        fields: ['likerId', 'likedUserId'],
      },
      { fields: ['likedUserId', 'status'] },
      { fields: ['type'] },
    ],
  }
);

module.exports = UserLike;
