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
  if (indexes.some((index) => index.name === config.name)) {
    return;
  }

  await queryInterface.addIndex(tableName, config.fields, {
    ...config,
    transaction,
  });
}

module.exports = {
  async up(queryInterface, _Sequelize, transaction) {
    if (await tableExists(queryInterface, 'Users', transaction)) {
      await ensureIndex(queryInterface, 'Users', {
        name: 'users_nearby_visible_lat_lng_active_idx',
        fields: [
          'latitude',
          'longitude',
          { name: 'lastActiveAt', order: 'DESC' },
        ],
        where: {
          isLocationVisible: true,
        },
      }, transaction);

      await ensureIndex(queryInterface, 'Users', {
        name: 'users_discovery_boost_active_elo_idx',
        fields: [
          { name: 'boostedUntil', order: 'DESC' },
          { name: 'lastActiveAt', order: 'DESC' },
          { name: 'eloRating', order: 'DESC' },
        ],
      }, transaction);

      await ensureIndex(queryInterface, 'Users', {
        name: 'users_leaderboard_elo_active_idx',
        fields: [
          { name: 'eloRating', order: 'DESC' },
          { name: 'lastActiveAt', order: 'DESC' },
        ],
      }, transaction);
    }

    if (await tableExists(queryInterface, 'Follows', transaction)) {
      await ensureIndex(queryInterface, 'Follows', {
        name: 'follows_following_status_follower_idx',
        fields: ['followingId', 'status', 'followerId'],
      }, transaction);

      await ensureIndex(queryInterface, 'Follows', {
        name: 'follows_follower_status_following_idx',
        fields: ['followerId', 'status', 'followingId'],
      }, transaction);
    }

    if (await tableExists(queryInterface, 'UserLikes', transaction)) {
      await ensureIndex(queryInterface, 'UserLikes', {
        name: 'user_likes_liker_type_status_target_idx',
        fields: ['likerId', 'type', 'status', 'likedUserId'],
      }, transaction);

      await ensureIndex(queryInterface, 'UserLikes', {
        name: 'user_likes_liked_type_status_source_idx',
        fields: ['likedUserId', 'type', 'status', 'likerId'],
      }, transaction);
    }

    if (await tableExists(queryInterface, 'Games', transaction)) {
      await ensureIndex(queryInterface, 'Games', {
        name: 'games_white_player_created_idx',
        fields: ['whitePlayerId', { name: 'createdAt', order: 'DESC' }],
      }, transaction);

      await ensureIndex(queryInterface, 'Games', {
        name: 'games_black_player_created_idx',
        fields: ['blackPlayerId', { name: 'createdAt', order: 'DESC' }],
      }, transaction);
    }
  },
};
