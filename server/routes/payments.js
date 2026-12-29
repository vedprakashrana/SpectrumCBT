const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const Razorpay = require('razorpay');
const TestSeries = require('../models/TestSeries');
const Enrollment = require('../models/Enrollment');
const PaymentOrder = require('../models/PaymentOrder');
const SiteSettings = require('../models/SiteSettings');
const { protect, authorizeRoles } = require('../middleware/auth');
const { uploadBufferToCloudinary } = require('../utils/cloudinary');

const router = express.Router();

const PROOF_UPLOAD_DIR = path.join(__dirname, '..', 'uploads', 'payment_proofs');

const uploadProof = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
    if (allowed.includes(file.mimetype)) cb(null, true);
    else cb(new Error('Only JPG, JPEG, PNG, and WEBP images (max 5 MB) are allowed'));
  },
});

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
    const razorpayKeyId = (process.env.RAZORPAY_KEY_ID || '').trim();
    const razorpayEnabled = Boolean(razorpayKeyId && process.env.RAZORPAY_KEY_SECRET);

    return res.json({
      upiId,
      upiName,
      upiQrUrl,
      razorpayEnabled,
      razorpayKeyId: razorpayEnabled ? razorpayKeyId : '',
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load payment config', error: err.message });
  }
});

/**
 * POST /api/payments/upload-proof
 * Uploads student payment screenshot to Cloudinary (or disk fallback).
 */
router.post('/upload-proof', uploadProof.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'Please attach a payment screenshot' });
    }

    const cloudinaryUrl = await uploadBufferToCloudinary(req.file, 'spectrum_cbt/payment_proofs');
    if (cloudinaryUrl) {
      return res.status(201).json({ proofUrl: cloudinaryUrl });
    }

    const ext = path.extname(req.file.originalname || '').toLowerCase();
    const safeExt = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext) ? ext : '.png';
    const filename = `proof-${Date.now()}-${Math.round(Math.random() * 1e6)}${safeExt}`;

    fs.mkdirSync(PROOF_UPLOAD_DIR, { recursive: true });
    fs.writeFileSync(path.join(PROOF_UPLOAD_DIR, filename), req.file.buffer);

    return res.status(201).json({ proofUrl: `/uploads/payment_proofs/${filename}` });
  } catch (err) {
    return res.status(500).json({ message: err.message || 'Failed to upload screenshot' });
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
    const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
    const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
    if (!keyId || !keySecret) {
      return res.status(501).json({
        message: 'Razorpay is not configured yet. Please use UPI Manual payment.',
      });
    }

    const { seriesId } = req.body;
    const series = await TestSeries.findOne({ _id: seriesId, isPublished: true });
    if (!series) {
      return res.status(404).json({ message: 'Test series not found' });
    }
    const priceInr = Number(series.price);
    if (series.accessType !== 'PAID' || !Number.isFinite(priceInr) || priceInr <= 0) {
      return res.status(400).json({ message: 'This test series does not require payment' });
    }

    const alreadyEnrolled =
      (series.enrolledUsers || []).some((u) => String(u) === String(req.user._id)) ||
      Boolean(await Enrollment.exists({ userId: req.user._id, seriesId: series._id }));
    if (alreadyEnrolled) {
      return res.status(400).json({ message: 'Already enrolled in this test series' });
    }

    const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret });
    const amountPaise = Math.round(priceInr * 100);
    const rzpOrder = await razorpay.orders.create({
      amount: amountPaise,
      currency: 'INR',
      receipt: `scbt_${String(series._id).slice(-8)}_${Date.now()}`,
    });

    const order = await PaymentOrder.create({
      userId: req.user._id,
      seriesId: series._id,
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
    const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
    const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
    if (!keyId || !keySecret) {
      return res.status(501).json({ message: 'Razorpay is not configured' });
    }

    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, seriesId } = req.body;
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ message: 'Missing Razorpay verification parameters' });
    }

    const expectedSig = crypto
      .createHmac('sha256', keySecret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    if (expectedSig !== razorpay_signature) {
      await PaymentOrder.findOneAndUpdate(
        { razorpayOrderId: razorpay_order_id, userId: req.user._id },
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

    const targetSeriesId = order.seriesId || seriesId;
    const series = await TestSeries.findById(targetSeriesId);
    if (!series) {
      return res.status(404).json({ message: 'Test series not found' });
    }

    const expectedPaise = Math.round(Number(series.price) * 100);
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

    order.status = 'PAID';
    order.razorpayPaymentId = razorpay_payment_id;
    order.utrOrTxnId = razorpay_payment_id;
    order.verifiedAt = new Date();
    await order.save();
    if (targetSeriesId) {
      await Enrollment.findOneAndUpdate(
        { userId: req.user._id, seriesId: targetSeriesId },
        {
          $set: {
            paymentStatus: 'PAID',
            enrolledAt: new Date(),
          },
        },
        { upsert: true, new: true }
      );
      await TestSeries.updateOne(
        { _id: targetSeriesId },
        { $addToSet: { enrolledUsers: req.user._id } }
      );
    }

    return res.json({ verified: true, order });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to verify Razorpay payment', error: err.message });
  }
});

module.exports = router;
