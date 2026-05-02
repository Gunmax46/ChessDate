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

async function ensureColumn(queryInterface, tableName, columnName, definition, transaction) {
  const columns = await queryInterface.describeTable(tableName, { transaction });
  if (!columns[columnName]) {
    await queryInterface.addColumn(tableName, columnName, definition, { transaction });
  }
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
  async up(queryInterface, Sequelize, transaction) {
    if (await tableExists(queryInterface, 'Users', transaction)) {
      await ensureColumn(queryInterface, 'Users', 'accountStatus', {
        type: Sequelize.STRING,
        allowNull: false,
        defaultValue: 'active',
      }, transaction);
      await ensureColumn(queryInterface, 'Users', 'suspendedUntil', {
        type: Sequelize.DATE,
        allowNull: true,
      }, transaction);
      await ensureColumn(queryInterface, 'Users', 'banReason', {
        type: Sequelize.TEXT,
        allowNull: true,
      }, transaction);
      await ensureColumn(queryInterface, 'Users', 'moderationNotes', {
        type: Sequelize.TEXT,
        allowNull: true,
      }, transaction);
      await ensureColumn(queryInterface, 'Users', 'lastLoginAt', {
        type: Sequelize.DATE,
        allowNull: true,
      }, transaction);
      await ensureColumn(queryInterface, 'Users', 'failedLoginAttempts', {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 0,
      }, transaction);
      await ensureColumn(queryInterface, 'Users', 'lockedUntil', {
        type: Sequelize.DATE,
        allowNull: true,
      }, transaction);
      await ensureColumn(queryInterface, 'Users', 'riskScore', {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 0,
      }, transaction);
      await ensureColumn(queryInterface, 'Users', 'riskLastUpdatedAt', {
        type: Sequelize.DATE,
        allowNull: true,
      }, transaction);

      await ensureIndex(queryInterface, 'Users', {
        name: 'users_account_status_idx',
        fields: ['accountStatus'],
      }, transaction);
      await ensureIndex(queryInterface, 'Users', {
        name: 'users_locked_until_idx',
        fields: ['lockedUntil'],
      }, transaction);
      await ensureIndex(queryInterface, 'Users', {
        name: 'users_risk_score_idx',
        fields: ['riskScore'],
      }, transaction);
    }

    if (await tableExists(queryInterface, 'UserReports', transaction)) {
      await ensureColumn(queryInterface, 'UserReports', 'category', {
        type: Sequelize.STRING,
        allowNull: false,
        defaultValue: 'other',
      }, transaction);
      await ensureColumn(queryInterface, 'UserReports', 'severity', {
        type: Sequelize.STRING,
        allowNull: false,
        defaultValue: 'low',
      }, transaction);
      await ensureColumn(queryInterface, 'UserReports', 'reviewedAt', {
        type: Sequelize.DATE,
        allowNull: true,
      }, transaction);
      await ensureColumn(queryInterface, 'UserReports', 'reviewedByUserId', {
        type: Sequelize.UUID,
        allowNull: true,
      }, transaction);
      await ensureColumn(queryInterface, 'UserReports', 'resolutionAction', {
        type: Sequelize.STRING,
        allowNull: true,
      }, transaction);
      await ensureColumn(queryInterface, 'UserReports', 'resolutionNote', {
        type: Sequelize.TEXT,
        allowNull: true,
      }, transaction);
      await ensureColumn(queryInterface, 'UserReports', 'metadata', {
        type: Sequelize.JSONB,
        allowNull: false,
        defaultValue: {},
      }, transaction);

      await ensureIndex(queryInterface, 'UserReports', {
        name: 'user_reports_status_created_idx',
        fields: ['status', 'createdAt'],
      }, transaction);
      await ensureIndex(queryInterface, 'UserReports', {
        name: 'user_reports_target_created_idx',
        fields: ['targetUserId', 'createdAt'],
      }, transaction);
      await ensureIndex(queryInterface, 'UserReports', {
        name: 'user_reports_reporter_target_status_idx',
        fields: ['reporterId', 'targetUserId', 'status'],
      }, transaction);
    }

    if (!(await tableExists(queryInterface, 'AuditLogs', transaction))) {
      await queryInterface.createTable('AuditLogs', {
        id: {
          type: Sequelize.UUID,
          allowNull: false,
          primaryKey: true,
          defaultValue: Sequelize.literal('gen_random_uuid()'),
        },
        actorUserId: { type: Sequelize.UUID, allowNull: true },
        targetUserId: { type: Sequelize.UUID, allowNull: true },
        action: { type: Sequelize.STRING, allowNull: false },
        entityType: { type: Sequelize.STRING, allowNull: true },
        entityId: { type: Sequelize.STRING, allowNull: true },
        status: { type: Sequelize.STRING, allowNull: false, defaultValue: 'success' },
        severity: { type: Sequelize.STRING, allowNull: false, defaultValue: 'info' },
        summary: { type: Sequelize.TEXT, allowNull: true },
        requestId: { type: Sequelize.STRING, allowNull: true },
        sourceIpHash: { type: Sequelize.STRING, allowNull: true },
        userAgent: { type: Sequelize.STRING, allowNull: true },
        metadata: { type: Sequelize.JSONB, allowNull: false, defaultValue: {} },
        createdAt: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
        updatedAt: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
      }, { transaction });
    }

    await ensureIndex(queryInterface, 'AuditLogs', {
      name: 'audit_logs_actor_created_idx',
      fields: ['actorUserId', 'createdAt'],
    }, transaction);
    await ensureIndex(queryInterface, 'AuditLogs', {
      name: 'audit_logs_target_created_idx',
      fields: ['targetUserId', 'createdAt'],
    }, transaction);
    await ensureIndex(queryInterface, 'AuditLogs', {
      name: 'audit_logs_action_created_idx',
      fields: ['action', 'createdAt'],
    }, transaction);

    if (!(await tableExists(queryInterface, 'AnalyticsEvents', transaction))) {
      await queryInterface.createTable('AnalyticsEvents', {
        id: {
          type: Sequelize.UUID,
          allowNull: false,
          primaryKey: true,
          defaultValue: Sequelize.literal('gen_random_uuid()'),
        },
        eventName: { type: Sequelize.STRING, allowNull: false },
        userId: { type: Sequelize.UUID, allowNull: true },
        requestId: { type: Sequelize.STRING, allowNull: true },
        sessionId: { type: Sequelize.STRING, allowNull: true },
        source: { type: Sequelize.STRING, allowNull: false, defaultValue: 'server' },
        path: { type: Sequelize.STRING, allowNull: true },
        properties: { type: Sequelize.JSONB, allowNull: false, defaultValue: {} },
        occurredAt: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
        createdAt: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
        updatedAt: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
      }, { transaction });
    }

    await ensureIndex(queryInterface, 'AnalyticsEvents', {
      name: 'analytics_events_name_occurred_idx',
      fields: ['eventName', 'occurredAt'],
    }, transaction);
    await ensureIndex(queryInterface, 'AnalyticsEvents', {
      name: 'analytics_events_user_occurred_idx',
      fields: ['userId', 'occurredAt'],
    }, transaction);

    await ensureIndex(queryInterface, 'Messages', {
      name: 'messages_sender_receiver_created_idx',
      fields: ['senderId', 'receiverId', 'createdAt'],
    }, transaction);
    await ensureIndex(queryInterface, 'Messages', {
      name: 'messages_receiver_read_sender_idx',
      fields: ['receiverId', 'isRead', 'senderId'],
    }, transaction);
    await ensureIndex(queryInterface, 'Messages', {
      name: 'messages_sender_created_idx',
      fields: ['senderId', 'createdAt'],
    }, transaction);

    await ensureIndex(queryInterface, 'Follows', {
      name: 'follows_unique_pair_idx',
      unique: true,
      fields: ['followerId', 'followingId'],
    }, transaction);
    await ensureIndex(queryInterface, 'Follows', {
      name: 'follows_following_status_idx',
      fields: ['followingId', 'status'],
    }, transaction);
    await ensureIndex(queryInterface, 'Follows', {
      name: 'follows_follower_status_idx',
      fields: ['followerId', 'status'],
    }, transaction);
  },
};
