const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const {
  getCatalog,
  getAccountSummary,
  createCheckout,
  getOrder,
  completeFakeOrder,
  verifyRazorpayPayment,
  cancelSubscription,
  handleRazorpayCallback,
  handleWebhook,
} = require('../controllers/billingController');

router.get('/catalog', getCatalog);
router.post('/webhooks/:provider', handleWebhook);
router.post('/providers/razorpay/callback', express.urlencoded({ extended: false }), handleRazorpayCallback);

router.use(protect);

router.get('/me', getAccountSummary);
router.post('/checkout', createCheckout);
router.get('/orders/:orderId', getOrder);
router.post('/orders/:orderId/fake-complete', completeFakeOrder);
router.post('/providers/razorpay/verify', verifyRazorpayPayment);
router.post('/subscription/cancel', cancelSubscription);

module.exports = router;
