const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const PaymentOrder = sequelize.define(
  'PaymentOrder',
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
    provider: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    providerOrderId: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    providerPaymentId: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    offeringCode: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    offeringType: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    planTier: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    currency: {
      type: DataTypes.STRING,
      allowNull: false,
      defaultValue: 'INR',
    },
    amount: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    status: {
      type: DataTypes.STRING,
      allowNull: false,
      defaultValue: 'created',
    },
    metadata: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: {},
    },
    paidAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    failedAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    cancelledAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    indexes: [
      { fields: ['userId', 'createdAt'] },
      { fields: ['status'] },
      {
        unique: true,
        fields: ['provider', 'providerOrderId'],
      },
    ],
  }
);

module.exports = PaymentOrder;
