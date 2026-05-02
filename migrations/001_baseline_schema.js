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

async function ensureColumn(queryInterface, tableName, columnName, definition, transaction) {
  const columns = await queryInterface.describeTable(tableName, { transaction });
  if (!columns[columnName]) {
    await queryInterface.addColumn(tableName, columnName, definition, { transaction });
  }
}

module.exports = {
  async up(queryInterface, Sequelize, transaction) {
    const timestampColumns = {
      createdAt: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.fn('NOW'),
      },
      updatedAt: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.fn('NOW'),
      },
    };

    if (!(await tableExists(queryInterface, 'Users', transaction))) {
      await queryInterface.createTable(
        'Users',
        {
          id: {
            type: Sequelize.UUID,
            allowNull: false,
            primaryKey: true,
            defaultValue: Sequelize.literal('gen_random_uuid()'),
          },
          username: {
            type: Sequelize.STRING,
            allowNull: false,
            unique: true,
          },
          email: {
            type: Sequelize.STRING,
            allowNull: false,
            unique: true,
          },
          password: {
            type: Sequelize.STRING,
            allowNull: true,
          },
          googleId: {
            type: Sequelize.STRING,
            allowNull: true,
            unique: true,
          },
          isMarketingConsent: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
          },
          gender: {
            type: Sequelize.STRING,
            allowNull: true,
          },
          role: {
            type: Sequelize.STRING,
            allowNull: false,
            defaultValue: 'user',
          },
          credits: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 5,
          },
          gamesPlayedInCredit: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 0,
          },
          lastCreditRegen: {
            type: Sequelize.DATE,
            allowNull: false,
            defaultValue: Sequelize.fn('NOW'),
          },
          displayName: {
            type: Sequelize.STRING,
            allowNull: true,
          },
          age: {
            type: Sequelize.INTEGER,
            allowNull: true,
          },
          bio: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          interests: {
            type: Sequelize.JSONB,
            allowNull: false,
            defaultValue: [],
          },
          profilePhoto: {
            type: Sequelize.STRING,
            allowNull: true,
          },
          isProfilePhotoVerified: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
          },
          latitude: {
            type: Sequelize.FLOAT,
            allowNull: true,
          },
          longitude: {
            type: Sequelize.FLOAT,
            allowNull: true,
          },
          city: {
            type: Sequelize.STRING,
            allowNull: true,
          },
          country: {
            type: Sequelize.STRING,
            allowNull: true,
          },
          preferredMatchDistance: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 100,
          },
          matchPreferences: {
            type: Sequelize.JSONB,
            allowNull: false,
            defaultValue: ['male', 'female'],
          },
          lastActiveAt: {
            type: Sequelize.DATE,
            allowNull: false,
            defaultValue: Sequelize.fn('NOW'),
          },
          isLocationVisible: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: true,
          },
          planTier: {
            type: Sequelize.STRING,
            allowNull: false,
            defaultValue: 'free',
          },
          planStatus: {
            type: Sequelize.STRING,
            allowNull: false,
            defaultValue: 'free',
          },
          activePlanCode: {
            type: Sequelize.STRING,
            allowNull: true,
          },
          planStartedAt: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          planRenewsAt: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          planExpiresAt: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          planCancelledAt: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          locationUpdatedAt: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          anonymousBrowsingEnabled: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
          },
          superLikeBalance: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 0,
          },
          boostedUntil: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          eloRating: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 1200,
          },
          gamesPlayed: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 0,
          },
          wins: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 0,
          },
          losses: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 0,
          },
          draws: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 0,
          },
          totalMessages: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 0,
          },
          winStreak: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 0,
          },
          maxWinStreak: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 0,
          },
          achievements: {
            type: Sequelize.JSONB,
            allowNull: false,
            defaultValue: [],
          },
          ...timestampColumns,
        },
        { transaction }
      );
    } else {
      await ensureColumn(queryInterface, 'Users', 'googleId', {
        type: Sequelize.STRING,
        allowNull: true,
      }, transaction);
      await ensureColumn(queryInterface, 'Users', 'isMarketingConsent', {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      }, transaction);
      await ensureColumn(queryInterface, 'Users', 'planTier', {
        type: Sequelize.STRING,
        allowNull: false,
        defaultValue: 'free',
      }, transaction);
      await ensureColumn(queryInterface, 'Users', 'planStatus', {
        type: Sequelize.STRING,
        allowNull: false,
        defaultValue: 'free',
      }, transaction);
      await ensureColumn(queryInterface, 'Users', 'activePlanCode', {
        type: Sequelize.STRING,
        allowNull: true,
      }, transaction);
      await ensureColumn(queryInterface, 'Users', 'planStartedAt', {
        type: Sequelize.DATE,
        allowNull: true,
      }, transaction);
      await ensureColumn(queryInterface, 'Users', 'planRenewsAt', {
        type: Sequelize.DATE,
        allowNull: true,
      }, transaction);
      await ensureColumn(queryInterface, 'Users', 'planExpiresAt', {
        type: Sequelize.DATE,
        allowNull: true,
      }, transaction);
      await ensureColumn(queryInterface, 'Users', 'planCancelledAt', {
        type: Sequelize.DATE,
        allowNull: true,
      }, transaction);
      await ensureColumn(queryInterface, 'Users', 'locationUpdatedAt', {
        type: Sequelize.DATE,
        allowNull: true,
      }, transaction);
      await ensureColumn(queryInterface, 'Users', 'anonymousBrowsingEnabled', {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      }, transaction);
      await ensureColumn(queryInterface, 'Users', 'superLikeBalance', {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 0,
      }, transaction);
      await ensureColumn(queryInterface, 'Users', 'boostedUntil', {
        type: Sequelize.DATE,
        allowNull: true,
      }, transaction);
    }

    await ensureIndex(queryInterface, 'Users', {
      name: 'users_latitude_longitude_idx',
      fields: ['latitude', 'longitude'],
    }, transaction);
    await ensureIndex(queryInterface, 'Users', {
      name: 'users_is_location_visible_idx',
      fields: ['isLocationVisible'],
    }, transaction);
    await ensureIndex(queryInterface, 'Users', {
      name: 'users_plan_tier_idx',
      fields: ['planTier'],
    }, transaction);
    await ensureIndex(queryInterface, 'Users', {
      name: 'users_plan_status_idx',
      fields: ['planStatus'],
    }, transaction);
    await ensureIndex(queryInterface, 'Users', {
      name: 'users_boosted_until_idx',
      fields: ['boostedUntil'],
    }, transaction);

    if (!(await tableExists(queryInterface, 'Games', transaction))) {
      await queryInterface.createTable(
        'Games',
        {
          id: {
            type: Sequelize.UUID,
            allowNull: false,
            primaryKey: true,
            defaultValue: Sequelize.literal('gen_random_uuid()'),
          },
          gameId: {
            type: Sequelize.STRING,
            allowNull: false,
            unique: true,
          },
          whitePlayerId: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          blackPlayerId: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          status: {
            type: Sequelize.STRING,
            allowNull: false,
            defaultValue: 'active',
          },
          winnerId: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          result: {
            type: Sequelize.STRING,
            allowNull: true,
          },
          moves: {
            type: Sequelize.JSONB,
            allowNull: false,
            defaultValue: [],
          },
          chatMessages: {
            type: Sequelize.JSONB,
            allowNull: false,
            defaultValue: [],
          },
          startedAt: {
            type: Sequelize.DATE,
            allowNull: false,
            defaultValue: Sequelize.fn('NOW'),
          },
          endedAt: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          ...timestampColumns,
        },
        { transaction }
      );
    }

    if (!(await tableExists(queryInterface, 'Follows', transaction))) {
      await queryInterface.createTable(
        'Follows',
        {
          id: {
            type: Sequelize.UUID,
            allowNull: false,
            primaryKey: true,
            defaultValue: Sequelize.literal('gen_random_uuid()'),
          },
          followerId: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          followingId: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          status: {
            type: Sequelize.STRING,
            allowNull: false,
            defaultValue: 'pending',
          },
          ...timestampColumns,
        },
        { transaction }
      );
    }

    if (!(await tableExists(queryInterface, 'Messages', transaction))) {
      await queryInterface.createTable(
        'Messages',
        {
          id: {
            type: Sequelize.UUID,
            allowNull: false,
            primaryKey: true,
            defaultValue: Sequelize.literal('gen_random_uuid()'),
          },
          senderId: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          receiverId: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          content: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          isRead: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
          },
          ...timestampColumns,
        },
        { transaction }
      );
    }

    if (!(await tableExists(queryInterface, 'UserSafetyActions', transaction))) {
      await queryInterface.createTable(
        'UserSafetyActions',
        {
          id: {
            type: Sequelize.UUID,
            allowNull: false,
            primaryKey: true,
            defaultValue: Sequelize.literal('gen_random_uuid()'),
          },
          userId: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          targetUserId: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          type: {
            type: Sequelize.STRING,
            allowNull: false,
          },
          ...timestampColumns,
        },
        { transaction }
      );
    }

    await ensureIndex(queryInterface, 'UserSafetyActions', {
      name: 'user_safety_actions_unique_idx',
      unique: true,
      fields: ['userId', 'targetUserId', 'type'],
    }, transaction);

    if (!(await tableExists(queryInterface, 'UserReports', transaction))) {
      await queryInterface.createTable(
        'UserReports',
        {
          id: {
            type: Sequelize.UUID,
            allowNull: false,
            primaryKey: true,
            defaultValue: Sequelize.literal('gen_random_uuid()'),
          },
          reporterId: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          targetUserId: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          reason: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          status: {
            type: Sequelize.STRING,
            allowNull: false,
            defaultValue: 'open',
          },
          ...timestampColumns,
        },
        { transaction }
      );
    }

    if (!(await tableExists(queryInterface, 'SavedPlayers', transaction))) {
      await queryInterface.createTable(
        'SavedPlayers',
        {
          id: {
            type: Sequelize.UUID,
            allowNull: false,
            primaryKey: true,
            defaultValue: Sequelize.literal('gen_random_uuid()'),
          },
          userId: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          targetUserId: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          kind: {
            type: Sequelize.STRING,
            allowNull: false,
          },
          sourceGameId: {
            type: Sequelize.STRING,
            allowNull: true,
          },
          ...timestampColumns,
        },
        { transaction }
      );
    }

    await ensureIndex(queryInterface, 'SavedPlayers', {
      name: 'saved_players_unique_idx',
      unique: true,
      fields: ['userId', 'targetUserId', 'kind'],
    }, transaction);

    if (!(await tableExists(queryInterface, 'system_settings', transaction))) {
      await queryInterface.createTable(
        'system_settings',
        {
          id: {
            type: Sequelize.INTEGER,
            allowNull: false,
            primaryKey: true,
            autoIncrement: true,
          },
          key: {
            type: Sequelize.STRING,
            allowNull: false,
            unique: true,
          },
          value: {
            type: Sequelize.STRING,
            allowNull: false,
            defaultValue: 'true',
          },
          ...timestampColumns,
        },
        { transaction }
      );
    }

    if (!(await tableExists(queryInterface, 'PaymentProfiles', transaction))) {
      await queryInterface.createTable(
        'PaymentProfiles',
        {
          id: {
            type: Sequelize.UUID,
            allowNull: false,
            primaryKey: true,
            defaultValue: Sequelize.literal('gen_random_uuid()'),
          },
          userId: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          provider: {
            type: Sequelize.STRING,
            allowNull: false,
          },
          providerCustomerId: {
            type: Sequelize.STRING,
            allowNull: true,
          },
          metadata: {
            type: Sequelize.JSONB,
            allowNull: false,
            defaultValue: {},
          },
          ...timestampColumns,
        },
        { transaction }
      );
    }

    await ensureIndex(queryInterface, 'PaymentProfiles', {
      name: 'payment_profiles_user_provider_unique_idx',
      unique: true,
      fields: ['userId', 'provider'],
    }, transaction);
    await ensureIndex(queryInterface, 'PaymentProfiles', {
      name: 'payment_profiles_provider_customer_unique_idx',
      unique: true,
      fields: ['provider', 'providerCustomerId'],
    }, transaction);

    if (!(await tableExists(queryInterface, 'UserSubscriptions', transaction))) {
      await queryInterface.createTable(
        'UserSubscriptions',
        {
          id: {
            type: Sequelize.UUID,
            allowNull: false,
            primaryKey: true,
            defaultValue: Sequelize.literal('gen_random_uuid()'),
          },
          userId: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          provider: {
            type: Sequelize.STRING,
            allowNull: false,
          },
          providerSubscriptionId: {
            type: Sequelize.STRING,
            allowNull: true,
          },
          planCode: {
            type: Sequelize.STRING,
            allowNull: false,
          },
          tier: {
            type: Sequelize.STRING,
            allowNull: false,
          },
          status: {
            type: Sequelize.STRING,
            allowNull: false,
            defaultValue: 'pending',
          },
          startedAt: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          currentPeriodStart: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          currentPeriodEnd: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          cancelAt: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          cancelledAt: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          endedAt: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          metadata: {
            type: Sequelize.JSONB,
            allowNull: false,
            defaultValue: {},
          },
          ...timestampColumns,
        },
        { transaction }
      );
    }

    await ensureIndex(queryInterface, 'UserSubscriptions', {
      name: 'user_subscriptions_user_status_idx',
      fields: ['userId', 'status'],
    }, transaction);
    await ensureIndex(queryInterface, 'UserSubscriptions', {
      name: 'user_subscriptions_tier_idx',
      fields: ['tier'],
    }, transaction);
    await ensureIndex(queryInterface, 'UserSubscriptions', {
      name: 'user_subscriptions_provider_subscription_idx',
      fields: ['provider', 'providerSubscriptionId'],
    }, transaction);

    if (!(await tableExists(queryInterface, 'PaymentOrders', transaction))) {
      await queryInterface.createTable(
        'PaymentOrders',
        {
          id: {
            type: Sequelize.UUID,
            allowNull: false,
            primaryKey: true,
            defaultValue: Sequelize.literal('gen_random_uuid()'),
          },
          userId: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          provider: {
            type: Sequelize.STRING,
            allowNull: false,
          },
          providerOrderId: {
            type: Sequelize.STRING,
            allowNull: true,
          },
          providerPaymentId: {
            type: Sequelize.STRING,
            allowNull: true,
          },
          offeringCode: {
            type: Sequelize.STRING,
            allowNull: false,
          },
          offeringType: {
            type: Sequelize.STRING,
            allowNull: false,
          },
          planTier: {
            type: Sequelize.STRING,
            allowNull: true,
          },
          currency: {
            type: Sequelize.STRING,
            allowNull: false,
            defaultValue: 'INR',
          },
          amount: {
            type: Sequelize.INTEGER,
            allowNull: false,
          },
          status: {
            type: Sequelize.STRING,
            allowNull: false,
            defaultValue: 'created',
          },
          metadata: {
            type: Sequelize.JSONB,
            allowNull: false,
            defaultValue: {},
          },
          paidAt: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          failedAt: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          cancelledAt: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          ...timestampColumns,
        },
        { transaction }
      );
    }

    await ensureIndex(queryInterface, 'PaymentOrders', {
      name: 'payment_orders_user_created_idx',
      fields: ['userId', 'createdAt'],
    }, transaction);
    await ensureIndex(queryInterface, 'PaymentOrders', {
      name: 'payment_orders_status_idx',
      fields: ['status'],
    }, transaction);
    await ensureIndex(queryInterface, 'PaymentOrders', {
      name: 'payment_orders_provider_order_unique_idx',
      unique: true,
      fields: ['provider', 'providerOrderId'],
    }, transaction);

    if (!(await tableExists(queryInterface, 'PaymentEvents', transaction))) {
      await queryInterface.createTable(
        'PaymentEvents',
        {
          id: {
            type: Sequelize.UUID,
            allowNull: false,
            primaryKey: true,
            defaultValue: Sequelize.literal('gen_random_uuid()'),
          },
          provider: {
            type: Sequelize.STRING,
            allowNull: false,
          },
          externalEventId: {
            type: Sequelize.STRING,
            allowNull: false,
          },
          paymentOrderId: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          eventType: {
            type: Sequelize.STRING,
            allowNull: false,
          },
          status: {
            type: Sequelize.STRING,
            allowNull: false,
            defaultValue: 'received',
          },
          payload: {
            type: Sequelize.JSONB,
            allowNull: false,
            defaultValue: {},
          },
          processedAt: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          metadata: {
            type: Sequelize.JSONB,
            allowNull: false,
            defaultValue: {},
          },
          ...timestampColumns,
        },
        { transaction }
      );
    }

    await ensureIndex(queryInterface, 'PaymentEvents', {
      name: 'payment_events_provider_external_unique_idx',
      unique: true,
      fields: ['provider', 'externalEventId'],
    }, transaction);
    await ensureIndex(queryInterface, 'PaymentEvents', {
      name: 'payment_events_status_idx',
      fields: ['status'],
    }, transaction);
    await ensureIndex(queryInterface, 'PaymentEvents', {
      name: 'payment_events_order_idx',
      fields: ['paymentOrderId'],
    }, transaction);

    if (!(await tableExists(queryInterface, 'UsageCounters', transaction))) {
      await queryInterface.createTable(
        'UsageCounters',
        {
          id: {
            type: Sequelize.UUID,
            allowNull: false,
            primaryKey: true,
            defaultValue: Sequelize.literal('gen_random_uuid()'),
          },
          userId: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          metric: {
            type: Sequelize.STRING,
            allowNull: false,
          },
          periodStart: {
            type: Sequelize.DATEONLY,
            allowNull: false,
          },
          scope: {
            type: Sequelize.STRING,
            allowNull: false,
            defaultValue: '',
          },
          count: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 0,
          },
          metadata: {
            type: Sequelize.JSONB,
            allowNull: false,
            defaultValue: {},
          },
          ...timestampColumns,
        },
        { transaction }
      );
    }

    await ensureIndex(queryInterface, 'UsageCounters', {
      name: 'usage_counters_unique_idx',
      unique: true,
      fields: ['userId', 'metric', 'periodStart', 'scope'],
    }, transaction);
    await ensureIndex(queryInterface, 'UsageCounters', {
      name: 'usage_counters_metric_period_idx',
      fields: ['metric', 'periodStart'],
    }, transaction);

    if (!(await tableExists(queryInterface, 'UserLikes', transaction))) {
      await queryInterface.createTable(
        'UserLikes',
        {
          id: {
            type: Sequelize.UUID,
            allowNull: false,
            primaryKey: true,
            defaultValue: Sequelize.literal('gen_random_uuid()'),
          },
          likerId: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          likedUserId: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          type: {
            type: Sequelize.STRING,
            allowNull: false,
            defaultValue: 'like',
          },
          status: {
            type: Sequelize.STRING,
            allowNull: false,
            defaultValue: 'active',
          },
          matchedAt: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          seenAt: {
            type: Sequelize.DATE,
            allowNull: true,
          },
          metadata: {
            type: Sequelize.JSONB,
            allowNull: false,
            defaultValue: {},
          },
          ...timestampColumns,
        },
        { transaction }
      );
    }

    await ensureIndex(queryInterface, 'UserLikes', {
      name: 'user_likes_unique_idx',
      unique: true,
      fields: ['likerId', 'likedUserId'],
    }, transaction);
    await ensureIndex(queryInterface, 'UserLikes', {
      name: 'user_likes_target_status_idx',
      fields: ['likedUserId', 'status'],
    }, transaction);
    await ensureIndex(queryInterface, 'UserLikes', {
      name: 'user_likes_type_idx',
      fields: ['type'],
    }, transaction);

    if (!(await tableExists(queryInterface, 'ProfileBoosts', transaction))) {
      await queryInterface.createTable(
        'ProfileBoosts',
        {
          id: {
            type: Sequelize.UUID,
            allowNull: false,
            primaryKey: true,
            defaultValue: Sequelize.literal('gen_random_uuid()'),
          },
          userId: {
            type: Sequelize.UUID,
            allowNull: false,
          },
          paymentOrderId: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          source: {
            type: Sequelize.STRING,
            allowNull: false,
            defaultValue: 'purchase',
          },
          status: {
            type: Sequelize.STRING,
            allowNull: false,
            defaultValue: 'active',
          },
          startsAt: {
            type: Sequelize.DATE,
            allowNull: false,
          },
          endsAt: {
            type: Sequelize.DATE,
            allowNull: false,
          },
          boostMultiplier: {
            type: Sequelize.DECIMAL(4, 2),
            allowNull: false,
            defaultValue: 1.5,
          },
          metadata: {
            type: Sequelize.JSONB,
            allowNull: false,
            defaultValue: {},
          },
          ...timestampColumns,
        },
        { transaction }
      );
    }

    await ensureIndex(queryInterface, 'ProfileBoosts', {
      name: 'profile_boosts_user_status_idx',
      fields: ['userId', 'status'],
    }, transaction);
    await ensureIndex(queryInterface, 'ProfileBoosts', {
      name: 'profile_boosts_ends_at_idx',
      fields: ['endsAt'],
    }, transaction);
  },
};
