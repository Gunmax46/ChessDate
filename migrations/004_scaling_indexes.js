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
  if (!indexes.some((index) => index.name === config.name)) {
    await queryInterface.addIndex(tableName, config.fields, {
      ...config,
      transaction,
    });
  }
}

module.exports = {
  async up(queryInterface, _Sequelize, transaction) {
    if (await tableExists(queryInterface, 'UserSafetyActions', transaction)) {
      await ensureIndex(queryInterface, 'UserSafetyActions', {
        name: 'user_safety_actions_user_type_idx',
        fields: ['userId', 'type'],
      }, transaction);
      await ensureIndex(queryInterface, 'UserSafetyActions', {
        name: 'user_safety_actions_target_type_idx',
        fields: ['targetUserId', 'type'],
      }, transaction);
    }

    if (await tableExists(queryInterface, 'UserLikes', transaction)) {
      await ensureIndex(queryInterface, 'UserLikes', {
        name: 'user_likes_liker_type_status_idx',
        fields: ['likerId', 'type', 'status'],
      }, transaction);
      await ensureIndex(queryInterface, 'UserLikes', {
        name: 'user_likes_liked_type_status_idx',
        fields: ['likedUserId', 'type', 'status'],
      }, transaction);
    }

    if (await tableExists(queryInterface, 'Games', transaction)) {
      await ensureIndex(queryInterface, 'Games', {
        name: 'games_status_created_idx',
        fields: ['status', 'createdAt'],
      }, transaction);
    }
  },
};
