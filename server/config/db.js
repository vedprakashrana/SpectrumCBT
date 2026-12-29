const mongoose = require('mongoose');

/**
 * Connect to MongoDB using MONGODB_URI or MONGO_URI from server/.env.
 */
const connectDB = async () => {
  const mongoUri = process.env.MONGODB_URI || process.env.MONGO_URI;
  if (!mongoUri || mongoUri.includes('<username>') || mongoUri.includes('<password>')) {
    throw new Error('Please set your real MONGODB_URI / MONGO_URI (with username & password) in server/.env');
  }
  if (/\/sample_mflix(\?|$)/i.test(mongoUri)) {
    throw new Error('MONGO_URI must target the Spectrum CBT database, not sample_mflix');
  }
  const conn = await mongoose.connect(mongoUri);
  console.log(`MongoDB connected: ${conn.connection.host} (db: ${conn.connection.name})`);
  return conn;
};

module.exports = connectDB;
