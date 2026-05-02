const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const PaymentEvent = sequelize.define(
  'PaymentEvent',
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    provider: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    externalEventId: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    paymentOrderId: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'PaymentOrders',
        key: 'id',
      },
    },
    eventType: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    status: {
      type: DataTypes.STRING,
      allowNull: false,
      defaultValue: 'received',
    },
    payload: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: {},
    },
    processedAt: {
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
        fields: ['provider', 'externalEventId'],
      },
      { fields: ['status'] },
      { fields: ['paymentOrderId'] },
    ],
  }
);

module.exports = PaymentEvent;
