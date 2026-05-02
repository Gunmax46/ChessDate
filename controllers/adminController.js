const {
  AuditLog,
  AnalyticsEvent,
  Game,
  PaymentOrder,
  ProfileBoost,
  UserReport,
  UsageCounter,
  User,
  UserSubscription,
  sequelize,
} = require('../models');
const { Op } = require('sequelize');
const billingService = require('../services/billingService');
const moderationService = require('../services/moderationService');
const subscriptionService = require('../services/subscriptionService');
const usageService = require('../services/usageService');

const buildRequestError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

exports.searchUsers = async (req, res) => {
  try {
    const query = String(req.query.query || '').trim();
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)));

    if (!query) {
      return res.json([]);
    }

    const users = await User.findAll({
      where: {
        [Op.or]: [
          { username: { [Op.iLike]: `%${query}%` } },
          { email: { [Op.iLike]: `%${query}%` } }
        ],
      },
      attributes: { exclude: ['password'] },
      order: [['createdAt', 'DESC']],
      limit,
    });
    res.json(users);
  } catch (error) {
    console.error('Admin searchUsers error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.listUsers = async (req, res) => {
  try {
    const { sort = 'username_asc' } = req.query;
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 25)));
    const offset = (page - 1) * limit;

    let order;
    switch (sort) {
      case 'username_desc':
        order = [['username', 'DESC']];
        break;
      case 'email_asc':
        order = [['email', 'ASC']];
        break;
      case 'email_desc':
        order = [['email', 'DESC']];
        break;
      case 'created_desc':
        order = [['createdAt', 'DESC']];
        break;
      case 'created_asc':
        order = [['createdAt', 'ASC']];
        break;
      default:
        order = [['username', 'ASC']];
    }

    const { rows, count } = await User.findAndCountAll({
      attributes: { exclude: ['password'] },
      order,
      limit,
      offset,
    });

    res.json({
      items: rows,
      page,
      limit,
      total: count,
      totalPages: Math.max(1, Math.ceil(count / limit)),
    });
  } catch (error) {
    console.error('Admin listUsers error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.updateCredits = async (req, res) => {
  try {
    const { userId, credits } = req.body;
    const user = await User.findByPk(userId);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    user.credits = credits;
    await user.save();

    res.json({ message: 'Credits updated successfully', user });
  } catch (error) {
    console.error('Admin updateCredits error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.getStats = async (req, res) => {
  try {
    const totalUsers = await User.count();
    const totalGames = await Game.count();
    const activeGames = await Game.count({ where: { status: 'active' } });
    const openReports = await UserReport.count({ where: { status: 'open' } });
    const analyticsEvents = await AnalyticsEvent.count();

    res.json({
      totalUsers,
      totalGames,
      activeGames,
      openReports,
      analyticsEvents,
    });
  } catch (error) {
    console.error('Admin getStats error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.getMonetizationUser = async (req, res) => {
  try {
    const user = await User.findByPk(req.params.userId, {
      attributes: { exclude: ['password'] },
    });

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const [account, subscriptions, boosts, recentOrders, usageCounters] = await Promise.all([
      billingService.getAccountSnapshot(user.id),
      UserSubscription.findAll({
        where: { userId: user.id },
        order: [['createdAt', 'DESC']],
        limit: 10,
      }),
      ProfileBoost.findAll({
        where: { userId: user.id },
        order: [['createdAt', 'DESC']],
        limit: 10,
      }),
      PaymentOrder.findAll({
        where: { userId: user.id },
        order: [['createdAt', 'DESC']],
        limit: 20,
      }),
      UsageCounter.findAll({
        where: { userId: user.id },
        order: [['periodStart', 'DESC'], ['metric', 'ASC']],
        limit: 50,
      }),
    ]);

    res.json({
      user,
      account,
      subscriptions,
      boosts,
      recentOrders,
      usageCounters,
    });
  } catch (error) {
    console.error('Admin getMonetizationUser error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.updateMonetizationUser = async (req, res) => {
  try {
    const {
      planTier,
      planStatus,
      planExpiresAt,
      planRenewsAt,
      anonymousBrowsingEnabled,
      superLikeBalance,
      boostedUntil,
      extraMatchAllowance,
    } = req.body;

    const hasPlanChange = [
      'planTier',
      'planStatus',
      'planExpiresAt',
      'planRenewsAt',
    ].some((field) => Object.prototype.hasOwnProperty.call(req.body, field));

    const parsedSuperLikeBalance =
      superLikeBalance === undefined ? undefined : Number(superLikeBalance);
    if (
      parsedSuperLikeBalance !== undefined &&
      (!Number.isFinite(parsedSuperLikeBalance) || parsedSuperLikeBalance < 0)
    ) {
      throw buildRequestError('superLikeBalance must be a non-negative number.');
    }

    const parsedExtraMatchAllowance =
      extraMatchAllowance === undefined ? undefined : Number(extraMatchAllowance);
    if (
      parsedExtraMatchAllowance !== undefined &&
      (!Number.isFinite(parsedExtraMatchAllowance) || parsedExtraMatchAllowance < 0)
    ) {
      throw buildRequestError('extraMatchAllowance must be a non-negative number.');
    }

    let updatedUser = null;

    await sequelize.transaction(async (transaction) => {
      const user = await User.findByPk(req.params.userId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

      if (!user) {
        throw buildRequestError('User not found', 404);
      }

      if (hasPlanChange) {
        await subscriptionService.applyManualPlan({
          user,
          planTier: planTier ?? user.planTier,
          planStatus: planStatus ?? user.planStatus,
          planExpiresAt,
          planRenewsAt,
          transaction,
        });
      }

      if (anonymousBrowsingEnabled !== undefined) {
        user.anonymousBrowsingEnabled = Boolean(anonymousBrowsingEnabled);
      }
      if (parsedSuperLikeBalance !== undefined) {
        user.superLikeBalance = Math.max(0, parsedSuperLikeBalance);
      }
      if (boostedUntil !== undefined) {
        user.boostedUntil = boostedUntil || null;
      }

      await user.save({ transaction });

      if (parsedExtraMatchAllowance !== undefined && parsedExtraMatchAllowance > 0) {
        await usageService.grantExtraMatchStarts(user.id, parsedExtraMatchAllowance, {
          transaction,
        });
      }

      updatedUser = user;
    });

    const account = await billingService.getAccountSnapshot(updatedUser.id);
    res.json({
      message: 'Monetization settings updated successfully',
      user: updatedUser,
      account,
    });
  } catch (error) {
    console.error('Admin updateMonetizationUser error:', error);
    res.status(error.statusCode || 500).json({ message: error.message || 'Server error' });
  }
};

exports.listReports = async (req, res) => {
  try {
    const reports = await moderationService.listReports({
      status: req.query.status,
      limit: Number(req.query.limit || 50),
    });
    res.json(reports);
  } catch (error) {
    console.error('Admin listReports error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.reviewReport = async (req, res) => {
  try {
    const report = await moderationService.reviewReport({
      reportId: req.params.reportId,
      reviewerId: req.user.id,
      status: req.body.status,
      resolutionAction: req.body.resolutionAction,
      resolutionNote: req.body.resolutionNote,
      requestContext: {
        requestId: req.context?.requestId,
        sourceIp: req.ip,
        userAgent: req.get('user-agent'),
      },
    });
    res.json(report);
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message || 'Failed to review report' });
  }
};

exports.updateUserModeration = async (req, res) => {
  try {
    const user = await moderationService.updateUserStatus({
      actorUserId: req.user.id,
      targetUserId: req.params.userId,
      accountStatus: req.body.accountStatus,
      suspendedUntil: req.body.suspendedUntil || null,
      banReason: req.body.banReason || null,
      moderationNotes: req.body.moderationNotes || null,
      requestContext: {
        requestId: req.context?.requestId,
        sourceIp: req.ip,
        userAgent: req.get('user-agent'),
      },
    });
    res.json(user);
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message || 'Failed to update user moderation' });
  }
};

exports.listAuditLogs = async (req, res) => {
  try {
    const limit = Math.min(200, Math.max(1, Number(req.query.limit || 100)));
    const logs = await AuditLog.findAll({
      order: [['createdAt', 'DESC']],
      limit,
    });
    res.json(logs);
  } catch (error) {
    res.status(500).json({ message: 'Failed to load audit logs' });
  }
};
