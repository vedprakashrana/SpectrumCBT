require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const User = require('./models/User');
const Question = require('./models/Question');
const Test = require('./models/Test');
const TestAttempt = require('./models/TestAttempt');
const MistakeNote = require('./models/MistakeNote');

async function clearDemoData() {
  try {
    await connectDB();

    const [attemptRes, testRes, questionRes, mistakeRes, userRes] = await Promise.all([
      TestAttempt.deleteMany({}),
      Test.deleteMany({}),
      Question.deleteMany({}),
      MistakeNote.deleteMany({}),
      User.deleteMany({ role: { $ne: 'admin' } }),
    ]);

    const remainingAdmins = await User.find({ role: 'admin' }, 'name email role');

    console.log('=== Spectrum CBT Database Cleanup Summary ===');
    console.log(`- TestAttempt deleted: ${attemptRes.deletedCount}`);
    console.log(`- Test deleted:        ${testRes.deletedCount}`);
    console.log(`- Question deleted:    ${questionRes.deletedCount}`);
    console.log(`- MistakeNote deleted: ${mistakeRes.deletedCount}`);
    console.log(`- Non-admin Users del: ${userRes.deletedCount}`);
    console.log(`- Preserved Admins:    ${remainingAdmins.map((a) => a.email).join(', ') || 'None'}`);

    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    console.error('Database cleanup failed:', err.message);
    process.exit(1);
  }
}

clearDemoData();
