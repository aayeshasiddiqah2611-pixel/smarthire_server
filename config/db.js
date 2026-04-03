/**
 * config/db.js
 * MongoDB connection using Mongoose with retry logic and graceful shutdown.
 */

const mongoose = require('mongoose');

// Connection options
const MONGOOSE_OPTIONS = {
  maxPoolSize:        10,
  serverSelectionTimeoutMS: 5000,
  socketTimeoutMS:    45000,
};

/**
 * Connect to MongoDB.
 * Exits process on failure so the app doesn't start with no DB.
 */
const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI, MONGOOSE_OPTIONS);

    console.log(`✅  MongoDB connected: ${conn.connection.host}`);

    // Log when connection drops
    mongoose.connection.on('disconnected', () => {
      console.warn('⚠️  MongoDB disconnected. Attempting to reconnect…');
    });

    mongoose.connection.on('reconnected', () => {
      console.log('✅  MongoDB reconnected.');
    });

    mongoose.connection.on('error', (err) => {
      console.error('❌  MongoDB connection error:', err.message);
    });

  } catch (err) {
    console.error('❌  MongoDB initial connection failed:', err.message);
    process.exit(1);
  }
};

/**
 * Gracefully close the MongoDB connection.
 * Called by the shutdown handler in server.js.
 */
const disconnectDB = async () => {
  await mongoose.connection.close();
  console.log('🔌  MongoDB connection closed.');
};

module.exports = { connectDB, disconnectDB };