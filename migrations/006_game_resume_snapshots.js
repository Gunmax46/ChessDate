async function ensureColumn(queryInterface, tableName, columnName, definition, transaction) {
  const columns = await queryInterface.describeTable(tableName, { transaction });
  if (!columns[columnName]) {
    await queryInterface.addColumn(tableName, columnName, definition, { transaction });
  }
}

module.exports = {
  async up(queryInterface, Sequelize, transaction) {
    await ensureColumn(
      queryInterface,
      'Games',
      'currentFen',
      {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      transaction,
    );

    await ensureColumn(
      queryInterface,
      'Games',
      'whiteTime',
      {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 600000,
      },
      transaction,
    );

    await ensureColumn(
      queryInterface,
      'Games',
      'blackTime',
      {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 600000,
      },
      transaction,
    );

    await ensureColumn(
      queryInterface,
      'Games',
      'lastMoveAt',
      {
        type: Sequelize.BIGINT,
        allowNull: true,
      },
      transaction,
    );
  },
};
