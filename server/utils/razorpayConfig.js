const crypto = require('crypto');

function getRazorpayEnv() {
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  const webhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  return { keyId, keySecret, webhookSecret };
}

function warnIfRazorpayMisconfigured() {
  const { keyId, keySecret, webhookSecret } = getRazorpayEnv();

  if (!keyId || !keySecret) {
    console.warn(
      '[Razorpay] WARNING: RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET is missing. Online payments will return 501.'
    );
    return;
  }

  const isLiveKey = keyId.startsWith('rzp_live_');
  const isTestKey = keyId.startsWith('rzp_test_');
  if (process.env.NODE_ENV === 'production' && isTestKey) {
    console.warn(
      '[Razorpay] WARNING: Running in production with a TEST key (rzp_test_*). Switch to rzp_live_* for live payments.'
    );
  } else if (!isLiveKey && !isTestKey) {
    console.warn(
      '[Razorpay] WARNING: RAZORPAY_KEY_ID does not start with rzp_live_ or rzp_test_.'
    );
  }

  if (!webhookSecret) {
    console.warn(
      '[Razorpay] WARNING: RAZORPAY_WEBHOOK_SECRET is not set. Webhook events (/api/payments/webhook) will be rejected.'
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
  warnIfRazorpayMisconfigured,
  timingSafeHexEqual,
};
