const billingService = require('../services/billingService');
const subscriptionService = require('../services/subscriptionService');
const { getCanonicalFrontendOrigin } = require('../config/urlConfig');
const {
  areFakePaymentsAllowed,
  getPaymentProviderName,
  isManualPaymentProvider,
} = require('../services/billing/providerRegistry');

const buildPricingRedirectUrl = (params = {}) => {
  const url = new URL('/pricing', getCanonicalFrontendOrigin());

  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      url.searchParams.set(key, String(value));
    }
  });

  return url.toString();
};

exports.getCatalog = async (_req, res) => {
  try {
    res.json({
      provider: getPaymentProviderName(),
      offerings: billingService.listCatalog(),
    });
  } catch (error) {
    console.error('getCatalog error:', error);
    res.status(500).json({ message: 'Failed to load billing catalog' });
  }
};

exports.getAccountSummary = async (req, res) => {
  try {
    const summary = await billingService.getAccountSnapshot(req.user.id);
    res.json(summary);
  } catch (error) {
    console.error('getAccountSummary error:', error);
    res.status(500).json({ message: error.message || 'Failed to load account summary' });
  }
};

exports.createCheckout = async (req, res) => {
  try {
    const { offeringCode } = req.body;
    const result = await billingService.createCheckout(req.user.id, offeringCode);
    res.status(201).json(result);
  } catch (error) {
    console.error('createCheckout error:', error);
    res.status(400).json({ message: error.message || 'Failed to create checkout' });
  }
};

exports.getOrder = async (req, res) => {
  try {
    const order = await billingService.getOrderForUser(req.user.id, req.params.orderId);
    res.json(order);
  } catch (error) {
    console.error('getOrder error:', error);
    res.status(404).json({ message: error.message || 'Order not found' });
  }
};

exports.completeFakeOrder = async (req, res) => {
  try {
    const providerName = getPaymentProviderName();
    if (!isManualPaymentProvider(providerName) || !areFakePaymentsAllowed()) {
      return res.status(404).json({ message: 'Fake payment completion is unavailable.' });
    }

    const order = await billingService.completeFakeOrder(req.user.id, req.params.orderId);
    const summary = await billingService.getAccountSnapshot(req.user.id);
    res.json({
      message: 'Fake payment completed successfully',
      order,
      summary,
    });
  } catch (error) {
    console.error('completeFakeOrder error:', error);
    res.status(400).json({ message: error.message || 'Failed to complete fake payment' });
  }
};

exports.verifyRazorpayPayment = async (req, res) => {
  try {
    const order = await billingService.verifyRazorpayPayment(req.user.id, req.body);
    const summary = await billingService.getAccountSnapshot(req.user.id);
    res.json({
      message: 'Payment verified successfully',
      order,
      summary,
    });
  } catch (error) {
    console.error('verifyRazorpayPayment error:', error);
    res.status(400).json({ message: error.message || 'Payment verification failed' });
  }
};

exports.cancelSubscription = async (req, res) => {
  try {
    const { subscription } = await subscriptionService.cancelSubscription(req.user.id);
    const summary = await billingService.getAccountSnapshot(req.user.id);
    res.json({
      message: 'Membership cancelled. Access remains active until the current period ends.',
      subscription,
      summary,
    });
  } catch (error) {
    console.error('cancelSubscription error:', error);
    res.status(error.statusCode || 400).json({
      message: error.message || 'Failed to cancel membership',
    });
  }
};

exports.handleRazorpayCallback = async (req, res) => {
  try {
    const order = await billingService.verifyRazorpayPayment(null, req.body);
    res.redirect(
      302,
      buildPricingRedirectUrl({
        payment: 'success',
        orderId: order.id,
      })
    );
  } catch (error) {
    console.error('handleRazorpayCallback error:', error);
    res.redirect(
      302,
      buildPricingRedirectUrl({
        payment: 'error',
        message: error.message || 'Payment verification failed',
      })
    );
  }
};

exports.handleWebhook = async (req, res) => {
  try {
    const result = await billingService.handleWebhook(
      req.params.provider,
      req.headers,
      req.rawBody,
      req.body
    );
    res.json(result);
  } catch (error) {
    console.error('handleWebhook error:', error);
    res.status(400).json({ message: error.message || 'Webhook processing failed' });
  }
};
