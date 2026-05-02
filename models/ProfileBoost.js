const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const ProfileBoost = sequelize.define(
  'ProfileBoost',
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'Users',
        key: 'id',
      },
    },
    paymentOrderId: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'PaymentOrders',
        key: 'id',
      },
    },
    source: {
      type: DataTypes.STRING,
      allowNull: false,
      defaultValue: 'purchase',
    },
    status: {
      type: DataTypes.STRING,
      allowNull: false,
      defaultValue: 'active',
    },
    startsAt: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    endsAt: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    boostMultiplier: {
      type: DataTypes.DECIMAL(4, 2),
      allowNull: false,
      defaultValue: 1.5,
    },
    metadata: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: {},
    },
  },
  {
    indexes: [
      { fields: ['userId', 'status'] },
      { fields: ['endsAt'] },
    ],
  }
);

module.exports = ProfileBoost;
