const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { protect } = require('../middleware/auth');
const { sendOtpEmail } = require('../utils/sendEmail');

const router = express.Router();

const VALID_EXAMS = ['JEE_MAIN', 'JEE_ADVANCED', 'NEET'];
const OTP_EXPIRY_MS = 10 * 60 * 1000;

function signToken(user) {
  return jwt.sign(
    { id: user._id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

function generateSixDigitOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

/**
 * POST /api/auth/register
 * Register a new student account and send a one-time 6-digit Email OTP.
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

    if (existing && existing.isVerified !== false) {
      return res.status(409).json({ message: 'An account with this email already exists' });
    }

    const chosenExam = VALID_EXAMS.includes(targetExam) ? targetExam : 'JEE_MAIN';
    const passwordHash = await bcrypt.hash(String(password), 10);
    const otpCode = generateSixDigitOtp();
    const otpExpiresAt = new Date(Date.now() + OTP_EXPIRY_MS);

    let user;
    let isNewlyCreated = false;

    if (existing && existing.isVerified === false) {
      existing.name = String(name).trim();
      existing.passwordHash = passwordHash;
      existing.targetExam = chosenExam;
      existing.otpCode = otpCode;
      existing.otpExpiresAt = otpExpiresAt;
      user = await existing.save();
    } else {
      user = await User.create({
        name: String(name).trim(),
        email: normalizedEmail,
        passwordHash,
        role: 'student',
        targetExam: chosenExam,
        isVerified: false,
        otpCode,
        otpExpiresAt,
      });
      isNewlyCreated = true;
    }

    try {
      await sendOtpEmail({
        to: normalizedEmail,
        name: user.name,
        otpCode,
      });
    } catch (mailErr) {
      if (isNewlyCreated && user?._id) {
        await User.findByIdAndDelete(user._id).catch(() => {});
      }
      return res.status(500).json({
        message: mailErr.message || 'Failed to send verification OTP email. Please try again.',
      });
    }

    return res.status(201).json({
      requiresVerification: true,
      email: normalizedEmail,
      message: 'A 6-digit verification OTP has been sent to your email.',
    });
  } catch (err) {
    return res.status(500).json({ message: 'Registration failed', error: err.message });
  }
});

/**
 * POST /api/auth/verify-otp
 * Verify the 6-digit OTP for a newly registered student and return JWT + user.
 */
router.post('/verify-otp', async (req, res) => {
  try {
    const { email, otpCode } = req.body;
    if (!email || !otpCode) {
      return res.status(400).json({ message: 'Email and 6-digit OTP are required' });
    }

    const normalizedEmail = String(email).toLowerCase().trim();
    const user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      return res.status(404).json({ message: 'No account found for this email' });
    }

    if (user.isVerified !== false) {
      return res.status(400).json({ message: 'Email is already verified. Please sign in.' });
    }

    if (!user.otpCode || user.otpCode !== String(otpCode).trim()) {
      return res.status(400).json({ message: 'Invalid OTP code. Please check and try again.' });
    }

    if (!user.otpExpiresAt || user.otpExpiresAt <= new Date()) {
      return res.status(400).json({ message: 'OTP has expired. Please click Resend OTP.' });
    }

    user.isVerified = true;
    user.otpCode = undefined;
    user.otpExpiresAt = undefined;
    await user.save();

    const token = signToken(user);
    return res.json({ token, user });
  } catch (err) {
    return res.status(500).json({ message: 'OTP verification failed', error: err.message });
  }
});

/**
 * POST /api/auth/resend-otp
 * Generate and send a fresh 6-digit OTP if the student is still unverified.
 */
router.post('/resend-otp', async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ message: 'Email is required' });
    }

    const normalizedEmail = String(email).toLowerCase().trim();
    const user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      return res.status(404).json({ message: 'No account found for this email' });
    }

    if (user.isVerified !== false) {
      return res.status(400).json({ message: 'Email is already verified. Please sign in.' });
    }

    const otpCode = generateSixDigitOtp();
    user.otpCode = otpCode;
    user.otpExpiresAt = new Date(Date.now() + OTP_EXPIRY_MS);
    await user.save();

    await sendOtpEmail({
      to: normalizedEmail,
      name: user.name,
      otpCode,
    });

    return res.json({
      ok: true,
      message: 'A fresh 6-digit OTP has been sent to your email.',
    });
  } catch (err) {
    return res.status(500).json({ message: err.message || 'Failed to resend OTP' });
  }
});

/**
 * POST /api/auth/login
 * Standard Email + Password authentication (no OTP on login).
 * Admin is never blocked; unverified students are redirected to complete one-time OTP verification.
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

    if (user.role === 'student' && user.isVerified === false) {
      return res.status(403).json({
        needsVerification: true,
        email: user.email,
        message: 'Please verify your email OTP first.',
      });
    }

    const token = signToken(user);
    return res.json({ token, user });
  } catch (err) {
    return res.status(500).json({ message: 'Login failed', error: err.message });
  }
});

/**
 * GET /api/auth/me
 * Return the currently authenticated user.
 */
router.get('/me', protect, (req, res) => {
  return res.json({ user: req.user });
});

module.exports = router;
