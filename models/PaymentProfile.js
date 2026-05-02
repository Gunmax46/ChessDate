const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const PaymentProfile = sequelize.define(
  'PaymentProfile',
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
    providerCustomerId: {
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
      {
        unique: true,
        fields: ['userId', 'provider'],
      },
      {
        unique: true,
        fields: ['provider', 'providerCustomerId'],
      },
    ],
  }
);

module.exports = PaymentProfile;
