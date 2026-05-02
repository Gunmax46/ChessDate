const contactMailService = require('../services/contactMailService');
const { validationResult } = require('express-validator');

exports.submitContactForm = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { name, email, subject, message } = req.body;

    console.log(
      `Sending contact email from ${name} (${email}) using ${contactMailService.getTransportDescription()}...`,
    );

    if (!contactMailService.isConfigured()) {
      console.error(
        `Contact form email transport is incomplete (${contactMailService.getTransportDescription()}).`,
      );
      return res.status(503).json({
        message:
          'Contact delivery is temporarily unavailable because email is not configured on the server yet.',
        success: false,
      });
    }

    await contactMailService.send({ name, email, subject, message });

    res.json({
      message: 'Your message has been sent successfully. We will get back to you soon!',
      success: true,
    });
  } catch (error) {
    console.error('Contact submission error:', {
      message: error?.message,
      code: error?.code,
      responseCode: error?.responseCode,
      command: error?.command,
      response: error?.response,
      transport: contactMailService.getTransportDescription(),
      inbox: contactMailService.getInboxAddress(),
      sender: contactMailService.getSenderAddress(),
    });
    const publicSupportEmail = process.env.SUPPORT_EMAIL || 'support@chessdate.in';
    const timedOut = error?.code === 'EMAIL_SEND_TIMEOUT';
    const fallbackMessage = timedOut
      ? publicSupportEmail
        ? `The mail server took too long to respond. Please try again in a moment or email ${publicSupportEmail} directly.`
        : 'The mail server took too long to respond. Please try again in a moment.'
      : publicSupportEmail
        ? `We could not deliver your message right now. Please try again later or email ${publicSupportEmail} directly.`
        : 'We could not deliver your message right now. Please try again later.';

    res.status(timedOut ? 504 : 502).json({
      message: fallbackMessage,
      success: false,
    });
  }
};
