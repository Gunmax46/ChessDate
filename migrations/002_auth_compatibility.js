async function tableExists(queryInterface, tableName, transaction) {
  const tables = await queryInterface.showAllTables({ transaction });
  return tables
    .map((value) => {
      if (typeof value === 'string') return value;
      if (value?.tableName) return value.tableName;
      return String(value);
    })
    .map((value) => value.replace(/"/g, ''))
    .includes(tableName);
}

async function ensureIndex(queryInterface, tableName, config, transaction) {
  const indexes = await queryInterface.showIndex(tableName, { transaction });
  const exists = indexes.some((index) => index.name === config.name);
  if (!exists) {
    await queryInterface.addIndex(tableName, config.fields, {
      ...config,
      transaction,
    });
  }
}

module.exports = {
  async up(queryInterface, Sequelize, transaction) {
    if (!(await tableExists(queryInterface, 'Users', transaction))) {
      return;
    }

    await queryInterface.changeColumn(
      'Users',
      'password',
      {
        type: Sequelize.STRING,
        allowNull: true,
      },
      { transaction }
    );

    await queryInterface.changeColumn(
      'Users',
      'gender',
      {
        type: Sequelize.STRING,
        allowNull: true,
      },
      { transaction }
    );

    await ensureIndex(
      queryInterface,
      'Users',
      {
        name: 'users_google_id_unique',
        unique: true,
        fields: ['googleId'],
      },
      transaction
    );
  },
};
