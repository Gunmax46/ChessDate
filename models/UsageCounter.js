const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const UsageCounter = sequelize.define(
  'UsageCounter',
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
    metric: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    periodStart: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    scope: {
      type: DataTypes.STRING,
      allowNull: false,
      defaultValue: '',
    },
    count: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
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
        fields: ['userId', 'metric', 'periodStart', 'scope'],
      },
      { fields: ['metric', 'periodStart'] },
    ],
  }
);

module.exports = UsageCounter;
