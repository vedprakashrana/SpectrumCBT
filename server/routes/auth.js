const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Enrollment = require('../models/Enrollment');
const NoteEnrollment = require('../models/NoteEnrollment');
const PracticeEntitlement = require('../models/PracticeEntitlement');
const PaymentOrder = require('../models/PaymentOrder');
const practiceRoutes = require('./practice');
const { resolveUserEntitlements } = require('../utils/entitlements');
const { protect } = require('../middleware/auth');

const router = express.Router();

const VALID_EXAMS = ['JEE_MAIN', 'JEE_ADVANCED', 'NEET'];

function signToken(user) {
  return jwt.sign(
    { id: user._id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

/**
 * POST /api/auth/register
 * Register a new student account and return JWT + user.
 */
router.post('/register', async (req, res) => {
  try {
    const { name, email, password, targetExam } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Name, email, and password are required' });
    }

    if (String(password).length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters long' });
    }

    const normalizedEmail = String(email).toLowerCase().trim();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(409).json({ message: 'An account with this email already exists' });
    }

    const chosenExam = VALID_EXAMS.includes(targetExam) ? targetExam : 'JEE_MAIN';
    const passwordHash = await bcrypt.hash(String(password), 10);

    const user = await User.create({
      name: String(name).trim(),
      email: normalizedEmail,
      passwordHash,
      role: 'student',
      targetExam: chosenExam,
      isVerified: true,
    });

    const token = signToken(user);
    return res.status(201).json({ token, user });
  } catch (err) {
    return res.status(500).json({ message: 'Registration failed', error: err.message });
  }
});

/**
 * POST /api/auth/login
 * Authenticate user and return JWT + user profile.
 */
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    const normalizedEmail = String(email).toLowerCase().trim();
    const user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const isMatch = await user.matchPassword(String(password));
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const token = signToken(user);
    return res.json({ token, user });
  } catch (err) {
    return res.status(500).json({ message: 'Login failed', error: err.message });
  }
});

/**
 * GET /api/auth/me
 * Return the currently authenticated user along with live Premium entitlement status.
 */
router.get('/me', protect, async (req, res) => {
  try {
    const userObj = req.user.toObject ? req.user.toObject() : { ...req.user };
    const [entitlements, seriesEnrolls, noteEnrolls, recentPayments] =
      await Promise.all([
        resolveUserEntitlements(req.user),
        Enrollment.find({ userId: req.user._id })
          .populate('seriesId', 'title exam accessType')
          .lean(),
        NoteEnrollment.find({ studentId: req.user._id, status: 'enrolled' })
          .populate('playlistId', 'title exam accessType')
          .lean(),
        PaymentOrder.find({ userId: req.user._id })
          .sort({ createdAt: -1 })
          .limit(5)
          .select('amount currency method status purchaseType createdAt')
          .lean(),
      ]);

    const activeEnrollments = [
      ...(entitlements.capabilities.customPractice
        ? [{ type: 'Custom Practice', title: 'Custom Practice Builder' }]
        : []),
      ...(entitlements.capabilities.paidNotes
        ? [{ type: 'Admin Grant', title: 'All Paid Short Notes' }]
        : []),
      ...(entitlements.capabilities.paidTestSeries
        ? [{ type: 'Admin Grant', title: 'All Paid Test Series' }]
        : []),
      ...seriesEnrolls
        .filter((e) => e.seriesId)
        .map((e) => ({
          type: e.seriesId.accessType === 'PAID' ? 'Paid Test Series' : 'Free Test Series',
          title: e.seriesId.title,
        })),
      ...noteEnrolls
        .filter((n) => n.playlistId)
        .map((n) => ({
          type: n.playlistId.accessType === 'paid' ? 'Paid Notes' : 'Free Notes',
          title: n.playlistId.title,
        })),
    ];

    return res.json({
      user: {
        ...userObj,
        isPremium: entitlements.isPremium,
        hasCustomPractice: entitlements.capabilities.customPractice,
        hasPaidNotes: entitlements.capabilities.hasAnyPaidNotes,
        hasPaidTestSeries: entitlements.capabilities.hasAnyPaidTestSeries,
        activePlan: entitlements.activePlan,
        practicePriceInr: entitlements.practicePriceInr,
        practicePricing: entitlements.practicePricing,
        capabilities: entitlements.capabilities,
        entitlementSource: entitlements.source,
        entitlementSources: entitlements.sources,
        entitlementExpiresAt: entitlements.expiresAt,
        adminGrantStatus: entitlements.adminGrantStatus,
        activeEnrollments,
        recentPayments,
      },
    });
  } catch (err) {
    return res.json({ user: req.user });
  }
});

module.exports = router;
