require('dotenv').config();
const bcrypt = require('bcryptjs');
const connectDB = require('./config/db');
const User = require('./models/User');

/**
 * Ensures a real Admin account exists from environment variables without
 * seeding any mock tests, dummy questions, or demo student accounts.
 */
async function ensureAdmin() {
  try {
    await connectDB();

    const existingAdmin = await User.findOne({ role: 'admin' });
    if (existingAdmin) {
      console.log(`Admin account already exists: ${existingAdmin.email}`);
      process.exit(0);
    }

    const email = (process.env.ADMIN_EMAIL || '').toLowerCase().trim();
    const password = process.env.ADMIN_PASSWORD || '';
    const name = (process.env.ADMIN_NAME || 'Platform Admin').trim();

    if (!email || !password) {
      console.error('ADMIN_EMAIL and ADMIN_PASSWORD must be set in server/.env to create the initial admin.');
      process.exit(1);
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const adminUser = await User.create({
      name,
      email,
      passwordHash,
      role: 'admin',
      targetExam: 'JEE_MAIN',
    });

    console.log(`Initial Admin created: ${adminUser.email}`);
    process.exit(0);
  } catch (err) {
    console.error('Admin initialization failed:', err.message);
    process.exit(1);
  }
}

ensureAdmin();
