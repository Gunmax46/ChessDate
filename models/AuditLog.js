const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const AuditLog = sequelize.define(
  'AuditLog',
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    actorUserId: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    targetUserId: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    action: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    entityType: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    entityId: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    status: {
      type: DataTypes.STRING,
      allowNull: false,
      defaultValue: 'success',
    },
    severity: {
      type: DataTypes.STRING,
      allowNull: false,
      defaultValue: 'info',
    },
    summary: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    requestId: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    sourceIpHash: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    userAgent: {
      type: DataTypes.STRING,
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
      { fields: ['actorUserId', 'createdAt'] },
      { fields: ['targetUserId', 'createdAt'] },
      { fields: ['action', 'createdAt'] },
      { fields: ['requestId'] },
    ],
  },
);

module.exports = AuditLog;
