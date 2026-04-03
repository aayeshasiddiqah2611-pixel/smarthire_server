/**
 * server.js
 * ─────────────────────────────────────────────────────────────
 * SmartHire — AI Resume Analyzer
 * Express server entry point.
 *
 * Boot order:
 *  1. Load environment variables
 *  2. Connect to MongoDB
 *  3. Configure Express middleware
 *  4. Mount API routes
 *  5. Register error handlers
 *  6. Start HTTP server
 *  7. Handle graceful shutdown
 * ─────────────────────────────────────────────────────────────
 */

'use strict';

// ── 1. Environment variables ──────────────────────────────────────────────────
require('dotenv').config();

const express      = require('express');
const cors         = require('cors');
const helmet       = require('helmet');
const morgan       = require('morgan');
const rateLimit    = require('express-rate-limit');
const path         = require('path');

const { connectDB, disconnectDB }   = require('./config/db');
const { notFound, errorHandler }    = require('./middleware/errorHandler');

// Route modules
const authRoutes    = require('./routes/auth');
const resumeRoutes  = require('./routes/resume');
const analyzeRoutes = require('./routes/analyze');

// ── App instance ──────────────────────────────────────────────────────────────
const app  = express();
const PORT = process.env.PORT || 5000;
const ENV  = process.env.NODE_ENV || 'development';

// ── 2. Database connection ────────────────────────────────────────────────────
connectDB();

// ── 3. Security & utility middleware ─────────────────────────────────────────

// Helmet — sets various security-related HTTP headers
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' }, // allow serving uploaded files
  })
);

// CORS — restrict origins to those listed in ALLOWED_ORIGINS
const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: true, // Allow all origins for development
    credentials: true,
    methods:      ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

// Handle preflight requests
app.options('*', cors());

// HTTP request logging (skip in test environment)
if (ENV !== 'test') {
  app.use(morgan(ENV === 'production' ? 'combined' : 'dev'));
}

// Body parsers
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// Serve uploaded files as static assets
// e.g. GET /uploads/<userId>/<filename>
app.use(
  '/uploads',
  express.static(path.resolve(process.env.UPLOAD_DIR || 'uploads'), {
    dotfiles: 'deny',
  })
);

// ── Global rate limiter ───────────────────────────────────────────────────────
const globalLimiter = rateLimit({
  windowMs:         parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000, // 15 min
  max:              parseInt(process.env.RATE_LIMIT_MAX)        || 100,
  standardHeaders:  true,
  legacyHeaders:    false,
  message: {
    success: false,
    message: 'Too many requests. Please slow down and try again later.',
  },
});
app.use('/api/', globalLimiter);

// ── Tighter limiter for auth endpoints ───────────────────────────────────────
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 min
  max:      20,              // 20 login/register attempts per window
  message: {
    success: false,
    message: 'Too many authentication attempts. Please try again after 15 minutes.',
  },
});

// ── Tighter limiter for AI endpoints (cost protection) ───────────────────────
const aiLimiter = rateLimit({
  windowMs: 60 * 1000,  // 1 min
  max:      5,          // 5 AI analysis calls per minute per IP
  message: {
    success: false,
    message: 'AI rate limit reached. Please wait a minute before analyzing again.',
  },
});

// ── 4. Health check ───────────────────────────────────────────────────────────
app.get('/health', (req, res) => {
  res.status(200).json({
    success:  true,
    service:  'SmartHire API',
    status:   'healthy',
    env:      ENV,
    timestamp: new Date().toISOString(),
  });
});

// ── 5. API routes ─────────────────────────────────────────────────────────────
app.use('/api/auth',    authLimiter,  authRoutes);
app.use('/api/resume',               resumeRoutes);
app.use('/api/analyze', aiLimiter,   analyzeRoutes);

// ── Serve React Frontend (Deployment) ─────────────────────────────────────────
app.use(express.static(path.join(__dirname, '../client/dist')));

// Catch all non-API routes and hand over to React Router
app.get(/^(?!\/api).*/, (req, res) => {
  res.sendFile(path.resolve(__dirname, '../client', 'dist', 'index.html'));
});

// ── 6. Error handlers ─────────────────────────────────────────────────────────
// 404 — must come after all valid routes
app.use(notFound);

// Global error handler — must have 4 parameters
app.use(errorHandler);

// ── 7. Start HTTP server ──────────────────────────────────────────────────────
const server = app.listen(PORT, () => {
  console.log('');
  console.log('  ╔══════════════════════════════════════════╗');
  console.log(`  ║  🚀  SmartHire API is running            ║`);
  console.log(`  ║  📡  http://localhost:${PORT}               ║`);
  console.log(`  ║  🌱  Environment: ${ENV.padEnd(22)}║`);
  console.log('  ╚══════════════════════════════════════════╝');
  console.log('');
});

// ── 8. Graceful shutdown ──────────────────────────────────────────────────────
const shutdown = async (signal) => {
  console.log(`\n⚡  Received ${signal}. Shutting down gracefully…`);

  server.close(async () => {
    console.log('🔌  HTTP server closed.');
    await disconnectDB();
    console.log('👋  Goodbye.\n');
    process.exit(0);
  });

  // Force exit after 10 seconds if shutdown hangs
  setTimeout(() => {
    console.error('❌  Graceful shutdown timed out. Forcing exit.');
    process.exit(1);
  }, 10_000);
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT',  () => shutdown('SIGINT'));

// Catch unhandled promise rejections
process.on('unhandledRejection', (reason) => {
  console.error('❌  Unhandled Promise Rejection:', reason);
  shutdown('unhandledRejection');
});

module.exports = app; // for testing