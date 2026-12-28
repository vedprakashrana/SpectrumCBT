const mongoose = require('mongoose');

/**
 * Connect to MongoDB using MONGO_URI from server/.env.
 */
const connectDB = async () => {
  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri || mongoUri.includes('<username>') || mongoUri.includes('<password>')) {
    throw new Error('Please set your real MONGO_URI (with username & password) in server/.env');
  }
  const conn = await mongoose.connect(mongoUri);
  console.log(`MongoDB connected: ${conn.connection.host}`);
  return conn;
};

module.exports = connectDB;
