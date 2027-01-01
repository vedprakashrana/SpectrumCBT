const express = require('express');
const crypto = require('crypto');
const multer = require('multer');
const Razorpay = require('razorpay');
const TestSeries = require('../models/TestSeries');
const Enrollment = require('../models/Enrollment');
const NotePlaylist = require('../models/NotePlaylist');
const NoteEnrollment = require('../models/NoteEnrollment');
const PracticeEntitlement = require('../models/PracticeEntitlement');
const PaymentOrder = require('../models/PaymentOrder');
const SiteSettings = require('../models/SiteSettings');
const practiceRoutes = require('./practice');
const { protect, authorizeRoles } = require('../middleware/auth');
const { CLOUDINARY_FOLDERS, uploadBufferToCloudinary } = require('../utils/cloudinary');
const {
  getRazorpayEnv,
  isLiveRazorpayConfigured,
  timingSafeHexEqual,
} = require('../utils/razorpayConfig');

const router = express.Router();

const uploadProof = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
    if (allowed.includes(file.mimetype)) cb(null, true);
    else cb(new Error('Only JPG, JPEG, PNG, and WEBP images (max 5 MB) are allowed'));
  },
});

/**
 * Idempotently marks a PaymentOrder PAID and unlocks Enrollment + TestSeries.enrolledUsers.
 */
async function unlockSeriesForOrder(order, paymentId) {
  if (!order) return null;

  if (order.status !== 'PAID') {
    order.status = 'PAID';
    if (paymentId) {
      order.razorpayPaymentId = paymentId;
      order.utrOrTxnId = paymentId;
    }
    order.verifiedAt = new Date();
    await order.save();
  }

  if (order.seriesId && order.userId) {
    await Enrollment.findOneAndUpdate(
      { userId: order.userId, seriesId: order.seriesId },
      {
        $set: {
          paymentStatus: 'PAID',
          enrolledAt: new Date(),
        },
      },
      { upsert: true, new: true }
    );
    await TestSeries.updateOne(
      { _id: order.seriesId },
      { $addToSet: { enrolledUsers: order.userId } }
    );
  }

  if (order.notePlaylistId && order.userId) {
    await NoteEnrollment.findOneAndUpdate(
      { studentId: order.userId, playlistId: order.notePlaylistId },
      {
        $set: {
          paymentOrderId: order._id,
          status: 'enrolled',
          enrolledAt: new Date(),
        },
      },
      { upsert: true, new: true }
    );
  }

  if (order.purchaseType === 'PRACTICE_BUILDER' && order.userId) {
    await PracticeEntitlement.findOneAndUpdate(
      { userId: order.userId },
      {
        $set: {
          paymentOrderId: order._id,
          status: 'active',
          unlockedAt: new Date(),
        },
      },
      { upsert: true, new: true }
    );
  }

  return order;
}

/**
 * Raw-body Razorpay Webhook handler (mounted before express.json() in server.js).
 * Handles payment.captured and order.paid idempotently.
 */
async function handleWebhook(req, res) {
  try {
    const { webhookSecret } = getRazorpayEnv();
    if (!webhookSecret) {
      return res.status(501).json({ message: 'Razorpay webhook secret not configured' });
    }

    const signature = req.headers['x-razorpay-signature'];
    const rawBody = Buffer.isBuffer(req.body)
      ? req.body
      : Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {}));

    const expectedSig = crypto
      .createHmac('sha256', webhookSecret)
      .update(rawBody)
      .digest('hex');

    if (!timingSafeHexEqual(expectedSig, String(signature || ''))) {
      return res.status(400).json({ message: 'Invalid webhook signature' });
    }

    const payload = JSON.parse(rawBody.toString('utf8'));
    const event = payload?.event;

    if (event === 'payment.captured' || event === 'order.paid') {
      const paymentEntity = payload?.payload?.payment?.entity;
      const orderEntity = payload?.payload?.order?.entity;
      const razorpayOrderId = paymentEntity?.order_id || orderEntity?.id;
      const razorpayPaymentId = paymentEntity?.id || '';
      const paidAmountPaise = Number(paymentEntity?.amount || orderEntity?.amount_paid || 0);

      if (razorpayOrderId) {
        const order = await PaymentOrder.findOne({ razorpayOrderId });
        if (order) {
          if (order.amountPaise && paidAmountPaise && paidAmountPaise !== order.amountPaise) {
            order.status = 'FAILED';
            order.razorpayPaymentId = razorpayPaymentId;
            order.rejectionReason = 'Webhook amount mismatch';
            await order.save();
            return res.status(400).json({ message: 'Webhook amount mismatch' });
          }
          await unlockSeriesForOrder(order, razorpayPaymentId);
        }
      }
    }

    return res.json({ received: true });
  } catch (err) {
    return res.status(500).json({ message: 'Webhook processing failed', error: err.message });
  }
}

router.use(protect, authorizeRoles('student', 'admin'));

/**
 * GET /api/payments/config
 * Returns UPI QR/ID and Razorpay availability for student checkout.
 */
router.get('/config', async (_req, res) => {
  try {
    const settings = await SiteSettings.findOne({ key: 'payment_config' });
    const upiId = (settings?.upiId || process.env.UPI_ID || '').trim();
    const upiName = (
      settings?.upiName ||
      process.env.UPI_NAME ||
      'Spectrum Career Institute, Giridih'
    ).trim();
    const upiQrUrl = (settings?.upiQrUrl || process.env.UPI_QR_URL || '').trim();
    const { keyId } = getRazorpayEnv();
    const razorpayEnabled = isLiveRazorpayConfigured();

    return res.json({
      upiId,
      upiName,
      upiQrUrl,
      razorpayEnabled,
      razorpayKeyId: razorpayEnabled ? keyId : '',
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load payment config', error: err.message });
  }
});

/**
 * POST /api/payments/upload-proof
 * Uploads student payment screenshot directly to Cloudinary (no disk/MongoDB fallback).
 */
router.post('/upload-proof', uploadProof.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'Please attach a payment screenshot' });
    }

    const result = await uploadBufferToCloudinary(
      req.file.buffer,
      CLOUDINARY_FOLDERS.PAYMENT_PROOFS
    );
    return res.status(201).json({
      success: true,
      url: result.secure_url,
      publicId: result.public_id,
      proofUrl: result.secure_url,
    });
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message || 'Failed to upload screenshot' });
  }
});

/**
 * POST /api/payments/manual
 * Submits a manual UPI payment proof for admin verification.
 */
router.post('/manual', async (req, res) => {
  try {
    const { seriesId, utrOrTxnId, proofUrl } = req.body;
    if (!seriesId) {
      return res.status(400).json({ message: 'seriesId is required' });
    }
    if (!utrOrTxnId || !String(utrOrTxnId).trim()) {
      return res.status(400).json({ message: 'UTR / Transaction ID is required' });
    }
    if (!proofUrl || !String(proofUrl).trim() || String(proofUrl).trim().startsWith('data:')) {
      return res.status(400).json({ message: 'Valid payment screenshot URL is required' });
    }

    const series = await TestSeries.findOne({ _id: seriesId, isPublished: true });
    if (!series) {
      return res.status(404).json({ message: 'Test series not found' });
    }
    if (series.accessType !== 'PAID') {
      return res.status(400).json({ message: 'This test series is free to enroll' });
    }

    const alreadyEnrolled =
      (series.enrolledUsers || []).some((u) => String(u) === String(req.user._id)) ||
      Boolean(await Enrollment.exists({ userId: req.user._id, seriesId: series._id }));

    if (alreadyEnrolled) {
      return res.status(400).json({ message: 'You are already enrolled in this test series' });
    }

    const existingPending = await PaymentOrder.findOne({
      userId: req.user._id,
      seriesId: series._id,
      status: 'PENDING',
      method: 'UPI_MANUAL',
    });

    if (existingPending) {
      existingPending.utrOrTxnId = String(utrOrTxnId).trim();
      existingPending.proofUrl = String(proofUrl).trim();
      existingPending.amount = Number(series.price || 0);
      await existingPending.save();
      return res.json({ order: existingPending });
    }

    const order = await PaymentOrder.create({
      userId: req.user._id,
      seriesId: series._id,
      amount: Number(series.price || 0),
      currency: 'INR',
      method: 'UPI_MANUAL',
      status: 'PENDING',
      utrOrTxnId: String(utrOrTxnId).trim(),
      proofUrl: String(proofUrl).trim(),
    });

    return res.status(201).json({ order });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to submit payment proof', error: err.message });
  }
});

/**
 * POST /api/payments/razorpay/create-order
 */
router.post('/razorpay/create-order', async (req, res) => {
  try {
    const { keyId, keySecret } = getRazorpayEnv();
    if (!isLiveRazorpayConfigured()) {
      return res.status(503).json({
        message: 'Live Razorpay credentials (rzp_live_*) are not configured.',
      });
    }

    const { seriesId, notePlaylistId, purchaseType } = req.body;
    let priceInr = 0;
    let targetType = 'series';
    let targetId = seriesId;
    let resolvedPurchaseType = 'TEST_SERIES';

    if (purchaseType === 'PRACTICE_BUILDER') {
      targetType = 'practice';
      resolvedPurchaseType = 'PRACTICE_BUILDER';
      targetId = req.user._id;
      const cfg = await practiceRoutes.getPracticeConfig();
      if (!cfg.isEnabled) {
        return res.status(503).json({ message: 'Custom Practice Builder is currently paused by Admin.' });
      }
      const alreadyPremium = await practiceRoutes.isUserPremium(req.user);
      if (alreadyPremium) {
        return res.status(400).json({ message: 'Custom Practice Builder is already unlocked for your account.' });
      }
      priceInr = Number(cfg.priceInr || 99);
      await PaymentOrder.updateMany(
        {
          userId: req.user._id,
          purchaseType: 'PRACTICE_BUILDER',
          method: 'RAZORPAY',
          status: 'PENDING',
        },
        {
          $set: {
            status: 'CANCELLED',
            rejectionReason: 'Superseded by new checkout attempt',
          },
        }
      );
    } else if (notePlaylistId) {
      targetType = 'notes';
      resolvedPurchaseType = 'NOTES_PLAYLIST';
      targetId = notePlaylistId;
      const notePl = await NotePlaylist.findOne({ _id: notePlaylistId, isPublished: true });
      if (!notePl) {
        return res.status(404).json({ message: 'Notes playlist not found' });
      }
      priceInr = Number(notePl.price);
      if (notePl.accessType !== 'paid' || !Number.isFinite(priceInr) || priceInr <= 0) {
        return res.status(400).json({ message: 'This notes playlist does not require payment' });
      }
      const alreadyNoteEnrolled = Boolean(
        await NoteEnrollment.exists({
          studentId: req.user._id,
          playlistId: notePl._id,
          status: 'enrolled',
        })
      );
      if (alreadyNoteEnrolled) {
        return res.status(400).json({ message: 'Already enrolled in this notes playlist' });
      }
      await PaymentOrder.updateMany(
        {
          userId: req.user._id,
          notePlaylistId: notePl._id,
          method: 'RAZORPAY',
          status: 'PENDING',
        },
        {
          $set: {
            status: 'CANCELLED',
            rejectionReason: 'Superseded by new checkout attempt',
          },
        }
      );
    } else {
      const series = await TestSeries.findOne({ _id: seriesId, isPublished: true });
      if (!series) {
        return res.status(404).json({ message: 'Test series not found' });
      }
      priceInr = Number(series.price);
      if (series.accessType !== 'PAID' || !Number.isFinite(priceInr) || priceInr <= 0) {
        return res.status(400).json({ message: 'This test series does not require payment' });
      }

      const alreadyEnrolled =
        (series.enrolledUsers || []).some((u) => String(u) === String(req.user._id)) ||
        Boolean(await Enrollment.exists({ userId: req.user._id, seriesId: series._id }));
      if (alreadyEnrolled) {
        return res.status(400).json({ message: 'Already enrolled in this test series' });
      }

      await PaymentOrder.updateMany(
        {
          userId: req.user._id,
          seriesId: series._id,
          method: 'RAZORPAY',
          status: 'PENDING',
        },
        {
          $set: {
            status: 'CANCELLED',
            rejectionReason: 'Superseded by new checkout attempt',
          },
        }
      );
    }

    const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret });
    const amountPaise = Math.round(priceInr * 100);
    const rzpOrder = await razorpay.orders.create({
      amount: amountPaise,
      currency: 'INR',
      receipt: `scbt_${targetType === 'notes' ? 'n' : 's'}_${String(targetId).slice(-8)}_${Date.now()}`,
    });

    const order = await PaymentOrder.create({
      userId: req.user._id,
      seriesId: targetType === 'series' ? targetId : null,
      notePlaylistId: targetType === 'notes' ? targetId : null,
      purchaseType: resolvedPurchaseType,
      amount: priceInr,
      amountPaise,
      currency: 'INR',
      method: 'RAZORPAY',
      status: 'PENDING',
      razorpayOrderId: rzpOrder.id,
    });

    return res.status(201).json({
      orderId: rzpOrder.id,
      amount: amountPaise,
      displayAmount: priceInr,
      currency: rzpOrder.currency,
      keyId,
      paymentOrderId: order._id,
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to create Razorpay order', error: err.message });
  }
});

/**
 * POST /api/payments/razorpay/verify
 */
router.post('/razorpay/verify', async (req, res) => {
  try {
    const { keyId, keySecret } = getRazorpayEnv();
    if (!isLiveRazorpayConfigured()) {
      return res.status(503).json({ message: 'Live Razorpay credentials are not configured.' });
    }

    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, seriesId, notePlaylistId } = req.body;
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ message: 'Missing Razorpay verification parameters' });
    }

    const expectedSig = crypto
      .createHmac('sha256', keySecret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    if (!timingSafeHexEqual(expectedSig, String(razorpay_signature || ''))) {
      await PaymentOrder.findOneAndUpdate(
        { razorpayOrderId: razorpay_order_id, userId: req.user._id, status: { $ne: 'PAID' } },
        {
          $set: {
            status: 'FAILED',
            razorpayPaymentId: razorpay_payment_id,
            rejectionReason: 'Invalid payment signature',
          },
        }
      );
      return res.status(400).json({ message: 'Invalid payment signature' });
    }

    const order = await PaymentOrder.findOne({
      razorpayOrderId: razorpay_order_id,
      userId: req.user._id,
    });
    if (!order) {
      return res.status(404).json({ message: 'Payment order not found' });
    }

    // Idempotent check: if already PAID (e.g., via webhook or retry), return success without re-charging
    if (order.status === 'PAID') {
      await unlockSeriesForOrder(order, razorpay_payment_id);
      return res.json({ verified: true, alreadyProcessed: true, order });
    }

    let expectedPriceInr = 0;
    const targetNotePlaylistId = order.notePlaylistId || notePlaylistId;
    if (order.purchaseType === 'PRACTICE_BUILDER') {
      const cfg = await practiceRoutes.getPracticeConfig();
      expectedPriceInr = Number(cfg.priceInr || 99);
    } else if (targetNotePlaylistId) {
      const notePl = await NotePlaylist.findById(targetNotePlaylistId);
      if (!notePl) {
        return res.status(404).json({ message: 'Notes playlist not found' });
      }
      expectedPriceInr = Number(notePl.price);
    } else {
      const targetSeriesId = order.seriesId || seriesId;
      const series = await TestSeries.findById(targetSeriesId);
      if (!series) {
        return res.status(404).json({ message: 'Test series not found' });
      }
      expectedPriceInr = Number(series.price);
    }

    const expectedPaise = Math.round(expectedPriceInr * 100);
    // Mark any prior abandoned/pending Razorpay attempts for this series as cancelled before creating a fresh order
    await PaymentOrder.updateMany(
      {
        userId: req.user._id,
        seriesId: series._id,
        method: 'RAZORPAY',
        status: 'PENDING',
      },
      {
        $set: {
          status: 'CANCELLED',
          rejectionReason: 'Superseded by new checkout attempt',
        },
      }
    );

    const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret });
    const rzpOrder = await razorpay.orders.fetch(razorpay_order_id);

    if (
      !rzpOrder ||
      Number(rzpOrder.amount) !== expectedPaise ||
      (order.amountPaise && Number(order.amountPaise) !== expectedPaise)
    ) {
      order.status = 'FAILED';
      order.razorpayPaymentId = razorpay_payment_id;
      order.rejectionReason = 'Order amount mismatch';
      await order.save();
      return res.status(400).json({ message: 'Order amount mismatch' });
    }

    await unlockSeriesForOrder(order, razorpay_payment_id);

    return res.json({ verified: true, order });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to verify Razorpay payment', error: err.message });
  }
});

/**
 * POST /api/payments/razorpay/cancel
 * Marks an uncompleted Razorpay order as CANCELLED or FAILED when the modal is dismissed or fails.
 */
router.post('/razorpay/cancel', async (req, res) => {
  try {
    const { orderId, status, reason } = req.body;
    if (!orderId) {
      return res.status(400).json({ message: 'orderId is required' });
    }
    const nextStatus = status === 'FAILED' ? 'FAILED' : 'CANCELLED';

    const order = await PaymentOrder.findOneAndUpdate(
      {
        razorpayOrderId: String(orderId).trim(),
        userId: req.user._id,
        status: 'PENDING',
      },
      {
        $set: {
          status: nextStatus,
          rejectionReason: String(reason || (nextStatus === 'FAILED' ? 'Payment failed' : 'Cancelled by user')).trim(),
        },
      },
      { new: true }
    );

    return res.json({ updated: Boolean(order), order });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to update cancelled order', error: err.message });
  }
});

router.handleWebhook = handleWebhook;
module.exports = router;
