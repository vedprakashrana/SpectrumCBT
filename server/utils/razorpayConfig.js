const crypto = require('crypto');

function getRazorpayEnv() {
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  const webhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  return { keyId, keySecret, webhookSecret };
}

function isLiveRazorpayConfigured() {
  const { keyId, keySecret } = getRazorpayEnv();
  return Boolean(keyId.startsWith('rzp_live_') && keySecret);
}

function warnIfRazorpayMisconfigured() {
  const { keyId, keySecret, webhookSecret } = getRazorpayEnv();

  if (!keyId || !keySecret) {
    console.error(
      '[Razorpay] ERROR: RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET is missing. Live payments are disabled.'
    );
    return;
  }

  if (!keyId.startsWith('rzp_live_')) {
    console.error(
      '[Razorpay] ERROR: RAZORPAY_KEY_ID must start with "rzp_live_" for Live mode. Non-live keys are rejected.'
    );
  }

  if (!webhookSecret) {
    console.error(
      '[Razorpay] ERROR: RAZORPAY_WEBHOOK_SECRET is missing. Webhook events (/api/payments/webhook) will be rejected.'
    );
  }
}

function timingSafeHexEqual(expectedHex, actualHex) {
  if (typeof expectedHex !== 'string' || typeof actualHex !== 'string') {
    return false;
  }
  const a = Buffer.from(expectedHex.trim().toLowerCase(), 'utf8');
  const b = Buffer.from(actualHex.trim().toLowerCase(), 'utf8');
  if (a.length === 0 || a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

module.exports = {
  getRazorpayEnv,
  isLiveRazorpayConfigured,
  warnIfRazorpayMisconfigured,
  timingSafeHexEqual,
};
